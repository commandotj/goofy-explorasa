//! Remote connections (FTP/SFTP) engine.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RemoteProtocol {
    Ftp,
    Sftp,
}
