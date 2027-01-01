//! `VfsPath` 解析与显示路径构造。

use std::path::{Path, PathBuf};

use crate::error::VfsError;

/// 远程路径前缀（与 `remote-bridge.ts` 一致）。
pub const REMOTE_PREFIX: &str = "remote://";

/// P0 可导航归档扩展名（长后缀优先；与 TS `ARCHIVE_EXTENSIONS` 对齐）。
pub const P0_ARCHIVE_EXTENSIONS: &[&str] = &[
    ".tar.bz2",
    ".tar.xz",
    ".tar.gz",
    ".tgz",
    ".zip",
    ".7z",
    ".rar",
    ".tar",
];

/// 虚拟路径 SSOT（Rust）。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum VfsPath {
    /// 本机真实路径
    Local(PathBuf),
    /// `remote://{session_id}/absolute/remote/path`
    Remote {
        session_id: String,
        remote_path: String,
    },
    /// P0 单层归档：`/path/archive.zip/inner`
    Archive {
        archive_file: PathBuf,
        inner: String,
    },
}

impl VfsPath {
    /// 转为 UI / IPC 使用的显示路径。
    pub fn to_display_path(&self) -> String {
        match self {
            Self::Local(path) => path.to_string_lossy().to_string(),
            Self::Remote {
                session_id,
                remote_path,
            } => format!("{REMOTE_PREFIX}{session_id}{remote_path}"),
            Self::Archive {
                archive_file,
                inner,
            } => archive_display_path(archive_file, inner),
        }
    }

    /// 是否为归档内路径（含归档根）。
    pub fn is_archive(&self) -> bool {
        matches!(self, Self::Archive { .. })
    }

    /// 是否为远程路径。
    pub fn is_remote(&self) -> bool {
        matches!(self, Self::Remote { .. })
    }
}

/// 归档显示路径：`/path/a.zip` 或 `/path/a.zip/inner`。
pub fn archive_display_path(archive_file: &Path, inner: &str) -> String {
    let base = archive_file.to_string_lossy();
    if inner.is_empty() {
        base.to_string()
    } else {
        format!("{}/{}", base, inner.replace('\\', "/"))
    }
}

/// 解析显示路径字符串 → `VfsPath`。
pub fn parse_path(display: &str) -> Result<VfsPath, VfsError> {
    if display.starts_with(REMOTE_PREFIX) {
        return parse_remote_path(display);
    }

    if let Some(archive) = parse_archive_segment(display) {
        return Ok(archive);
    }

    Ok(VfsPath::Local(PathBuf::from(display)))
}

fn parse_remote_path(display: &str) -> Result<VfsPath, VfsError> {
    let rest = &display[REMOTE_PREFIX.len()..];
    let slash_idx = rest.find('/').unwrap_or(rest.len());
    if slash_idx == 0 {
        return Err(VfsError::parse("remote:// 缺少 sessionId"));
    }

    let session_id = rest[..slash_idx].to_string();
    let remote_path = if slash_idx < rest.len() {
        rest[slash_idx..].to_string()
    } else {
        "/".to_string()
    };

    Ok(VfsPath::Remote {
        session_id,
        remote_path,
    })
}

fn parse_archive_segment(display: &str) -> Option<VfsPath> {
    let lower = display.to_lowercase();

    for ext in P0_ARCHIVE_EXTENSIONS {
        let Some(idx) = lower.find(ext) else {
            continue;
        };
        let after_ext = idx + ext.len();
        let char_after = display.chars().nth(after_ext);

        if let Some(ch) = char_after {
            if ch != '/' && ch != '\\' {
                continue;
            }
        }

        let archive_path = display[..after_ext].to_string();
        let inner = if char_after.is_some() {
            display[after_ext + 1..].replace('\\', "/")
        } else {
            String::new()
        };

        return Some(VfsPath::Archive {
            archive_file: PathBuf::from(archive_path),
            inner,
        });
    }

    None
}

/// 父目录显示路径（面包屑 / Backspace）。
pub fn parent_display_path(vfs: &VfsPath) -> Option<String> {
    match vfs {
        VfsPath::Local(path) => path.parent().map(|p| p.to_string_lossy().to_string()),
        VfsPath::Remote {
            session_id,
            remote_path,
        } => {
            let parent = Path::new(remote_path).parent()?;
            let parent_remote = if parent.as_os_str().is_empty() {
                "/".to_string()
            } else {
                parent.to_string_lossy().to_string()
            };
            Some(format!("{REMOTE_PREFIX}{session_id}{parent_remote}"))
        }
        VfsPath::Archive { archive_file, inner } => {
            if inner.is_empty() {
                archive_file.parent().map(|p| p.to_string_lossy().to_string())
            } else {
                let inner_path = Path::new(inner);
                let parent_inner = inner_path.parent().unwrap_or(Path::new(""));
                let parent_str = parent_inner.to_string_lossy();
                Some(archive_display_path(
                    archive_file,
                    if parent_str.is_empty() {
                        ""
                    } else {
                        &parent_str
                    },
                ))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_archive_inner_paths() {
        let vp = parse_path("/home/u/docs/archive.zip/folder/file.txt").unwrap();
        assert_eq!(
            vp,
            VfsPath::Archive {
                archive_file: PathBuf::from("/home/u/docs/archive.zip"),
                inner: "folder/file.txt".to_string(),
            }
        );
    }

    #[test]
    fn parse_tar_bz2_root_and_inner() {
        assert_eq!(
            parse_path("/tmp/pkg.tar.bz2").unwrap(),
            VfsPath::Archive {
                archive_file: PathBuf::from("/tmp/pkg.tar.bz2"),
                inner: String::new(),
            }
        );
        assert_eq!(
            parse_path("/tmp/pkg.tar.bz2/inner").unwrap(),
            VfsPath::Archive {
                archive_file: PathBuf::from("/tmp/pkg.tar.bz2"),
                inner: "inner".to_string(),
            }
        );
    }

    #[test]
    fn parse_local_file() {
        assert_eq!(
            parse_path("/home/u/file.txt").unwrap(),
            VfsPath::Local(PathBuf::from("/home/u/file.txt"))
        );
    }

    #[test]
    fn parse_remote_path() {
        assert_eq!(
            parse_path("remote://sess-1/var/www").unwrap(),
            VfsPath::Remote {
                session_id: "sess-1".to_string(),
                remote_path: "/var/www".to_string(),
            }
        );
    }

    #[test]
    fn parent_archive_inner() {
        let vp = parse_path("/tmp/a.zip/docs/readme.txt").unwrap();
        let parent = parent_display_path(&vp).unwrap();
        assert_eq!(parent, "/tmp/a.zip/docs");
    }

    #[test]
    fn parse_7z_root_and_inner() {
        assert_eq!(
            parse_path("/tmp/pkg.7z").unwrap(),
            VfsPath::Archive {
                archive_file: PathBuf::from("/tmp/pkg.7z"),
                inner: String::new(),
            }
        );
        assert_eq!(
            parse_path("/tmp/pkg.7z/docs").unwrap(),
            VfsPath::Archive {
                archive_file: PathBuf::from("/tmp/pkg.7z"),
                inner: "docs".to_string(),
            }
        );
    }

    #[test]
    fn parse_rar_root_and_inner() {
        assert_eq!(
            parse_path("/tmp/pkg.rar").unwrap(),
            VfsPath::Archive {
                archive_file: PathBuf::from("/tmp/pkg.rar"),
                inner: String::new(),
            }
        );
        assert_eq!(
            parse_path("/tmp/pkg.rar/docs").unwrap(),
            VfsPath::Archive {
                archive_file: PathBuf::from("/tmp/pkg.rar"),
                inner: "docs".to_string(),
            }
        );
    }
}
