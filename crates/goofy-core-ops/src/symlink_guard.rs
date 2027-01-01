//! 目录遍历时的 (dev, ino) 去重，防止符号链接/硬链接导致无限递归。

use std::collections::HashSet;
use std::path::Path;

#[cfg(unix)]
use std::os::unix::fs::MetadataExt;

/// 单次文件操作（复制/移动树）内复用的遍历守卫。
#[derive(Debug, Default)]
pub struct SymlinkCycleGuard {
    #[cfg(unix)]
    visited: HashSet<(u64, u64)>,
}

impl SymlinkCycleGuard {
    pub fn new() -> Self {
        Self::default()
    }

    /// 进入目录前登记；若 (dev, ino) 已见过则判定为环。
    pub fn enter_directory(&mut self, path: &Path) -> Result<(), String> {
        #[cfg(unix)]
        {
            let meta = std::fs::metadata(path)
                .map_err(|e| format!("读取目录元数据失败 {}: {}", path.display(), e))?;
            let id = (meta.dev(), meta.ino());
            if !self.visited.insert(id) {
                return Err(format!("检测到目录遍历循环: {}", path.display()));
            }
        }
        #[cfg(not(unix))]
        {
            let _ = path;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    #[cfg(unix)]
    use std::os::unix::fs::symlink;

    #[test]
    #[cfg(unix)]
    fn detects_directory_revisit_as_cycle() {
        let tmp = tempfile::tempdir().unwrap();
        let sub = tmp.path().join("sub");
        fs::create_dir(&sub).unwrap();
        let mut guard = SymlinkCycleGuard::new();
        guard.enter_directory(&sub).unwrap();
        assert!(guard.enter_directory(&sub).is_err());
    }

    #[test]
    #[cfg(unix)]
    fn symlink_dir_not_followed_for_cycle_via_guard_on_target() {
        let tmp = tempfile::tempdir().unwrap();
        let a = tmp.path().join("a");
        let b = tmp.path().join("b");
        fs::create_dir(&a).unwrap();
        symlink(&a, &b).unwrap();
        let mut guard = SymlinkCycleGuard::new();
        guard.enter_directory(&a).unwrap();
        // `b` 与 `a` 同 inode，第二次 enter 应失败
        assert!(guard.enter_directory(&b).is_err());
    }
}
