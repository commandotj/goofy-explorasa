use goofy_core_ops::{
    append_audit_entry, split_conflict_choice, AuditLogEntry, OpStrategyRegistry, ResolvedTransfer,
    SymlinkCycleGuard, AUDIT_LOG_FILE_NAME,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, Emitter, Manager};
use tokio::fs;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::{Mutex, RwLock};
use uuid::Uuid;

const CHUNK_SIZE: usize = 64 * 1024; // 64KB
const PROGRESS_INTERVAL_MS: u128 = 100;

// ---------------------------------------------------------------------------
// 数据结构
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOpProgress {
    pub op_id: String,
    pub current_file: String,
    pub bytes_done: u64,
    pub bytes_total: u64,
    pub files_done: u32,
    pub files_total: u32,
    pub speed_bps: u64,
    pub eta_seconds: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictInfo {
    pub op_id: String,
    pub source_path: String,
    pub dest_path: String,
    pub source_size: u64,
    pub dest_size: u64,
    pub source_mtime: u64,
    pub dest_mtime: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOpResult {
    pub op_id: String,
    pub success: bool,
    pub files_processed: u32,
    pub error: Option<String>,
    /// 实际落盘路径（含 autorename），供撤销与审计
    #[serde(default)]
    pub transfers: Vec<ResolvedTransfer>,
}

/// 通知前端立即注册活跃操作（须在首条 `file-op-progress` 之前发出，避免 Redux 无 opId 丢弃进度）
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOpStarted {
    pub op_id: String,
    #[serde(rename = "type")]
    pub op_type: String,
}

/// 从磁盘加载配置 JSON（供审计开关等内部逻辑使用）
pub async fn load_config_json(app: &AppHandle) -> serde_json::Value {
    match super::config_commands::load_config(app.clone()).await {
        Ok(v) => v,
        Err(_) => serde_json::json!({}),
    }
}

/// RFC-016 P1：操作审计日志开关（`fileOps.auditLogEnabled`）
pub async fn is_file_ops_audit_enabled(app: &AppHandle) -> bool {
    load_config_json(app)
        .await
        .get("fileOps")
        .and_then(|v| v.get("auditLogEnabled"))
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
}

fn record_transfer(transfers: &mut Vec<ResolvedTransfer>, from: &Path, to: &Path) {
    transfers.push(ResolvedTransfer {
        from: from.to_string_lossy().to_string(),
        to: to.to_string_lossy().to_string(),
    });
}

async fn maybe_write_audit_log(app: &AppHandle, op_type: &str, result: &FileOpResult) {
    if !is_file_ops_audit_enabled(app).await {
        return;
    }
    let Ok(data_dir) = app.path().app_data_dir() else {
        return;
    };
    let log_path = data_dir.join("audit").join(AUDIT_LOG_FILE_NAME);
    let entry = AuditLogEntry {
        timestamp_secs: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0),
        op_type: op_type.to_string(),
        op_id: result.op_id.clone(),
        success: result.success,
        files_processed: result.files_processed,
        transfers: result.transfers.clone(),
        error: result.error.clone(),
    };
    if let Err(err) = append_audit_entry(&log_path, &entry).await {
        log::warn!("写入文件操作审计日志失败: {err}");
    }
}

async fn emit_file_op_complete(
    app: &AppHandle,
    op_type: &str,
    result: FileOpResult,
) -> FileOpResult {
    maybe_write_audit_log(app, op_type, &result).await;
    let _ = app.emit("file-op-complete", &result);
    result
}

pub struct CancelRegistry {
    tokens: RwLock<HashMap<String, tokio::sync::watch::Sender<bool>>>,
}

impl CancelRegistry {
    pub fn new() -> Self {
        Self {
            tokens: RwLock::new(HashMap::new()),
        }
    }

    async fn register(&self) -> (String, tokio::sync::watch::Receiver<bool>) {
        let op_id = Uuid::new_v4().to_string();
        let (tx, rx) = tokio::sync::watch::channel(false);
        self.tokens.write().await.insert(op_id.clone(), tx);
        (op_id, rx)
    }

    async fn cancel(&self, op_id: &str) -> bool {
        if let Some(tx) = self.tokens.read().await.get(op_id) {
            let _ = tx.send(true);
            return true;
        }
        false
    }

    async fn remove(&self, op_id: &str) {
        self.tokens.write().await.remove(op_id);
    }
}

/// 冲突等待队列——暂停操作直到前端回复
pub struct ConflictWaiter {
    pending: RwLock<HashMap<String, Arc<Mutex<Option<String>>>>>,
    notifiers: RwLock<HashMap<String, Arc<tokio::sync::Notify>>>,
}

impl ConflictWaiter {
    pub fn new() -> Self {
        Self {
            pending: RwLock::new(HashMap::new()),
            notifiers: RwLock::new(HashMap::new()),
        }
    }

    async fn wait_for_resolution(&self, op_id: &str) -> String {
        let slot = Arc::new(Mutex::new(None));
        let notify = Arc::new(tokio::sync::Notify::new());
        self.pending
            .write()
            .await
            .insert(op_id.to_string(), slot.clone());
        self.notifiers
            .write()
            .await
            .insert(op_id.to_string(), notify.clone());
        notify.notified().await;
        let choice = slot.lock().await.take().unwrap_or("skip".to_string());
        self.pending.write().await.remove(op_id);
        self.notifiers.write().await.remove(op_id);
        choice
    }

    async fn resolve(&self, op_id: &str, choice: &str) {
        if let Some(slot) = self.pending.read().await.get(op_id) {
            *slot.lock().await = Some(choice.to_string());
        }
        if let Some(notify) = self.notifiers.read().await.get(op_id) {
            notify.notify_one();
        }
    }
}

// ---------------------------------------------------------------------------
// 辅助函数
// ---------------------------------------------------------------------------

/// 递归计算目录的总字节数和文件数
async fn calc_dir_size(path: &Path) -> (u64, u32) {
    let mut total_bytes: u64 = 0;
    let mut total_files: u32 = 0;

    if let Ok(mut entries) = fs::read_dir(path).await {
        while let Ok(Some(entry)) = entries.next_entry().await {
            let ft = match entry.file_type().await {
                Ok(ft) => ft,
                Err(_) => continue,
            };
            if ft.is_dir() {
                let (bytes, files) = Box::pin(calc_dir_size(&entry.path())).await;
                total_bytes += bytes;
                total_files += files;
            } else {
                if let Ok(meta) = entry.metadata().await {
                    total_bytes += meta.len();
                }
                total_files += 1;
            }
        }
    }

    (total_bytes, total_files)
}

/// 生成不冲突的自动重命名路径: foo.txt → foo (1).txt
fn auto_rename(dest: &Path) -> PathBuf {
    let stem = dest
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    let ext = dest.extension().map(|e| e.to_string_lossy().to_string());
    let parent = dest.parent().unwrap_or(dest);

    for i in 1u32.. {
        let new_name = match &ext {
            Some(e) => format!("{} ({}).{}", stem, i, e),
            None => format!("{} ({})", stem, i),
        };
        let candidate = parent.join(&new_name);
        if !candidate.exists() {
            return candidate;
        }
    }
    unreachable!()
}

/// 发送进度事件（限流：最多每 100ms 一次）
fn maybe_emit_progress(app: &AppHandle, progress: &FileOpProgress, last_emit: &mut Instant) {
    let now = Instant::now();
    if now.duration_since(*last_emit).as_millis() >= PROGRESS_INTERVAL_MS {
        let _ = app.emit("file-op-progress", progress.clone());
        *last_emit = now;
    }
}

/// 分块复制单个文件，报告进度
async fn copy_file_chunked(
    src: &Path,
    dest: &Path,
    app: &AppHandle,
    progress: &mut FileOpProgress,
    last_emit: &mut Instant,
    cancel_rx: &mut tokio::sync::watch::Receiver<bool>,
) -> Result<(), String> {
    let mut reader = fs::File::open(src)
        .await
        .map_err(|e| format!("无法读取 {}: {}", src.display(), e))?;
    let mut writer = fs::File::create(dest)
        .await
        .map_err(|e| format!("无法创建 {}: {}", dest.display(), e))?;

    let mut buf = vec![0u8; CHUNK_SIZE];

    let copy_start = Instant::now();

    loop {
        if *cancel_rx.borrow() {
            return Err("操作已取消".to_string());
        }

        let n = reader
            .read(&mut buf)
            .await
            .map_err(|e| format!("读取失败: {}", e))?;
        if n == 0 {
            break;
        }

        writer
            .write_all(&buf[..n])
            .await
            .map_err(|e| format!("写入失败: {}", e))?;

        progress.bytes_done += n as u64;
        progress.current_file = src.to_string_lossy().to_string();

        let elapsed = copy_start.elapsed().as_secs_f64();
        if elapsed > 0.0 {
            progress.speed_bps = (progress.bytes_done as f64 / elapsed) as u64;
            if progress.speed_bps > 0 {
                let remaining = progress.bytes_total.saturating_sub(progress.bytes_done);
                progress.eta_seconds = (remaining as f64 / progress.speed_bps as f64) as u32;
            }
        }

        maybe_emit_progress(app, progress, last_emit);
    }

    writer
        .flush()
        .await
        .map_err(|e| format!("flush 失败: {}", e))?;

    // 复制文件权限和修改时间
    if let Ok(src_meta) = std::fs::metadata(src) {
        let _ = std::fs::set_permissions(dest, src_meta.permissions());
    }

    Ok(())
}

/// 递归复制目录结构（不跟随符号链接；目录 inode 防环）
#[allow(clippy::too_many_arguments)]
async fn copy_dir_recursive(
    src: &Path,
    dest: &Path,
    app: &AppHandle,
    progress: &mut FileOpProgress,
    last_emit: &mut Instant,
    cancel_rx: &mut tokio::sync::watch::Receiver<bool>,
    op_id: &str,
    strategy_registry: &OpStrategyRegistry,
    conflict_waiter: &ConflictWaiter,
    cycle_guard: &mut SymlinkCycleGuard,
    transfers: &mut Vec<ResolvedTransfer>,
) -> Result<(), String> {
    cycle_guard.enter_directory(src)?;

    fs::create_dir_all(dest)
        .await
        .map_err(|e| format!("创建目录 {} 失败: {}", dest.display(), e))?;

    let mut entries = fs::read_dir(src)
        .await
        .map_err(|e| format!("读取目录 {} 失败: {}", src.display(), e))?;

    while let Ok(Some(entry)) = entries.next_entry().await {
        if *cancel_rx.borrow() {
            return Err("操作已取消".to_string());
        }

        let ft = entry
            .file_type()
            .await
            .map_err(|e| format!("读取文件类型失败: {}", e))?;
        let src_child = entry.path();
        let dest_child = dest.join(entry.file_name());

        if ft.is_symlink() {
            copy_symlink(&src_child, &dest_child).await?;
            record_transfer(transfers, &src_child, &dest_child);
            progress.files_done += 1;
            maybe_emit_progress(app, progress, last_emit);
            continue;
        }

        if ft.is_dir() {
            Box::pin(copy_dir_recursive(
                &src_child,
                &dest_child,
                app,
                progress,
                last_emit,
                cancel_rx,
                op_id,
                strategy_registry,
                conflict_waiter,
                cycle_guard,
                transfers,
            ))
            .await?;
        } else {
            let actual_dest = resolve_dest_conflict(
                &src_child,
                &dest_child,
                app,
                op_id,
                strategy_registry,
                conflict_waiter,
            )
            .await?;

            if let Some(target) = actual_dest {
                copy_file_chunked(&src_child, &target, app, progress, last_emit, cancel_rx).await?;
                record_transfer(transfers, &src_child, &target);
                progress.files_done += 1;
                maybe_emit_progress(app, progress, last_emit);
            }
        }
    }

    Ok(())
}

/// 复制符号链接本身（不跟随目标）
async fn copy_symlink(src: &Path, dest: &Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::symlink;
        let target = std::fs::read_link(src)
            .map_err(|e| format!("读取符号链接 {} 失败: {}", src.display(), e))?;
        if dest.exists() {
            fs::remove_file(dest)
                .await
                .map_err(|e| format!("替换已有目标 {} 失败: {}", dest.display(), e))?;
        }
        symlink(&target, dest).map_err(|e| {
            format!(
                "创建符号链接 {} → {} 失败: {}",
                dest.display(),
                target.display(),
                e
            )
        })?;
        Ok(())
    }
    #[cfg(not(unix))]
    {
        let _ = (src, dest);
        Err("当前平台不支持复制符号链接".to_string())
    }
}

/// 检查目标是否存在冲突，根据策略决定行为
async fn resolve_dest_conflict(
    src: &Path,
    dest: &Path,
    app: &AppHandle,
    op_id: &str,
    strategy_registry: &OpStrategyRegistry,
    conflict_waiter: &ConflictWaiter,
) -> Result<Option<PathBuf>, String> {
    if !dest.exists() {
        return Ok(Some(dest.to_path_buf()));
    }

    let strategy = strategy_registry
        .get(op_id)
        .await
        .unwrap_or_else(|| "ask".to_string());

    match strategy.as_str() {
        "overwrite" => Ok(Some(dest.to_path_buf())),
        "skip" => Ok(None),
        "autorename" => Ok(Some(auto_rename(dest))),
        _ => {
            // 使用异步 metadata，避免外置盘/网络卷上阻塞式 std::fs 读失败导致 0 B / 未知
            let src_meta = fs::metadata(src).await.ok();
            let dest_meta = fs::metadata(dest).await.ok();

            let info = ConflictInfo {
                op_id: op_id.to_string(),
                source_path: src.to_string_lossy().to_string(),
                dest_path: dest.to_string_lossy().to_string(),
                source_size: src_meta.as_ref().map(|m| m.len()).unwrap_or(0),
                dest_size: dest_meta.as_ref().map(|m| m.len()).unwrap_or(0),
                source_mtime: src_meta
                    .as_ref()
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs())
                    .unwrap_or(0),
                dest_mtime: dest_meta
                    .as_ref()
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs())
                    .unwrap_or(0),
            };

            let _ = app.emit("file-op-conflict", info);
            let choice = conflict_waiter.wait_for_resolution(op_id).await;

            match choice.as_str() {
                "overwrite" => Ok(Some(dest.to_path_buf())),
                "autorename" => Ok(Some(auto_rename(dest))),
                "skip" => Ok(None),
                _ => Ok(None),
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Tauri Commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn copy_files(
    app: AppHandle,
    sources: Vec<String>,
    dest: String,
    strategy: String,
    cancel_registry: tauri::State<'_, CancelRegistry>,
    conflict_waiter: tauri::State<'_, ConflictWaiter>,
    strategy_registry: tauri::State<'_, OpStrategyRegistry>,
) -> Result<String, String> {
    let (op_id, mut cancel_rx) = cancel_registry.register().await;
    strategy_registry.register(&op_id, strategy).await;
    let dest_path = PathBuf::from(&dest);
    let waiter_ref = &*conflict_waiter;
    let registry_ref = &*strategy_registry;
    let mut cycle_guard = SymlinkCycleGuard::new();

    // 先扫描总大小和文件数
    let mut total_bytes: u64 = 0;
    let mut total_files: u32 = 0;
    for s in &sources {
        let p = Path::new(s);
        if p.is_dir() {
            let (bytes, files) = calc_dir_size(p).await;
            total_bytes += bytes;
            total_files += files;
        } else if let Ok(meta) = std::fs::metadata(p) {
            total_bytes += meta.len();
            total_files += 1;
        }
    }

    let mut progress = FileOpProgress {
        op_id: op_id.clone(),
        current_file: String::new(),
        bytes_done: 0,
        bytes_total: total_bytes,
        files_done: 0,
        files_total: total_files,
        speed_bps: 0,
        eta_seconds: 0,
    };

    let _ = app.emit(
        "file-op-started",
        FileOpStarted {
            op_id: op_id.clone(),
            op_type: "copy".into(),
        },
    );
    let _ = app.emit("file-op-progress", progress.clone());
    let mut last_emit = Instant::now();
    let ret_id = op_id.clone();
    let mut transfers = Vec::new();

    let run_result: Result<(), String> = async {
        for s in &sources {
            if *cancel_rx.borrow() {
                break;
            }
            let src_path = PathBuf::from(s);
            let target = dest_path.join(src_path.file_name().unwrap_or_default());

            if src_path.is_dir() {
                copy_dir_recursive(
                    &src_path,
                    &target,
                    &app,
                    &mut progress,
                    &mut last_emit,
                    &mut cancel_rx,
                    &op_id,
                    registry_ref,
                    waiter_ref,
                    &mut cycle_guard,
                    &mut transfers,
                )
                .await?;
                record_transfer(&mut transfers, &src_path, &target);
            } else {
                let actual_dest = resolve_dest_conflict(
                    &src_path,
                    &target,
                    &app,
                    &op_id,
                    registry_ref,
                    waiter_ref,
                )
                .await?;

                if let Some(d) = actual_dest {
                    copy_file_chunked(
                        &src_path,
                        &d,
                        &app,
                        &mut progress,
                        &mut last_emit,
                        &mut cancel_rx,
                    )
                    .await?;
                    record_transfer(&mut transfers, &src_path, &d);
                    progress.files_done += 1;
                }
            }
        }
        Ok(())
    }
    .await;

    let _ = app.emit("file-op-progress", progress.clone());
    let error_msg = run_result.as_ref().err().cloned();
    let success = run_result.is_ok();
    let _ = emit_file_op_complete(
        &app,
        "copy",
        FileOpResult {
            op_id: op_id.clone(),
            success,
            files_processed: progress.files_done,
            error: error_msg,
            transfers,
        },
    )
    .await;

    strategy_registry.remove(&op_id).await;
    cancel_registry.remove(&op_id).await;
    run_result?;
    Ok(ret_id)
}

#[tauri::command]
pub async fn move_files(
    app: AppHandle,
    sources: Vec<String>,
    dest: String,
    strategy: String,
    cancel_registry: tauri::State<'_, CancelRegistry>,
    conflict_waiter: tauri::State<'_, ConflictWaiter>,
    strategy_registry: tauri::State<'_, OpStrategyRegistry>,
) -> Result<String, String> {
    let (op_id, mut cancel_rx) = cancel_registry.register().await;
    strategy_registry.register(&op_id, strategy).await;
    let dest_path = PathBuf::from(&dest);
    let waiter_ref = &*conflict_waiter;
    let registry_ref = &*strategy_registry;
    let mut cycle_guard = SymlinkCycleGuard::new();

    let mut total_bytes: u64 = 0;
    let mut total_files: u32 = 0;
    for s in &sources {
        let p = Path::new(s);
        if p.is_dir() {
            let (bytes, files) = calc_dir_size(p).await;
            total_bytes += bytes;
            total_files += files;
        } else if let Ok(meta) = std::fs::metadata(p) {
            total_bytes += meta.len();
            total_files += 1;
        }
    }

    let mut progress = FileOpProgress {
        op_id: op_id.clone(),
        current_file: String::new(),
        bytes_done: 0,
        bytes_total: total_bytes,
        files_done: 0,
        files_total: total_files,
        speed_bps: 0,
        eta_seconds: 0,
    };

    let _ = app.emit(
        "file-op-started",
        FileOpStarted {
            op_id: op_id.clone(),
            op_type: "move".into(),
        },
    );
    let _ = app.emit("file-op-progress", progress.clone());
    let mut last_emit = Instant::now();
    let ret_id = op_id.clone();
    let mut transfers = Vec::new();

    let run_result: Result<(), String> = async {
        for s in &sources {
            if *cancel_rx.borrow() {
                break;
            }
            let src_path = PathBuf::from(s);
            let target = dest_path.join(src_path.file_name().unwrap_or_default());

            let actual_dest =
                resolve_dest_conflict(&src_path, &target, &app, &op_id, registry_ref, waiter_ref)
                    .await?;

            let Some(final_dest) = actual_dest else {
                continue;
            };

            match fs::rename(&src_path, &final_dest).await {
                Ok(_) => {
                    record_transfer(&mut transfers, &src_path, &final_dest);
                    if src_path.is_dir() {
                        let (_, files) = calc_dir_size(&final_dest).await;
                        progress.files_done += files;
                        progress.bytes_done = progress.bytes_total;
                    } else {
                        progress.files_done += 1;
                        if let Ok(meta) = std::fs::metadata(&final_dest) {
                            progress.bytes_done += meta.len();
                        }
                    }
                    maybe_emit_progress(&app, &progress, &mut last_emit);
                }
                Err(e) => {
                    if e.raw_os_error() == Some(18) || e.to_string().contains("cross-device") {
                        if src_path.is_dir() {
                            copy_dir_recursive(
                                &src_path,
                                &final_dest,
                                &app,
                                &mut progress,
                                &mut last_emit,
                                &mut cancel_rx,
                                &op_id,
                                registry_ref,
                                waiter_ref,
                                &mut cycle_guard,
                                &mut transfers,
                            )
                            .await?;
                            fs::remove_dir_all(&src_path)
                                .await
                                .map_err(|e| format!("删除源目录失败: {}", e))?;
                            record_transfer(&mut transfers, &src_path, &final_dest);
                        } else {
                            copy_file_chunked(
                                &src_path,
                                &final_dest,
                                &app,
                                &mut progress,
                                &mut last_emit,
                                &mut cancel_rx,
                            )
                            .await?;
                            fs::remove_file(&src_path)
                                .await
                                .map_err(|e| format!("删除源文件失败: {}", e))?;
                            record_transfer(&mut transfers, &src_path, &final_dest);
                            progress.files_done += 1;
                        }
                    } else {
                        return Err(format!("移动 {} 失败: {}", src_path.display(), e));
                    }
                }
            }
        }
        Ok(())
    }
    .await;

    let _ = app.emit("file-op-progress", progress.clone());
    let error_msg = run_result.as_ref().err().cloned();
    let success = run_result.is_ok();
    let _ = emit_file_op_complete(
        &app,
        "move",
        FileOpResult {
            op_id: op_id.clone(),
            success,
            files_processed: progress.files_done,
            error: error_msg,
            transfers,
        },
    )
    .await;

    strategy_registry.remove(&op_id).await;
    cancel_registry.remove(&op_id).await;
    run_result?;
    Ok(ret_id)
}

#[tauri::command]
pub async fn delete_files(
    app: AppHandle,
    paths: Vec<String>,
    use_trash: bool,
    cancel_registry: tauri::State<'_, CancelRegistry>,
) -> Result<String, String> {
    let (op_id, cancel_rx) = cancel_registry.register().await;
    let total = paths.len() as u32;

    let mut progress = FileOpProgress {
        op_id: op_id.clone(),
        current_file: String::new(),
        bytes_done: 0,
        bytes_total: total as u64,
        files_done: 0,
        files_total: total,
        speed_bps: 0,
        eta_seconds: 0,
    };

    let _ = app.emit(
        "file-op-started",
        FileOpStarted {
            op_id: op_id.clone(),
            op_type: "delete".into(),
        },
    );
    let _ = app.emit("file-op-progress", progress.clone());
    let mut last_emit = Instant::now();
    let mut transfers = Vec::new();

    for p_str in &paths {
        if *cancel_rx.borrow() {
            break;
        }
        let p = PathBuf::from(p_str);
        progress.current_file = p_str.clone();

        if use_trash {
            super::trash_restore::register_before_trash_delete(&p)?;
            trash::delete(&p).map_err(|e| format!("移入回收站失败 {}: {}", p.display(), e))?;
        } else if p.is_dir() {
            fs::remove_dir_all(&p)
                .await
                .map_err(|e| format!("删除目录失败 {}: {}", p.display(), e))?;
        } else {
            fs::remove_file(&p)
                .await
                .map_err(|e| format!("删除文件失败 {}: {}", p.display(), e))?;
        }

        record_transfer(&mut transfers, &p, &p);
        progress.files_done += 1;
        progress.bytes_done = progress.files_done as u64;
        maybe_emit_progress(&app, &progress, &mut last_emit);
    }

    let _ = emit_file_op_complete(
        &app,
        "delete",
        FileOpResult {
            op_id: op_id.clone(),
            success: true,
            files_processed: progress.files_done,
            error: None,
            transfers,
        },
    )
    .await;

    cancel_registry.remove(&op_id).await;
    Ok(op_id)
}

#[tauri::command]
pub async fn rename_file(old_path: String, new_name: String) -> Result<(), String> {
    let src = PathBuf::from(&old_path);
    let parent = src.parent().ok_or_else(|| "无法获取父目录".to_string())?;
    let dest = parent.join(&new_name);

    if dest.exists() {
        return Err(format!("目标名称 '{}' 已存在", new_name));
    }

    fs::rename(&src, &dest)
        .await
        .map_err(|e| format!("重命名失败: {}", e))
}

#[tauri::command]
pub async fn create_dir(path: String) -> Result<(), String> {
    fs::create_dir_all(&path)
        .await
        .map_err(|e| format!("创建目录失败: {}", e))
}

/// 从保险库或系统回收站恢复文件到原路径（RFC-023 删除撤销）。
#[tauri::command]
pub async fn restore_from_trash(paths: Vec<String>) -> Result<(), String> {
    tokio::task::spawn_blocking(move || super::trash_restore::restore_paths(&paths))
        .await
        .map_err(|e| format!("恢复任务失败: {}", e))?
}

#[tauri::command]
pub async fn cancel_op(
    op_id: String,
    cancel_registry: tauri::State<'_, CancelRegistry>,
) -> Result<(), String> {
    if cancel_registry.cancel(&op_id).await {
        Ok(())
    } else {
        Err(format!("操作 {} 不存在或已完成", op_id))
    }
}

#[tauri::command]
pub async fn resolve_conflict(
    op_id: String,
    choice: String,
    conflict_waiter: tauri::State<'_, ConflictWaiter>,
    strategy_registry: tauri::State<'_, OpStrategyRegistry>,
) -> Result<(), String> {
    let (immediate, persistent) = split_conflict_choice(&choice);
    if let Some(strategy) = persistent {
        strategy_registry.set(&op_id, strategy).await;
    }
    conflict_waiter.resolve(&op_id, immediate).await;
    Ok(())
}

// ---------------------------------------------------------------------------
// 测试
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_auto_rename_with_extension() {
        let tmp = TempDir::new().unwrap();
        let original = tmp.path().join("file.txt");
        std::fs::write(&original, "data").unwrap();

        let renamed = auto_rename(&original);
        assert_eq!(
            renamed.file_name().unwrap().to_str().unwrap(),
            "file (1).txt"
        );
    }

    #[test]
    fn test_auto_rename_without_extension() {
        let tmp = TempDir::new().unwrap();
        let original = tmp.path().join("readme");
        std::fs::write(&original, "data").unwrap();

        let renamed = auto_rename(&original);
        assert_eq!(renamed.file_name().unwrap().to_str().unwrap(), "readme (1)");
    }

    #[test]
    fn test_auto_rename_skips_existing() {
        let tmp = TempDir::new().unwrap();
        let original = tmp.path().join("file.txt");
        let conflict1 = tmp.path().join("file (1).txt");
        std::fs::write(&original, "a").unwrap();
        std::fs::write(&conflict1, "b").unwrap();

        let renamed = auto_rename(&original);
        assert_eq!(
            renamed.file_name().unwrap().to_str().unwrap(),
            "file (2).txt"
        );
    }

    #[tokio::test]
    async fn e2e_fixture_copy_and_create_dir() {
        let tmp = TempDir::new().unwrap();
        let left = tmp.path().join("left");
        let right = tmp.path().join("right");
        std::fs::create_dir_all(&left).unwrap();
        std::fs::create_dir_all(&right).unwrap();
        let source = left.join("f5-source.txt");
        std::fs::write(&source, "copy-me").unwrap();

        // F7：新建文件夹
        let new_dir = left.join("f7-new");
        std::fs::create_dir_all(&new_dir).unwrap();
        assert!(new_dir.is_dir());

        // F5 等价：复制到对窗
        let dest = right.join("f5-source.txt");
        std::fs::copy(&source, &dest).unwrap();
        assert_eq!(std::fs::read_to_string(&dest).unwrap(), "copy-me");
    }
}
