//! `VfsCaps` 查询。

use crate::entry::VfsCaps;
use crate::path::VfsPath;

/// 返回路径能力位（RFC §VfsCaps 表）。
pub fn capabilities(vfs: &VfsPath) -> VfsCaps {
    match vfs {
        VfsPath::Local(path) => {
            if path.is_file() {
                VfsCaps {
                    list: false,
                    read: true,
                    write: true,
                    delete: true,
                    mkdir: false,
                    drag_source: true,
                    drag_target: false,
                    extract_to_local: false,
                }
            } else {
                VfsCaps::LOCAL_DIR
            }
        }
        VfsPath::Archive { inner, .. } => {
            if inner.is_empty() {
                // 归档根：可 list；实体文件在父 Local 列表中才有 delete
                VfsCaps::ARCHIVE_INNER
            } else {
                VfsCaps::ARCHIVE_INNER
            }
        }
        VfsPath::Remote { .. } => VfsCaps::REMOTE_DIR,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn archive_inner_disallows_delete_and_drag() {
        let vp = VfsPath::Archive {
            archive_file: PathBuf::from("/tmp/a.zip"),
            inner: "docs".to_string(),
        };
        let caps = capabilities(&vp);
        assert!(caps.list);
        assert!(!caps.delete);
        assert!(!caps.drag_source);
        assert!(caps.extract_to_local);
    }
}
