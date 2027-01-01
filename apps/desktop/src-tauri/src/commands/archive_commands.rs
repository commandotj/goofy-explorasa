//! 归档 IPC — 薄封装；业务逻辑在 `goofy-archive` + `vfs_commands`（RFC-019 V2）。

use std::path::{Path, PathBuf};

use goofy_archive::{ArchiveEntry, ArchiveFormat};
use goofy_vfs::{archive_display_path, plan_operation, OperationPlan, VfsOperation};

use crate::commands::vfs_commands::{execute_operation_plan, list_vfs_impl, vfs_entry_to_archive_entry};

/// 列出归档内容（过渡 IPC；内部 `list_vfs`）。
#[tauri::command]
pub fn list_archive(archive_path: String, inner_dir: String) -> Result<Vec<ArchiveEntry>, String> {
    let display = if inner_dir.is_empty() {
        archive_path
    } else {
        archive_display_path(Path::new(&archive_path), &inner_dir)
    };

    list_vfs_impl(&display, None)
        .map(|rows| rows.iter().map(vfs_entry_to_archive_entry).collect())
}

/// 解压归档（G11：`plan_operation` → dispatch）。
#[tauri::command]
pub fn extract_archive(
    archive_path: String,
    dest: String,
    entries: Option<Vec<String>>,
) -> Result<(), String> {
    let archive = PathBuf::from(&archive_path);
    let dest_path = PathBuf::from(&dest);

    if let Some(inner_list) = entries {
        let sources: Vec<PathBuf> = inner_list
            .iter()
            .map(|inner| PathBuf::from(archive_display_path(&archive, inner)))
            .collect();
        let plan = plan_operation(&sources, &dest_path, VfsOperation::Copy);
        return execute_operation_plan(plan);
    }

    execute_operation_plan(OperationPlan::ExtractArchive {
        archive,
        inner_entries: vec![],
        dest: dest_path,
    })
}

/// 创建归档（G11：`plan_operation` → dispatch）。
#[tauri::command]
pub fn compress_files(
    sources: Vec<String>,
    archive_path: String,
    format: String,
) -> Result<(), String> {
    let source_paths: Vec<PathBuf> = sources.iter().map(PathBuf::from).collect();
    let dest = PathBuf::from(&archive_path);

    if source_paths.is_empty() {
        return Err("未指定要压缩的文件".to_string());
    }

    let plan = plan_operation(&source_paths, &dest, VfsOperation::Compress);
    match plan {
        OperationPlan::Compress { .. } => {
            let fmt = ArchiveFormat::from_compress_label(&format).map_err(|e| e.to_string())?;
            execute_operation_plan(OperationPlan::Compress {
                sources: source_paths,
                dest_archive: dest,
                format: fmt,
            })
        }
        OperationPlan::Unsupported { reason } => Err(reason),
        _ => Err("压缩路由失败".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn setup(tmp: &TempDir) -> String {
        std::fs::write(tmp.path().join("hello.txt"), "Hello World").unwrap();
        tmp.path()
            .join("hello.txt")
            .to_string_lossy()
            .to_string()
    }

    #[test]
    fn list_archive_command_zip() {
        let tmp = TempDir::new().unwrap();
        let source = setup(&tmp);
        let archive = tmp.path().join("test.zip");
        compress_files(
            vec![source],
            archive.to_string_lossy().to_string(),
            "zip".to_string(),
        )
        .unwrap();

        let entries = list_archive(archive.to_string_lossy().to_string(), String::new()).unwrap();
        assert!(entries.iter().any(|e| e.name == "hello.txt"));
    }

    #[test]
    fn extract_archive_command_round_trip() {
        let tmp = TempDir::new().unwrap();
        let source = setup(&tmp);
        let archive = tmp.path().join("test.zip");
        compress_files(
            vec![source],
            archive.to_string_lossy().to_string(),
            "zip".to_string(),
        )
        .unwrap();

        let out = tmp.path().join("extracted");
        extract_archive(
            archive.to_string_lossy().to_string(),
            out.to_string_lossy().to_string(),
            None,
        )
        .unwrap();
        assert!(out.join("hello.txt").exists());
    }

    #[test]
    fn compress_empty_sources_rejected() {
        let result = compress_files(vec![], "/tmp/x.zip".to_string(), "zip".to_string());
        assert!(result.is_err());
    }

    #[test]
    fn list_archive_nonexistent() {
        assert!(list_archive("/nonexistent/path.zip".to_string(), String::new()).is_err());
    }
}
