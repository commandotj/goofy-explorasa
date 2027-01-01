//! RFC-031：解析 CLI 路径参数并转发给前端。

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, State, Wry};

/// 冷启动时暂存路径，待前端 `take_pending_cli_paths` 拉取。
pub struct PendingCliPaths(pub Mutex<Vec<String>>);

pub const CLI_OPEN_PATHS_EVENT: &str = "cli-open-paths";

/// 将主窗口置前（单实例二次启动）。
pub fn focus_main_window(app: &AppHandle<Wry>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// 从 argv 提取可打开的路径（跳过可执行文件路径与 `-` 开关）。
pub fn extract_path_args(args: &[String]) -> Vec<String> {
    args.iter()
        .skip(1)
        .filter(|arg| !arg.starts_with('-'))
        .cloned()
        .collect()
}

/// 将 CLI 参数字符串解析为规范目录路径（文件则取其父目录）。
pub fn normalize_open_path(arg: &str, cwd: &Path) -> Option<String> {
    let trimmed = arg.trim();
    if trimmed.is_empty() {
        return None;
    }

    let expanded = expand_tilde(trimmed)?;
    let path = if Path::new(&expanded).is_absolute() {
        PathBuf::from(expanded)
    } else {
        cwd.join(expanded)
    };

    let canonical = path.canonicalize().ok()?;
    if canonical.is_dir() {
        return Some(canonical.to_string_lossy().into_owned());
    }
    if canonical.is_file() {
        return canonical
            .parent()
            .map(|parent| parent.to_string_lossy().into_owned());
    }
    None
}

/// 批量解析 CLI 路径参数。
pub fn parse_cli_paths(args: &[String], cwd: &Path) -> Vec<String> {
    extract_path_args(args)
        .into_iter()
        .filter_map(|arg| normalize_open_path(&arg, cwd))
        .collect()
}

/// 二次启动：聚焦窗口并向已运行实例 emit 路径。
pub fn handle_second_instance(app: &AppHandle<Wry>, args: Vec<String>, cwd: String) {
    focus_main_window(app);
    let paths = parse_cli_paths(&args, Path::new(&cwd));
    if paths.is_empty() {
        return;
    }
    let _ = app.emit(CLI_OPEN_PATHS_EVENT, &paths);
}

fn expand_tilde(path: &str) -> Option<String> {
    if let Some(rest) = path.strip_prefix("~/") {
        let home = dirs::home_dir()?;
        return Some(home.join(rest).to_string_lossy().into_owned());
    }
    if path == "~" {
        let home = dirs::home_dir()?;
        return Some(home.to_string_lossy().into_owned());
    }
    Some(path.to_string())
}

/// 前端冷启动拉取暂存路径。
#[tauri::command]
pub fn take_pending_cli_paths(state: State<'_, PendingCliPaths>) -> Vec<String> {
    state
        .0
        .lock()
        .map_or_else(|_| Vec::new(), |mut paths| std::mem::take(&mut *paths))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn extract_path_args_skips_flags_and_exe() {
        let args = vec![
            "/Applications/Goofy".into(),
            "-h".into(),
            "/tmp/a".into(),
            "--verbose".into(),
            "/tmp/b".into(),
        ];
        assert_eq!(
            extract_path_args(&args),
            vec!["/tmp/a".to_string(), "/tmp/b".to_string()]
        );
    }

    #[test]
    fn normalize_open_path_resolves_directory() {
        let dir = tempdir().unwrap();
        let path = normalize_open_path(dir.path().to_str().unwrap(), Path::new("/"));
        assert_eq!(
            path,
            Some(
                dir.path()
                    .canonicalize()
                    .unwrap()
                    .to_string_lossy()
                    .into_owned()
            )
        );
    }

    #[test]
    fn normalize_open_path_file_uses_parent_dir() {
        let dir = tempdir().unwrap();
        let file = dir.path().join("note.txt");
        fs::write(&file, "x").unwrap();
        let path = normalize_open_path(file.to_str().unwrap(), Path::new("/"));
        assert_eq!(
            path,
            Some(
                dir.path()
                    .canonicalize()
                    .unwrap()
                    .to_string_lossy()
                    .into_owned()
            )
        );
    }
}
