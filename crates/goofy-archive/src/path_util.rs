//! 虚拟路径内条目名与子目录判定。

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use walkdir::WalkDir;

use crate::error::ArchiveError;

/// 从归档内完整路径取最后一级显示名。
pub fn entry_display_name(full_path: &str) -> String {
    let trimmed = full_path.trim_end_matches('/');
    trimmed.rsplit('/').next().unwrap_or(trimmed).to_string()
}

/// 判断条目是否为 `inner_dir` 的直接子项（一级）。
pub fn is_direct_child(entry_path: &str, inner_dir: &str) -> bool {
    let normalized = entry_path.trim_end_matches('/');
    let prefix = if inner_dir.is_empty() {
        String::new()
    } else {
        let mut p = inner_dir.trim_end_matches('/').to_string();
        p.push('/');
        p
    };

    if !normalized.starts_with(&prefix) {
        return false;
    }

    let relative = &normalized[prefix.len()..];
    !relative.is_empty() && !relative.contains('/')
}

/// RFC-001 / RFC-019：归档内同名冲突时递增 `(2)`、`(3)` …
pub fn autorename_in_set(original: &str, existing: &HashSet<String>) -> String {
    if !existing.contains(original) {
        return original.to_string();
    }

    let path = Path::new(original);
    let stem = path
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    let ext_suffix = path
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()));

    for i in 2u32.. {
        let candidate = match &ext_suffix {
            Some(ext) => format!("{} ({}){}", stem, i, ext),
            None => format!("{} ({})", stem, i),
        };
        if !existing.contains(&candidate) {
            return candidate;
        }
    }
    unreachable!()
}

/// 将压缩源展开为 `(归档内相对路径, 磁盘路径)`（与 ZIP 创建逻辑对齐）。
pub fn collect_compress_sources(
    sources: &[PathBuf],
) -> Result<Vec<(String, PathBuf)>, ArchiveError> {
    let mut out = Vec::new();
    for source in sources {
        if source.is_dir() {
            let base = source.parent().unwrap_or(source.as_path());
            for entry in WalkDir::new(source).min_depth(1) {
                let entry = entry.map_err(|e| ArchiveError::io(e.to_string()))?;
                let path = entry.path();
                if path.is_dir() {
                    continue;
                }
                let archive_name = path
                    .strip_prefix(base)
                    .map_err(|e| ArchiveError::other(e.to_string()))?
                    .to_string_lossy()
                    .replace('\\', "/");
                out.push((archive_name, path.to_path_buf()));
            }
        } else {
            let name = source
                .file_name()
                .ok_or_else(|| ArchiveError::other(format!("无效源路径: {}", source.display())))?
                .to_string_lossy()
                .to_string();
            out.push((name, source.clone()));
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn entry_display_name_cases() {
        assert_eq!(entry_display_name("folder/file.txt"), "file.txt");
        assert_eq!(entry_display_name("folder/sub/"), "sub");
        assert_eq!(entry_display_name("root.txt"), "root.txt");
    }

    #[test]
    fn is_direct_child_cases() {
        assert!(is_direct_child("file.txt", ""));
        assert!(is_direct_child("dir/", ""));
        assert!(!is_direct_child("dir/file.txt", ""));
        assert!(is_direct_child("dir/file.txt", "dir"));
        assert!(is_direct_child("dir/sub/", "dir"));
        assert!(!is_direct_child("dir/sub/file.txt", "dir"));
    }

    #[test]
    fn autorename_in_set_increments_from_two() {
        let mut existing = HashSet::new();
        existing.insert("foo.txt".to_string());
        assert_eq!(autorename_in_set("foo.txt", &existing), "foo (2).txt");
        existing.insert("foo (2).txt".to_string());
        assert_eq!(autorename_in_set("foo.txt", &existing), "foo (3).txt");
    }

    #[test]
    fn autorename_in_set_unchanged_when_free() {
        let existing = HashSet::new();
        assert_eq!(autorename_in_set("bar.txt", &existing), "bar.txt");
    }
}
