use serde_json::Value;
use tauri::AppHandle;
use tauri::Manager;

/// 配置文件名常量
const CONFIG_FILE_NAME: &str = "goofy-config.json";
const LEGACY_CONFIG_FILE_NAME: &str = "explorasa-config.json";

/// 获取配置文件完整路径，不存在则创建配置目录
async fn resolve_config_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("无法获取配置目录: {e}"))?;

    if !config_dir.exists() {
        tokio::fs::create_dir_all(&config_dir)
            .await
            .map_err(|e| format!("创建配置目录失败: {e}"))?;
    }

    Ok(config_dir.join(CONFIG_FILE_NAME))
}

/// 从磁盘加载用户配置 JSON；文件不存在时返回空对象
#[tauri::command]
pub async fn load_config(app: AppHandle) -> Result<Value, String> {
    let config_path = resolve_config_path(&app).await?;
    let read_path = if config_path.exists() {
        config_path
    } else {
        let legacy_path = config_path.with_file_name(LEGACY_CONFIG_FILE_NAME);
        if !legacy_path.exists() {
            return Ok(serde_json::json!({}));
        }
        legacy_path
    };

    let content = tokio::fs::read_to_string(&read_path)
        .await
        .map_err(|e| format!("读取配置文件失败: {e}"))?;

    serde_json::from_str(&content).map_err(|e| {
        log::warn!("配置文件解析失败，将返回空配置: {e}");
        format!("配置文件格式错误: {e}")
    })
}

/// 将配置 JSON 持久化到磁盘（pretty-print 方便用户手动编辑）
#[tauri::command]
pub async fn save_config(app: AppHandle, config: Value) -> Result<(), String> {
    let config_path = resolve_config_path(&app).await?;

    let json = serde_json::to_string_pretty(&config).map_err(|e| format!("序列化配置失败: {e}"))?;

    tokio::fs::write(&config_path, json)
        .await
        .map_err(|e| format!("写入配置文件失败: {e}"))?;

    Ok(())
}

/// 重置配置：删除配置文件，下次 load_config 会返回空对象（前端使用默认值）
#[tauri::command]
pub async fn reset_config(app: AppHandle) -> Result<(), String> {
    let config_path = resolve_config_path(&app).await?;

    if config_path.exists() {
        tokio::fs::remove_file(&config_path)
            .await
            .map_err(|e| format!("删除配置文件失败: {e}"))?;
    }

    Ok(())
}
