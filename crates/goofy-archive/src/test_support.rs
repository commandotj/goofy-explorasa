//! 测试 fixture 辅助。

use tempfile::TempDir;

/// 标准 fixture 树：hello.txt、data.csv、subdir/nested.txt
pub fn setup_fixture_tree(tmp: &TempDir) {
    std::fs::write(tmp.path().join("hello.txt"), "Hello World").unwrap();
    std::fs::write(tmp.path().join("data.csv"), "a,b,c\n1,2,3").unwrap();
    std::fs::create_dir(tmp.path().join("subdir")).unwrap();
    std::fs::write(tmp.path().join("subdir/nested.txt"), "nested content").unwrap();
}

pub fn hello_source(tmp: &TempDir) -> std::path::PathBuf {
    tmp.path().join("hello.txt")
}
