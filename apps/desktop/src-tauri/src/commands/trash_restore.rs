//! 删除撤销保险库：删除进系统回收站前在配置目录保留副本，供 `restore_from_trash` 可靠恢复。

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

const VAULT_DIR_NAME: &str = "delete-undo-vault";
const MANIFEST_NAME: &str = "manifest.json";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct DeleteUndoManifest {
    /// 原绝对路径 → 保险库内副本路径
    entries: HashMap<String, String>,
}

fn config_root() -> Result<PathBuf, String> {
    let config = dirs::config_dir().ok_or("无法获取系统配置目录")?;
    Ok(config.join("goofy"))
}

fn vault_root() -> Result<PathBuf, String> {
    Ok(config_root()?.join(VAULT_DIR_NAME))
}

fn manifest_path() -> Result<PathBuf, String> {
    Ok(vault_root()?.join(MANIFEST_NAME))
}

fn load_manifest() -> Result<DeleteUndoManifest, String> {
    let path = manifest_path()?;
    if !path.exists() {
        return Ok(DeleteUndoManifest::default());
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("读取删除撤销清单失败: {}", e))?;
    serde_json::from_str(&raw).map_err(|e| format!("解析删除撤销清单失败: {}", e))
}

fn save_manifest(manifest: &DeleteUndoManifest) -> Result<(), String> {
    let root = vault_root()?;
    fs::create_dir_all(&root).map_err(|e| format!("创建保险库目录失败: {}", e))?;
    let json = serde_json::to_string_pretty(manifest)
        .map_err(|e| format!("序列化删除撤销清单失败: {}", e))?;
    fs::write(manifest_path()?, json).map_err(|e| format!("写入删除撤销清单失败: {}", e))
}

fn vault_copy_for(original: &Path) -> Result<PathBuf, String> {
    let root = vault_root()?;
    fs::create_dir_all(&root).map_err(|e| format!("创建保险库目录失败: {}", e))?;
    let name = original
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("item");
    let id = uuid::Uuid::new_v4();
    let dest = root.join(format!("{}-{}", id, name));
    Ok(dest)
}

fn copy_tree(src: &Path, dest: &Path) -> Result<(), String> {
    if src.is_dir() {
        copy_dir_recursive(src, dest)
    } else {
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {}", e))?;
        }
        fs::copy(src, dest).map_err(|e| format!("复制失败: {}", e))?;
        Ok(())
    }
}

fn copy_dir_recursive(src: &Path, dest: &Path) -> Result<(), String> {
    fs::create_dir_all(dest).map_err(|e| format!("创建目录失败: {}", e))?;
    for entry in fs::read_dir(src).map_err(|e| format!("读取目录失败: {}", e))? {
        let entry = entry.map_err(|e| format!("读取目录项失败: {}", e))?;
        let from = entry.path();
        let to = dest.join(entry.file_name());
        if from.is_dir() {
            copy_dir_recursive(&from, &to)?;
        } else {
            fs::copy(&from, &to).map_err(|e| format!("复制文件失败: {}", e))?;
        }
    }
    Ok(())
}

fn remove_tree(path: &Path) -> Result<(), String> {
    if path.is_dir() {
        fs::remove_dir_all(path).map_err(|e| format!("删除目录失败: {}", e))
    } else if path.exists() {
        fs::remove_file(path).map_err(|e| format!("删除文件失败: {}", e))
    } else {
        Ok(())
    }
}

/// 删除前登记保险库副本（随后仍 `trash::delete` 原路径）。
pub fn register_before_trash_delete(original: &Path) -> Result<(), String> {
    if !original.exists() {
        return Ok(());
    }
    let vault_path = vault_copy_for(original)?;
    copy_tree(original, &vault_path)?;
    let mut manifest = load_manifest()?;
    manifest.entries.insert(
        original.to_string_lossy().to_string(),
        vault_path.to_string_lossy().to_string(),
    );
    save_manifest(&manifest)
}

/// 从保险库（或回退系统回收站布局）恢复到原路径。
pub fn restore_path(original: &Path) -> Result<(), String> {
    if original.exists() {
        return Err(format!("目标已存在，无法恢复: {}", original.display()));
    }

    let key = original.to_string_lossy().to_string();
    let mut manifest = load_manifest()?;

    if let Some(vault_str) = manifest.entries.remove(&key) {
        let vault = PathBuf::from(&vault_str);
        if !vault.exists() {
            return Err(format!("保险库副本已丢失: {}", vault.display()));
        }
        if let Some(parent) = original.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建父目录失败: {}", e))?;
        }
        if fs::rename(&vault, original).is_err() {
            copy_tree(&vault, original)?;
            remove_tree(&vault)?;
        }
        save_manifest(&manifest)?;
        return Ok(());
    }

    // 回退：无保险库记录时尝试系统回收站启发式（Linux 等）
    restore_from_system_trash(original)
}

fn restore_from_system_trash(original: &Path) -> Result<(), String> {
    let trash_item = find_trash_item(original)
        .ok_or_else(|| format!("在回收站中未找到: {}", original.display()))?;

    if let Some(parent) = original.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建父目录失败: {}", e))?;
    }

    #[cfg(target_os = "macos")]
    {
        fs::copy(&trash_item, original).map_err(|e| {
            format!(
                "从回收站复制失败 {} → {}: {}",
                trash_item.display(),
                original.display(),
                e
            )
        })?;
        let _ = fs::remove_file(&trash_item);
        Ok(())
    }

    #[cfg(not(target_os = "macos"))]
    {
        fs::rename(&trash_item, original).map_err(|e| {
            format!(
                "恢复失败 {} → {}: {}",
                trash_item.display(),
                original.display(),
                e
            )
        })
    }
}

/// 批量恢复。
pub fn restore_paths(paths: &[String]) -> Result<(), String> {
    for p in paths {
        restore_path(Path::new(p))?;
    }
    Ok(())
}

fn find_trash_item(original: &Path) -> Option<PathBuf> {
    #[cfg(target_os = "macos")]
    {
        find_in_macos_trash(original)
    }
    #[cfg(target_os = "linux")]
    {
        find_in_freedesktop_trash(original).or_else(|| find_in_macos_trash(original))
    }
    #[cfg(target_os = "windows")]
    {
        find_in_windows_recycle_bin(original)
    }
    #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
    {
        let _ = original;
        None
    }
}

fn find_in_macos_trash(original: &Path) -> Option<PathBuf> {
    let home = dirs::home_dir()?;
    let name = original.file_name()?;
    let candidate = home.join(".Trash").join(name);
    candidate.exists().then_some(candidate)
}

#[cfg(target_os = "linux")]
fn find_in_freedesktop_trash(original: &Path) -> Option<PathBuf> {
    let home = dirs::home_dir()?;
    let trash_info = home.join(".local/share/Trash/info");
    let trash_files = home.join(".local/share/Trash/files");
    if !trash_info.is_dir() {
        return None;
    }

    let original_str = original.to_string_lossy();
    for entry in fs::read_dir(&trash_info).ok()? {
        let entry = entry.ok()?;
        let info_path = entry.path();
        if info_path.extension().and_then(|e| e.to_str()) != Some("trashinfo") {
            continue;
        }
        let content = fs::read_to_string(&info_path).ok()?;
        let path_line = content.lines().find(|l| l.starts_with("Path="))?;
        let encoded = path_line.trim_start_matches("Path=");
        let decoded = percent_decode_path(encoded);
        if decoded == original_str {
            let base = info_path.file_stem()?.to_str()?;
            let file_path = trash_files.join(base);
            if file_path.exists() {
                return Some(file_path);
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn find_in_windows_recycle_bin(original: &Path) -> Option<PathBuf> {
    let name = original.file_name()?.to_str()?;
    for drive in b'A'..=b'Z' {
        let root_path = PathBuf::from(format!("{}:\\$RECYCLE.BIN", drive as char));
        if !root_path.is_dir() {
            continue;
        }
        if let Ok(sids) = fs::read_dir(&root_path) {
            for sid in sids.flatten() {
                let sid_path = sid.path();
                if !sid_path.is_dir() {
                    continue;
                }
                if let Ok(entries) = fs::read_dir(&sid_path) {
                    for entry in entries.flatten() {
                        let p = entry.path();
                        if p.file_name().and_then(|n| n.to_str()) == Some(name) {
                            return Some(p);
                        }
                    }
                }
            }
        }
    }
    None
}

#[cfg(target_os = "linux")]
fn percent_decode_path(encoded: &str) -> String {
    let mut out = String::with_capacity(encoded.len());
    let bytes = encoded.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(byte) =
                u8::from_str_radix(std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or(""), 16)
            {
                out.push(byte as char);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i] as char);
        i += 1;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn vault_copy_roundtrip_logic() {
        let tmp = TempDir::new().unwrap();
        let original = tmp.path().join("gone.txt");
        std::fs::write(&original, "payload").unwrap();

        // 直接测 copy_tree + manifest 流程（不依赖系统 config 目录）
        let vault = tmp.path().join("vault-copy.txt");
        copy_tree(&original, &vault).unwrap();
        let mut manifest = DeleteUndoManifest::default();
        manifest.entries.insert(
            original.to_string_lossy().to_string(),
            vault.to_string_lossy().to_string(),
        );

        std::fs::remove_file(&original).unwrap();
        assert!(!original.exists());

        let vault_str = manifest
            .entries
            .remove(&original.to_string_lossy().to_string())
            .unwrap();
        let vault_p = PathBuf::from(vault_str);
        std::fs::rename(&vault_p, &original).unwrap();
        assert_eq!(std::fs::read_to_string(&original).unwrap(), "payload");
        let _ = manifest;
    }

    #[test]
    #[cfg(target_os = "linux")]
    fn percent_decode_handles_spaces() {
        assert_eq!(
            percent_decode_path("/home/user/a%20b.txt"),
            "/home/user/a b.txt"
        );
    }
}
