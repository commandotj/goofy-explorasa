//! Directory comparison and file diff engine.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompareDiffLine {
    pub line_number: usize,
    pub text: String,
}
