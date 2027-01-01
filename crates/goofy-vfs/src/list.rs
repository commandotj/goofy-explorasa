//! `list()` — 仅 Local + Archive（G15；零 Tauri）。

use std::fs;
use std::path::Path;

use goofy_archive::{open_backend, ArchiveReader};

use crate::entry::VfsEntry;
use crate::error::VfsError;
use crate::path::{archive_display_path, VfsPath};

/// 列出目录内容。**不支持** `VfsPath::Remote`（由 V2 `list_vfs` command 分支）。
pub fn list(vfs: &VfsPath) -> Result<Vec<VfsEntry>, VfsError> {
    match vfs {
        VfsPath::Local(path) => list_local(path),
        VfsPath::Archive {
            archive_file,
            inner,
        } => list_archive(archive_file, inner),
        VfsPath::Remote { .. } => Err(VfsError::unsupported(
            "Remote 列表须由 list_vfs command 委托 list_remote（G15）",
        )),
    }
}

fn list_local(path: &Path) -> Result<Vec<VfsEntry>, VfsError> {
    if !path.exists() {
        return Err(VfsError::io(format!("路径不存在: {}", path.display())));
    }
    if path.is_file() {
        return Ok(vec![]);
    }

    let parent_display = path.to_string_lossy().to_string();
    let mut entries = Vec::new();

    for item in fs::read_dir(path).map_err(VfsError::io)? {
        let item = item.map_err(VfsError::io)?;
        let meta = item.metadata().map_err(VfsError::io)?;
        let name = item.file_name().to_string_lossy().to_string();
        let child_path = path.join(&name).to_string_lossy().to_string();
        let mtime = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as i64);

        entries.push(VfsEntry {
            name,
            is_directory: meta.is_dir(),
            size: if meta.is_file() { Some(meta.len()) } else { None },
            mtime,
            child_path,
            archive_inner: None,
        });
    }

    entries.sort_by(|a, b| {
        b.is_directory
            .cmp(&a.is_directory)
            .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    // child_path 使用绝对路径；若 parent 已是绝对则 join 正确
    let _ = parent_display;
    Ok(entries)
}

fn list_archive(archive_file: &Path, inner: &str) -> Result<Vec<VfsEntry>, VfsError> {
    let backend = open_backend(archive_file)?;
    let archive_entries = backend.list(inner)?;

    let entries = archive_entries
        .into_iter()
        .map(|ae| {
            let child_path = archive_display_path(archive_file, &ae.path);
            VfsEntry {
                name: ae.name,
                is_directory: ae.is_directory,
                size: if ae.is_directory { None } else { Some(ae.size) },
                mtime: ae.mtime.map(|m| m as i64),
                child_path,
                archive_inner: Some(ae.path),
            }
        })
        .collect();

    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;
    use goofy_archive::create_zip;
    use tempfile::TempDir;

    #[test]
    fn list_local_directory() {
        let tmp = TempDir::new().unwrap();
        std::fs::write(tmp.path().join("a.txt"), "x").unwrap();
        std::fs::create_dir(tmp.path().join("sub")).unwrap();

        let entries = list(&VfsPath::Local(tmp.path().to_path_buf())).unwrap();
        let names: Vec<_> = entries.iter().map(|e| e.name.as_str()).collect();
        assert!(names.contains(&"a.txt"));
        assert!(names.contains(&"sub"));
        assert!(entries.iter().all(|e| e.archive_inner.is_none()));
    }

    #[test]
    fn list_archive_root() {
        let tmp = TempDir::new().unwrap();
        let src = tmp.path().join("hello.txt");
        std::fs::write(&src, "Hello").unwrap();
        let archive = tmp.path().join("pkg.zip");
        create_zip(&[src], &archive).unwrap();

        let vp = VfsPath::Archive {
            archive_file: archive.clone(),
            inner: String::new(),
        };
        let entries = list(&vp).unwrap();
        assert!(entries.iter().any(|e| e.name == "hello.txt"));
        assert_eq!(
            entries[0].child_path,
            archive_display_path(&archive, "hello.txt")
        );
        assert_eq!(entries[0].archive_inner.as_deref(), Some("hello.txt"));
    }

    #[test]
    fn list_remote_returns_unsupported() {
        let vp = VfsPath::Remote {
            session_id: "s1".to_string(),
            remote_path: "/".to_string(),
        };
        assert!(list(&vp).is_err());
    }
}
