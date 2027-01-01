use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tokio::fs;

const USER_COMMANDS_FILENAME: &str = "user-commands.json";
const CURRENT_VERSION: u32 = 1;

/// 用户保存的一行 shell 命令（RFC-023 用户命令条）。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserCommand {
    pub id: String,
    pub name: String,
    pub command: String,
    pub sort_order: u32,
}

/// 持久化根结构。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserCommandsData {
    pub version: u32,
    pub commands: Vec<UserCommand>,
}

impl Default for UserCommandsData {
    fn default() -> Self {
        Self {
            version: CURRENT_VERSION,
            commands: Vec::new(),
        }
    }
}

fn user_commands_path() -> Result<PathBuf, String> {
    let config = dirs::config_dir().ok_or("无法获取系统配置目录")?;
    Ok(config.join("goofy").join(USER_COMMANDS_FILENAME))
}

fn legacy_user_commands_path() -> Result<PathBuf, String> {
    let config = dirs::config_dir().ok_or("无法获取系统配置目录")?;
    Ok(config.join("explorasa").join(USER_COMMANDS_FILENAME))
}

async fn ensure_config_dir() -> Result<(), String> {
    let config = dirs::config_dir().ok_or("无法获取系统配置目录")?;
    let dir = config.join("goofy");
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .await
            .map_err(|e| format!("创建配置目录失败: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn load_user_commands() -> Result<UserCommandsData, String> {
    let path = user_commands_path()?;
    let read_path = if path.exists() {
        path
    } else {
        let legacy = legacy_user_commands_path()?;
        if !legacy.exists() {
            return Ok(UserCommandsData::default());
        }
        legacy
    };
    let content = fs::read_to_string(&read_path)
        .await
        .map_err(|e| format!("读取用户命令文件失败: {}", e))?;
    serde_json::from_str(&content).map_err(|e| format!("解析用户命令失败: {}", e))
}

#[tauri::command]
pub async fn save_user_commands(data: UserCommandsData) -> Result<(), String> {
    ensure_config_dir().await?;
    let path = user_commands_path()?;
    let json =
        serde_json::to_string_pretty(&data).map_err(|e| format!("序列化用户命令失败: {}", e))?;
    fs::write(&path, json)
        .await
        .map_err(|e| format!("写入用户命令失败: {}", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_data_is_empty() {
        let data = UserCommandsData::default();
        assert_eq!(data.version, CURRENT_VERSION);
        assert!(data.commands.is_empty());
    }

    #[test]
    fn roundtrip_json() {
        let data = UserCommandsData {
            version: 1,
            commands: vec![UserCommand {
                id: "c1".into(),
                name: "列出".into(),
                command: "ls -la".into(),
                sort_order: 0,
            }],
        };
        let json = serde_json::to_string(&data).unwrap();
        let back: UserCommandsData = serde_json::from_str(&json).unwrap();
        assert_eq!(back.commands[0].command, "ls -la");
    }
}
