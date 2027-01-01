//! Search and filtering domain engine.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResultEntry {
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub size: u64,
}
