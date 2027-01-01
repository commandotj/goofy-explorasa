//! 文件操作审计日志（RFC-016 P1）：追加 JSONL 到应用数据目录。

use serde::{Deserialize, Serialize};
use std::path::Path;
use tokio::io::AsyncWriteExt;

use crate::ResolvedTransfer;

/// 默认审计日志文件名（位于 `app_data_dir/audit/`）
pub const AUDIT_LOG_FILE_NAME: &str = "file-ops-audit.jsonl";

/// 单条审计记录（一行 JSON）
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogEntry {
    pub timestamp_secs: u64,
    pub op_type: String,
    pub op_id: String,
    pub success: bool,
    pub files_processed: u32,
    pub transfers: Vec<ResolvedTransfer>,
    pub error: Option<String>,
}

/// 追加一条审计记录到 JSONL 文件
pub async fn append_audit_entry(log_path: &Path, entry: &AuditLogEntry) -> Result<(), String> {
    if let Some(parent) = log_path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("创建审计日志目录失败: {e}"))?;
    }

    let line =
        serde_json::to_string(entry).map_err(|e| format!("序列化审计条目失败: {e}"))?;

    let mut file = tokio::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(log_path)
        .await
        .map_err(|e| format!("打开审计日志失败: {e}"))?;

    file.write_all(format!("{line}\n").as_bytes())
        .await
        .map_err(|e| format!("写入审计日志失败: {e}"))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ResolvedTransfer;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn append_audit_entry_writes_jsonl_line() {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(async {
                let dir = tempfile::tempdir().unwrap();
                let log_path = dir.path().join("audit.jsonl");
                let entry = AuditLogEntry {
                    timestamp_secs: SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .unwrap()
                        .as_secs(),
                    op_type: "copy".into(),
                    op_id: "op-1".into(),
                    success: true,
                    files_processed: 1,
                    transfers: vec![ResolvedTransfer {
                        from: "/a.txt".into(),
                        to: "/b/a (1).txt".into(),
                    }],
                    error: None,
                };

                append_audit_entry(&log_path, &entry).await.unwrap();
                let content = tokio::fs::read_to_string(&log_path).await.unwrap();
                assert!(content.contains("\"opType\":\"copy\""));
                assert!(content.contains("a (1).txt"));
            });
    }
}
