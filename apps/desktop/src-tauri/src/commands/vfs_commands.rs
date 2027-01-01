//! VFS IPC — `list_vfs`（G15）、`plan_operation` dispatch（G11）。

use std::path::{Path, PathBuf};

use goofy_archive::{
    append_named_to_archive, append_to_archive, create_backend_for_format, detect_format,
    open_backend, ArchiveEntry, ArchiveFormat, ArchiveReader, ArchiveWriter,
};
use goofy_core_ops::FileOpType;
use goofy_vfs::{
    capabilities, list as vfs_list, parse_path, plan_operation,
    OperationPlan, VfsCaps, VfsEntry, VfsOperation, VfsPath, REMOTE_PREFIX,
};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::commands::remote_commands::{list_remote_entries, RemoteEntry, RemoteSessionStore};

// ---------------------------------------------------------------------------
// DTO（IPC / 前端契约）
// ---------------------------------------------------------------------------

/// 统一列表行（V2 `list_vfs`）。
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfsEntryDto {
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
    pub mtime: Option<f64>,
    pub child_path: String,
    pub archive_inner: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfsCapsDto {
    pub list: bool,
    pub read: bool,
    pub write: bool,
    pub delete: bool,
    pub mkdir: bool,
    pub drag_source: bool,
    pub drag_target: bool,
    pub extract_to_local: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum OperationPlanDto {
    FileOps {
        #[serde(rename = "type")]
        op_type: String,
        sources: Vec<String>,
        dest: String,
    },
    ExtractArchive {
        archive: String,
        inner_entries: Vec<String>,
        dest: String,
    },
    Compress {
        sources: Vec<String>,
        dest_archive: String,
        format: String,
    },
    AppendArchive {
        sources: Vec<String>,
        dest_archive: String,
        format: String,
    },
    ArchiveInterCopy {
        sources: Vec<String>,
        dest_archive: String,
    },
    Unsupported {
        reason: String,
    },
}

impl From<VfsEntry> for VfsEntryDto {
    fn from(e: VfsEntry) -> Self {
        Self {
            name: e.name,
            is_directory: e.is_directory,
            size: e.size,
            mtime: e.mtime.map(|m| m as f64),
            child_path: e.child_path,
            archive_inner: e.archive_inner,
        }
    }
}

impl From<VfsCaps> for VfsCapsDto {
    fn from(c: VfsCaps) -> Self {
        Self {
            list: c.list,
            read: c.read,
            write: c.write,
            delete: c.delete,
            mkdir: c.mkdir,
            drag_source: c.drag_source,
            drag_target: c.drag_target,
            extract_to_local: c.extract_to_local,
        }
    }
}

fn format_label(fmt: ArchiveFormat) -> &'static str {
    fmt.label()
}

pub fn operation_plan_to_dto(plan: OperationPlan) -> OperationPlanDto {
    match plan {
        OperationPlan::FileOps { op, sources, dest } => {
            let op_type = match op {
                FileOpType::Copy => "copy",
                FileOpType::Move => "move",
                FileOpType::Delete => "delete",
            }
            .to_string();
            OperationPlanDto::FileOps {
                op_type,
                sources: sources
                    .iter()
                    .map(|p| p.to_string_lossy().to_string())
                    .collect(),
                dest: dest.to_string_lossy().to_string(),
            }
        }
        OperationPlan::ExtractArchive {
            archive,
            inner_entries,
            dest,
        } => OperationPlanDto::ExtractArchive {
            archive: archive.to_string_lossy().to_string(),
            inner_entries,
            dest: dest.to_string_lossy().to_string(),
        },
        OperationPlan::Compress {
            sources,
            dest_archive,
            format,
        } => OperationPlanDto::Compress {
            sources: sources
                .iter()
                .map(|p| p.to_string_lossy().to_string())
                .collect(),
            dest_archive: dest_archive.to_string_lossy().to_string(),
            format: format_label(format).to_string(),
        },
        OperationPlan::AppendArchive {
            sources,
            dest_archive,
            format,
        } => OperationPlanDto::AppendArchive {
            sources: sources
                .iter()
                .map(|p| p.to_string_lossy().to_string())
                .collect(),
            dest_archive: dest_archive.to_string_lossy().to_string(),
            format: format_label(format).to_string(),
        },
        OperationPlan::ArchiveInterCopy {
            sources,
            dest_archive,
        } => OperationPlanDto::ArchiveInterCopy {
            sources: sources
                .iter()
                .map(|p| p.to_string_lossy().to_string())
                .collect(),
            dest_archive: dest_archive.to_string_lossy().to_string(),
        },
        OperationPlan::Unsupported { reason } => OperationPlanDto::Unsupported { reason },
    }
}

/// DTO → 领域计划（`execute_vfs_operation` IPC）。
pub fn operation_plan_from_dto(dto: OperationPlanDto) -> Result<OperationPlan, String> {
    match dto {
        OperationPlanDto::FileOps { .. } => {
            Err("FileOps 应使用 copy_files / move_files".to_string())
        }
        OperationPlanDto::ExtractArchive {
            archive,
            inner_entries,
            dest,
        } => Ok(OperationPlan::ExtractArchive {
            archive: PathBuf::from(archive),
            inner_entries,
            dest: PathBuf::from(dest),
        }),
        OperationPlanDto::Compress {
            sources,
            dest_archive,
            format,
        } => Ok(OperationPlan::Compress {
            sources: sources.into_iter().map(PathBuf::from).collect(),
            dest_archive: PathBuf::from(dest_archive),
            format: ArchiveFormat::from_compress_label(&format).map_err(|e| e.to_string())?,
        }),
        OperationPlanDto::AppendArchive {
            sources,
            dest_archive,
            format,
        } => Ok(OperationPlan::AppendArchive {
            sources: sources.into_iter().map(PathBuf::from).collect(),
            dest_archive: PathBuf::from(dest_archive),
            format: ArchiveFormat::from_compress_label(&format).map_err(|e| e.to_string())?,
        }),
        OperationPlanDto::ArchiveInterCopy {
            sources,
            dest_archive,
        } => Ok(OperationPlan::ArchiveInterCopy {
            sources: sources.into_iter().map(PathBuf::from).collect(),
            dest_archive: PathBuf::from(dest_archive),
        }),
        OperationPlanDto::Unsupported { reason } => {
            Err(reason)
        }
    }
}

fn remote_entry_to_vfs(session_id: &str, parent_remote: &str, entry: RemoteEntry) -> VfsEntryDto {
    let parent = parent_remote.trim_end_matches('/');
    let child_remote = if parent.is_empty() || parent == "/" {
        format!("/{}", entry.name)
    } else {
        format!("{}/{}", parent, entry.name)
    };
    VfsEntryDto {
        name: entry.name,
        is_directory: entry.is_directory,
        size: if entry.is_directory {
            None
        } else {
            Some(entry.size)
        },
        mtime: entry.mtime,
        child_path: format!("{REMOTE_PREFIX}{session_id}{child_remote}"),
        archive_inner: None,
    }
}

/// 核心列表逻辑（可单测；G15 Remote 分支）。
pub fn list_vfs_impl(
    path: &str,
    remote_store: Option<&RemoteSessionStore>,
) -> Result<Vec<VfsEntryDto>, String> {
    let vfs = parse_path(path).map_err(|e| e.to_string())?;

    if let VfsPath::Remote {
        session_id,
        remote_path,
    } = &vfs
    {
        let store = remote_store.ok_or_else(|| "远程列表需要会话存储".to_string())?;
        let entries = list_remote_entries(store, session_id, remote_path)?;
        return Ok(entries
            .into_iter()
            .map(|e| remote_entry_to_vfs(session_id, remote_path, e))
            .collect());
    }

    vfs_list(&vfs)
        .map_err(|e| e.to_string())
        .map(|rows| rows.into_iter().map(VfsEntryDto::from).collect())
}

/// 执行 `plan_operation` 结果（G11 dispatch）。
pub fn execute_operation_plan(plan: OperationPlan) -> Result<(), String> {
    match plan {
        OperationPlan::FileOps { .. } => Err("FileOps 应使用 copy_files / move_files".to_string()),
        OperationPlan::ExtractArchive {
            archive,
            inner_entries,
            dest,
        } => dispatch_extract(&archive, &dest, inner_entries),
        OperationPlan::Compress {
            sources,
            dest_archive,
            format,
        } => dispatch_compress(&sources, &dest_archive, format),
        OperationPlan::AppendArchive {
            sources,
            dest_archive,
            format,
        } => dispatch_append(&sources, &dest_archive, format),
        OperationPlan::ArchiveInterCopy {
            sources,
            dest_archive,
        } => dispatch_archive_inter_copy(&sources, &dest_archive),
        OperationPlan::Unsupported { reason } => Err(reason),
    }
}


fn dispatch_append(
    sources: &[PathBuf],
    dest_archive: &Path,
    format: ArchiveFormat,
) -> Result<(), String> {
    if sources.is_empty() {
        return Err("未指定要追加的文件".to_string());
    }
    if !format.supports_append() {
        return Err("不能向只读归档文件追加内容（7z/rar 请新建归档）".to_string());
    }
    if !dest_archive.is_file() {
        return Err(format!("归档文件不存在: {}", dest_archive.display()));
    }
    if let Ok(existing) = detect_format(dest_archive) {
        if existing != format {
            return Err("目标归档格式与扩展名不一致".to_string());
        }
    }
    append_to_archive(format, dest_archive, sources).map_err(|e| e.to_string())
}

fn dispatch_archive_inter_copy(sources: &[PathBuf], dest_archive: &Path) -> Result<(), String> {
    if sources.is_empty() {
        return Err("未选择源路径".to_string());
    }
    if !dest_archive.is_file() {
        return Err(format!("目标归档不存在: {}", dest_archive.display()));
    }

    let dest_format = detect_format(dest_archive).map_err(|e| e.to_string())?;
    if !dest_format.supports_append() {
        return Err("不能向只读归档文件追加内容（7z/rar）".to_string());
    }

    let tmp = tempfile::TempDir::new().map_err(|e| e.to_string())?;
    let mut named_entries: Vec<(String, PathBuf)> = Vec::new();

    for (idx, src) in sources.iter().enumerate() {
        let vfs = parse_path(&src.to_string_lossy()).map_err(|e| e.to_string())?;
        let VfsPath::Archive {
            archive_file,
            inner,
        } = vfs
        else {
            return Err("源须均为归档内路径".to_string());
        };
        if inner.is_empty() {
            return Err("不能复制归档根实体；请选择内部条目".to_string());
        }

        let extract_root = tmp.path().join(format!("src_{idx}"));
        std::fs::create_dir_all(&extract_root).map_err(|e| e.to_string())?;
        let backend = open_backend(&archive_file).map_err(|e| e.to_string())?;
        backend
            .extract(&extract_root, Some(std::slice::from_ref(&inner)))
            .map_err(|e| e.to_string())?;

        let disk_path = extract_root.join(&inner);
        if !disk_path.exists() {
            return Err(format!("提取失败: {}", inner));
        }

        let archive_name = inner.trim_end_matches('/').to_string();
        named_entries.push((archive_name, disk_path));
    }

    append_named_to_archive(dest_format, dest_archive, &named_entries)
        .map_err(|e| e.to_string())
}


fn dispatch_extract(
    archive: &Path,
    dest: &Path,
    inner_entries: Vec<String>,
) -> Result<(), String> {
    if !archive.exists() {
        return Err(format!("归档文件不存在: {}", archive.display()));
    }
    std::fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    let backend = open_backend(archive).map_err(|e| e.to_string())?;
    let entries_ref = if inner_entries.is_empty() {
        None
    } else {
        Some(inner_entries.as_slice())
    };
    backend.extract(dest, entries_ref).map_err(|e| e.to_string())
}

fn dispatch_compress(
    sources: &[PathBuf],
    dest_archive: &Path,
    format: ArchiveFormat,
) -> Result<(), String> {
    if sources.is_empty() {
        return Err("未指定要压缩的文件".to_string());
    }
    if !format.supports_compress_create() {
        return Err("不支持的压缩格式".to_string());
    }
    if dest_archive.exists() {
        if let Ok(existing) = goofy_archive::detect_format(dest_archive) {
            if !existing.supports_append() {
                return Err("不能向只读归档文件追加内容（7z/rar 请新建归档）".to_string());
            }
        }
    }
    if let Some(parent) = dest_archive.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let backend = create_backend_for_format(format, dest_archive).map_err(|e| e.to_string())?;
    backend
        .create(sources, dest_archive)
        .map_err(|e| e.to_string())
}

/// `VfsEntry` → 旧版 `ArchiveEntry`（过渡 IPC）。
pub fn vfs_entry_to_archive_entry(e: &VfsEntryDto) -> ArchiveEntry {
    ArchiveEntry {
        name: e.name.clone(),
        path: e
            .archive_inner
            .clone()
            .unwrap_or_else(|| e.name.clone()),
        size: e.size.unwrap_or(0),
        compressed_size: e.size.unwrap_or(0),
        is_directory: e.is_directory,
        mtime: e.mtime,
    }
}

// ---------------------------------------------------------------------------
// Tauri commands
// ---------------------------------------------------------------------------

/// 统一虚拟路径列表（Local / Archive / Remote）。
#[tauri::command]
pub fn list_vfs(
    path: String,
    store: State<'_, RemoteSessionStore>,
) -> Result<Vec<VfsEntryDto>, String> {
    list_vfs_impl(&path, Some(store.inner()))
}

/// 路径能力位。
#[tauri::command]
pub fn get_vfs_capabilities(path: String) -> Result<VfsCapsDto, String> {
    let vfs = parse_path(&path).map_err(|e| e.to_string())?;
    Ok(capabilities(&vfs).into())
}

/// 操作路由（G11）；返回计划 JSON，不执行。
#[tauri::command]
pub fn plan_vfs_operation(
    sources: Vec<String>,
    dest: String,
    op: String,
) -> Result<OperationPlanDto, String> {
    let sources: Vec<PathBuf> = sources.into_iter().map(PathBuf::from).collect();
    let vfs_op = match op.to_lowercase().as_str() {
        "copy" => VfsOperation::Copy,
        "move" => VfsOperation::Move,
        "compress" => VfsOperation::Compress,
        other => return Err(format!("不支持的操作: {}", other)),
    };
    Ok(operation_plan_to_dto(plan_operation(
        &sources,
        Path::new(&dest),
        vfs_op,
    )))
}

/// 执行 `plan_vfs_operation` 返回的计划（G11 dispatch）。
#[tauri::command]
pub fn execute_vfs_operation(plan: OperationPlanDto) -> Result<(), String> {
    execute_operation_plan(operation_plan_from_dto(plan)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use goofy_archive::create_zip;
    use tempfile::TempDir;

    #[test]
    fn list_vfs_local_directory() {
        let tmp = TempDir::new().unwrap();
        std::fs::write(tmp.path().join("a.txt"), "x").unwrap();
        let entries = list_vfs_impl(&tmp.path().to_string_lossy(), None).unwrap();
        assert!(entries.iter().any(|e| e.name == "a.txt"));
    }

    #[test]
    fn list_vfs_archive_root() {
        let tmp = TempDir::new().unwrap();
        let src = tmp.path().join("hello.txt");
        std::fs::write(&src, "hi").unwrap();
        let archive = tmp.path().join("pkg.zip");
        create_zip(&[src], &archive).unwrap();

        let display = archive.to_string_lossy().to_string();
        let entries = list_vfs_impl(&display, None).unwrap();
        assert!(entries.iter().any(|e| e.name == "hello.txt"));
        assert!(entries[0].archive_inner.is_some());
    }

    #[test]
    fn list_vfs_archive_7z() {
        let tmp = TempDir::new().unwrap();
        let src = tmp.path().join("src");
        std::fs::create_dir_all(src.join("docs")).unwrap();
        std::fs::write(src.join("docs/readme.txt"), "7z").unwrap();
        let archive = tmp.path().join("pkg.7z");
        sevenz_rust2::compress_to_path(&src, &archive).unwrap();

        let display = archive.to_string_lossy().to_string();
        let entries = list_vfs_impl(&display, None).unwrap();
        assert!(entries.iter().any(|e| e.name == "docs" && e.is_directory));
    }

    #[test]
    fn list_vfs_archive_rar() {
        use rars::rar15_40::{write_stored_archive, StoredEntry, WriterOptions};

        let tmp = TempDir::new().unwrap();
        let entries = [StoredEntry {
            name: b"docs/readme.txt",
            data: b"rar",
            file_time: 0x5a21_0000,
            file_attr: 0x20,
            host_os: 3,
            password: None,
            file_comment: None,
        }];
        let bytes = write_stored_archive(&entries, WriterOptions::default()).unwrap();
        let archive = tmp.path().join("pkg.rar");
        std::fs::write(&archive, bytes).unwrap();

        let display = archive.to_string_lossy().to_string();
        let listed = list_vfs_impl(&display, None).unwrap();
        assert!(listed.iter().any(|e| e.name == "docs" && e.is_directory));
    }

    #[test]
    fn extract_via_plan_operation() {
        let tmp = TempDir::new().unwrap();
        let src = tmp.path().join("hello.txt");
        std::fs::write(&src, "Hello").unwrap();
        let archive = tmp.path().join("pkg.zip");
        create_zip(&[src], &archive).unwrap();

        let display = format!("{}/hello.txt", archive.to_string_lossy());
        let dest = tmp.path().join("out");
        let plan = plan_operation(
            &[PathBuf::from(display)],
            &dest,
            VfsOperation::Copy,
        );
        execute_operation_plan(plan).unwrap();
        assert_eq!(
            std::fs::read_to_string(dest.join("hello.txt")).unwrap(),
            "Hello"
        );
    }

    #[test]
    fn extract_selective_via_plan_operation() {
        let tmp = TempDir::new().unwrap();
        let a = tmp.path().join("a.txt");
        let b = tmp.path().join("b.txt");
        std::fs::write(&a, "A").unwrap();
        std::fs::write(&b, "B").unwrap();
        let archive = tmp.path().join("pkg.zip");
        create_zip(&[a, b], &archive).unwrap();

        let src_a = format!("{}/a.txt", archive.to_string_lossy());
        let src_b = format!("{}/b.txt", archive.to_string_lossy());
        let dest = tmp.path().join("out");
        let plan = plan_operation(
            &[PathBuf::from(src_a), PathBuf::from(src_b)],
            &dest,
            VfsOperation::Copy,
        );
        execute_operation_plan(plan).unwrap();
        assert_eq!(std::fs::read_to_string(dest.join("a.txt")).unwrap(), "A");
        assert_eq!(std::fs::read_to_string(dest.join("b.txt")).unwrap(), "B");
        assert!(!dest.join("c.txt").exists());
    }


    #[test]
    fn append_via_plan_operation() {
        let tmp = TempDir::new().unwrap();
        let existing = tmp.path().join("hello.txt");
        std::fs::write(&existing, "Hello").unwrap();
        let archive = tmp.path().join("pkg.zip");
        create_zip(std::slice::from_ref(&existing), &archive).unwrap();

        let new_file = tmp.path().join("extra.txt");
        std::fs::write(&new_file, "Extra").unwrap();
        let plan = plan_operation(
            std::slice::from_ref(&new_file),
            &archive,
            VfsOperation::Copy,
        );
        match &plan {
            OperationPlan::AppendArchive { .. } => {}
            other => panic!("expected AppendArchive, got {:?}", other),
        }
        execute_operation_plan(plan).unwrap();

        let backend = open_backend(&archive).unwrap();
        let listed = backend.list("").unwrap();
        let names: Vec<_> = listed.iter().map(|e| e.name.as_str()).collect();
        assert!(names.contains(&"hello.txt"));
        assert!(names.contains(&"extra.txt"));
    }

    #[test]
    fn archive_inter_copy_via_plan_operation() {
        let tmp = TempDir::new().unwrap();
        let a_txt = tmp.path().join("a.txt");
        std::fs::write(&a_txt, "from-a").unwrap();
        let archive_a = tmp.path().join("a.zip");
        create_zip(&[a_txt], &archive_a).unwrap();

        let b_seed = tmp.path().join("seed.txt");
        std::fs::write(&b_seed, "seed").unwrap();
        let archive_b = tmp.path().join("b.zip");
        create_zip(&[b_seed], &archive_b).unwrap();

        let src = format!("{}/a.txt", archive_a.to_string_lossy());
        let plan = plan_operation(
            &[PathBuf::from(src)],
            &archive_b,
            VfsOperation::Copy,
        );
        match &plan {
            OperationPlan::ArchiveInterCopy { .. } => {}
            other => panic!("expected ArchiveInterCopy, got {:?}", other),
        }
        execute_operation_plan(plan).unwrap();

        let backend = open_backend(&archive_b).unwrap();
        let listed = backend.list("").unwrap();
        let names: Vec<_> = listed.iter().map(|e| e.name.as_str()).collect();
        assert!(names.contains(&"seed.txt"));
        assert!(names.contains(&"a.txt"));
    }

    #[test]
    fn compress_via_plan_operation() {
        let tmp = TempDir::new().unwrap();
        let src = tmp.path().join("a.txt");
        std::fs::write(&src, "data").unwrap();
        let archive = tmp.path().join("out.zip");
        let plan = plan_operation(
            std::slice::from_ref(&src),
            &archive,
            VfsOperation::Compress,
        );
        execute_operation_plan(plan).unwrap();
        assert!(archive.exists());
    }
}
