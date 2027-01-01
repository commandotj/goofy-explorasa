//! RAR：列表 / 解压走 `engine`（UnRAR）；创建用 `rars`（UnRAR 许可证禁止用其源码创建 RAR）。

use std::path::{Path, PathBuf};

use rars::Error as RarsError;

use crate::entry::ArchiveEntry;
use crate::error::ArchiveError;
use crate::path_util::collect_compress_sources;

fn map_rars_err(err: RarsError) -> ArchiveError {
    match err {
        RarsError::NeedPassword | RarsError::WrongPasswordOrCorruptData => {
            ArchiveError::PasswordRequired
        }
        RarsError::Io(io) => ArchiveError::io(io.message),
        other => ArchiveError::parse(other.to_string()),
    }
}


pub fn list_rar(archive_path: &Path, inner_dir: &str) -> Result<Vec<ArchiveEntry>, ArchiveError> {
    crate::engine::list(archive_path, inner_dir)
}

pub fn extract_rar(archive_path: &Path, dest: &Path, entries: Option<&[String]>) -> Result<(), ArchiveError> {
    crate::engine::extract(archive_path, dest, entries)
}

/// 创建 RAR 归档（压缩存储；不可追加到已有文件）。
pub fn create_rar(sources: &[PathBuf], archive_path: &Path) -> Result<(), ArchiveError> {
    use rars::rar15_40::{write_compressed_archive, FileEntry, WriterOptions};

    let files = collect_compress_sources(sources)?;
    if files.is_empty() {
        return Err(ArchiveError::other("未指定要压缩的文件"));
    }

    let payloads: Vec<(Vec<u8>, Vec<u8>)> = files
        .iter()
        .map(|(name, path)| {
            let data = std::fs::read(path).map_err(ArchiveError::io)?;
            Ok((name.as_bytes().to_vec(), data))
        })
        .collect::<Result<_, ArchiveError>>()?;

    let entries: Vec<FileEntry<'_>> = payloads
        .iter()
        .map(|(name, data)| FileEntry {
            name: name.as_slice(),
            data: data.as_slice(),
            file_time: 0x5a21_0000,
            file_attr: 0x20,
            host_os: 3,
            password: None,
            file_comment: None,
        })
        .collect();

    let bytes = write_compressed_archive(&entries, WriterOptions::default()).map_err(map_rars_err)?;
    if let Some(parent) = archive_path.parent() {
        std::fs::create_dir_all(parent).map_err(ArchiveError::io)?;
    }
    std::fs::write(archive_path, bytes).map_err(ArchiveError::io)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rars::rar15_40::{write_stored_archive, StoredEntry, WriterOptions};
    use tempfile::TempDir;

    fn write_fixture_rar(tmp: &TempDir) -> std::path::PathBuf {
        let entries = [
            StoredEntry {
                name: b"docs/readme.txt",
                data: b"Hello rar",
                file_time: 0x5a21_0000,
                file_attr: 0x20,
                host_os: 3,
                password: None,
                file_comment: None,
            },
            StoredEntry {
                name: b"docs/notes.txt",
                data: b"Notes",
                file_time: 0x5a21_0000,
                file_attr: 0x20,
                host_os: 3,
                password: None,
                file_comment: None,
            },
        ];
        let bytes = write_stored_archive(&entries, WriterOptions::default()).expect("create rar");
        let archive = tmp.path().join("fixture.rar");
        std::fs::write(&archive, bytes).unwrap();
        archive
    }

    #[test]
    fn list_rar_root_and_inner() {
        let tmp = TempDir::new().unwrap();
        let archive = write_fixture_rar(&tmp);

        let root = list_rar(&archive, "").unwrap();
        assert!(root.iter().any(|e| e.name == "docs" && e.is_directory));

        let inner = list_rar(&archive, "docs").unwrap();
        let names: Vec<_> = inner.iter().map(|e| e.name.as_str()).collect();
        assert!(names.contains(&"readme.txt"));
        assert!(names.contains(&"notes.txt"));
    }

    #[test]
    fn extract_rar_full_and_selective() {
        let tmp = TempDir::new().unwrap();
        let archive = write_fixture_rar(&tmp);

        let out = tmp.path().join("out-full");
        extract_rar(&archive, &out, None).unwrap();
        assert_eq!(
            std::fs::read_to_string(out.join("docs/readme.txt")).unwrap(),
            "Hello rar"
        );

        let out_sel = tmp.path().join("out-sel");
        extract_rar(&archive, &out_sel, Some(&["docs/notes.txt".to_string()])).unwrap();
        assert!(!out_sel.join("docs/readme.txt").exists());
        assert_eq!(
            std::fs::read_to_string(out_sel.join("docs/notes.txt")).unwrap(),
            "Notes"
        );
    }

    #[test]
    fn create_rar_round_trip() {
        let tmp = TempDir::new().unwrap();
        let src = tmp.path().join("hello.txt");
        std::fs::write(&src, "rar create").unwrap();
        let archive = tmp.path().join("created.rar");
        create_rar(&[src], &archive).unwrap();
        let listed = list_rar(&archive, "").unwrap();
        assert!(listed.iter().any(|e| e.name == "hello.txt"));
    }
}
