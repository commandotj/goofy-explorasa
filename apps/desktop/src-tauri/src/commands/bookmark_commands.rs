use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tokio::fs;

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

/// 书签配置文件名
const BOOKMARKS_FILENAME: &str = "bookmarks.json";

/// 书签数据格式版本号，用于未来数据迁移
const CURRENT_VERSION: u32 = 1;

// ---------------------------------------------------------------------------
// 数据结构
// ---------------------------------------------------------------------------

/// 单个书签条目
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bookmark {
    /// 唯一标识（UUID v4）
    pub id: String,
    /// 显示名称
    pub name: String,
    /// 绝对路径
    pub path: String,
    /// 自定义图标标识（可选）
    pub icon: Option<String>,
    /// 排序权重
    pub sort_order: u32,
}

/// 书签分类，内部包含该分类下所有书签
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkCategory {
    /// 唯一标识（UUID v4）
    pub id: String,
    /// 分类名称
    pub name: String,
    /// 分类下的书签列表
    pub bookmarks: Vec<Bookmark>,
    /// 分类排序权重
    pub sort_order: u32,
}

/// 持久化存储的完整书签数据
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarksData {
    /// 数据格式版本号
    pub version: u32,
    /// 书签分类列表（含嵌套书签）
    pub categories: Vec<BookmarkCategory>,
    /// 是否显示书签工具栏
    pub show_bar: bool,
}

impl Default for BookmarksData {
    fn default() -> Self {
        Self {
            version: CURRENT_VERSION,
            categories: vec![BookmarkCategory {
                id: uuid::Uuid::new_v4().to_string(),
                name: "默认".to_string(),
                bookmarks: Vec::new(),
                sort_order: 0,
            }],
            show_bar: false,
        }
    }
}

// ---------------------------------------------------------------------------
// 辅助函数
// ---------------------------------------------------------------------------

/// 获取书签配置文件完整路径：`<config_dir>/goofy/bookmarks.json`
fn bookmarks_path() -> Result<PathBuf, String> {
    let config = dirs::config_dir().ok_or("无法获取系统配置目录")?;
    Ok(config.join("goofy").join(BOOKMARKS_FILENAME))
}

fn legacy_bookmarks_path() -> Result<PathBuf, String> {
    let config = dirs::config_dir().ok_or("无法获取系统配置目录")?;
    Ok(config.join("explorasa").join(BOOKMARKS_FILENAME))
}

/// 确保配置目录存在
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

// ---------------------------------------------------------------------------
// Tauri Commands
// ---------------------------------------------------------------------------

/// 从 JSON 配置文件加载全部书签数据
///
/// 如果文件不存在，返回带有默认分类的初始数据。
#[tauri::command]
pub async fn load_bookmarks() -> Result<BookmarksData, String> {
    let path = bookmarks_path()?;
    let read_path = if path.exists() {
        path
    } else {
        let legacy = legacy_bookmarks_path()?;
        if !legacy.exists() {
            return Ok(BookmarksData::default());
        }
        legacy
    };
    let content = fs::read_to_string(&read_path)
        .await
        .map_err(|e| format!("读取书签文件失败: {}", e))?;
    let data: BookmarksData =
        serde_json::from_str(&content).map_err(|e| format!("解析书签数据失败: {}", e))?;
    Ok(data)
}

/// 将完整书签数据保存为 JSON 配置文件
#[tauri::command]
pub async fn save_bookmarks(data: BookmarksData) -> Result<(), String> {
    ensure_config_dir().await?;
    let path = bookmarks_path()?;
    let json =
        serde_json::to_string_pretty(&data).map_err(|e| format!("序列化书签数据失败: {}", e))?;
    fs::write(&path, json)
        .await
        .map_err(|e| format!("写入书签文件失败: {}", e))?;
    Ok(())
}

/// 验证书签路径是否存在（用于加载时标记失效书签）
#[tauri::command]
pub async fn validate_bookmark_path(path: String) -> Result<bool, String> {
    Ok(std::path::Path::new(&path).exists())
}

/// 将书签数据导出到用户指定的文件路径
#[tauri::command]
pub async fn export_bookmarks(data: BookmarksData, dest: String) -> Result<(), String> {
    let json = serde_json::to_string_pretty(&data).map_err(|e| format!("序列化书签失败: {}", e))?;
    fs::write(&dest, json)
        .await
        .map_err(|e| format!("导出书签失败: {}", e))?;
    Ok(())
}

/// 从用户指定的文件路径导入书签数据
#[tauri::command]
pub async fn import_bookmarks(src: String) -> Result<BookmarksData, String> {
    let content = fs::read_to_string(&src)
        .await
        .map_err(|e| format!("读取导入文件失败: {}", e))?;
    let data: BookmarksData =
        serde_json::from_str(&content).map_err(|e| format!("解析导入数据失败: {}", e))?;
    Ok(data)
}

// ---------------------------------------------------------------------------
// 测试
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    /// 构建测试用书签数据
    fn sample_data() -> BookmarksData {
        BookmarksData {
            version: 1,
            categories: vec![BookmarkCategory {
                id: "cat-1".to_string(),
                name: "工作".to_string(),
                bookmarks: vec![Bookmark {
                    id: "bm-1".to_string(),
                    name: "项目".to_string(),
                    path: "/tmp/projects".to_string(),
                    icon: None,
                    sort_order: 0,
                }],
                sort_order: 0,
            }],
            show_bar: false,
        }
    }

    #[test]
    fn test_default_bookmarks_data() {
        let data = BookmarksData::default();
        assert_eq!(data.version, CURRENT_VERSION);
        assert_eq!(data.categories.len(), 1);
        assert_eq!(data.categories[0].name, "默认");
        assert!(data.categories[0].bookmarks.is_empty());
        assert!(!data.show_bar);
    }

    #[test]
    fn test_serialize_deserialize_roundtrip() {
        let data = sample_data();
        let json = serde_json::to_string_pretty(&data).unwrap();
        let restored: BookmarksData = serde_json::from_str(&json).unwrap();
        assert_eq!(restored.version, data.version);
        assert_eq!(restored.categories.len(), 1);
        assert_eq!(restored.categories[0].bookmarks[0].name, "项目");
        assert_eq!(restored.categories[0].bookmarks[0].path, "/tmp/projects");
    }

    #[test]
    fn test_camel_case_serialization() {
        let bm = Bookmark {
            id: "test-id".to_string(),
            name: "测试".to_string(),
            path: "/tmp".to_string(),
            icon: Some("folder".to_string()),
            sort_order: 1,
        };
        let json = serde_json::to_string(&bm).unwrap();
        assert!(json.contains("sortOrder"));
        assert!(!json.contains("sort_order"));
    }

    #[tokio::test]
    async fn test_export_import_roundtrip() {
        let tmp = TempDir::new().unwrap();
        let file = tmp.path().join("export.json");
        let data = sample_data();

        // 导出
        let json = serde_json::to_string_pretty(&data).unwrap();
        tokio::fs::write(&file, &json).await.unwrap();

        // 导入
        let content = tokio::fs::read_to_string(&file).await.unwrap();
        let imported: BookmarksData = serde_json::from_str(&content).unwrap();
        assert_eq!(imported.categories[0].name, "工作");
        assert_eq!(imported.categories[0].bookmarks[0].path, "/tmp/projects");
    }

    #[test]
    fn test_validate_existing_path() {
        assert!(std::path::Path::new("/tmp").exists());
    }

    #[test]
    fn test_validate_nonexistent_path() {
        assert!(!std::path::Path::new("/nonexistent_path_xyz_42").exists());
    }

    #[test]
    fn test_bookmarks_path_returns_ok() {
        let result = bookmarks_path();
        assert!(result.is_ok());
        let p = result.unwrap();
        assert!(p.to_string_lossy().contains("goofy"));
        assert!(p.to_string_lossy().contains(BOOKMARKS_FILENAME));
    }
}
