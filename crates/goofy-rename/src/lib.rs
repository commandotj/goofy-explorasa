//! Multi-rename pattern and regex engine.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenamePair {
    pub old_path: String,
    pub new_name: String,
}
