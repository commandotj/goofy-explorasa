//! Core file operation structures and utility types.

mod audit_log;
mod op_strategy;
mod symlink_guard;

pub use audit_log::{append_audit_entry, AuditLogEntry, AUDIT_LOG_FILE_NAME};
pub use op_strategy::{split_conflict_choice, OpStrategyRegistry};
pub use symlink_guard::SymlinkCycleGuard;

use serde::{Deserialize, Serialize};

/// 实际操作后的源→目标路径（含 autorename 落盘路径），供撤销与审计
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedTransfer {
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum FileOpType {
    Copy,
    Move,
    Delete,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingOp {
    pub id: String,
    pub op_type: FileOpType,
    pub sources: Vec<String>,
    pub dest_dir: String,
}
