//! 单次文件操作（copy/move）的可变冲突策略：`全部覆盖/跳过/自动重命名` 后持续生效。

use std::collections::HashMap;
use tokio::sync::RwLock;

/// 将前端 `resolve_conflict` 的 choice 拆成「当前冲突」与「是否升级为持续策略」。
pub fn split_conflict_choice(choice: &str) -> (&'static str, Option<&'static str>) {
    match choice {
        "overwrite_all" => ("overwrite", Some("overwrite")),
        "skip_all" => ("skip", Some("skip")),
        "autorename_all" => ("autorename", Some("autorename")),
        "overwrite" => ("overwrite", None),
        "skip" => ("skip", None),
        "autorename" => ("autorename", None),
        _ => ("skip", None),
    }
}

pub struct OpStrategyRegistry {
    strategies: RwLock<HashMap<String, String>>,
}

impl Default for OpStrategyRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl OpStrategyRegistry {
    pub fn new() -> Self {
        Self {
            strategies: RwLock::new(HashMap::new()),
        }
    }

    pub async fn register(&self, op_id: &str, strategy: impl Into<String>) {
        self.strategies
            .write()
            .await
            .insert(op_id.to_string(), strategy.into());
    }

    pub async fn get(&self, op_id: &str) -> Option<String> {
        self.strategies.read().await.get(op_id).cloned()
    }

    pub async fn set(&self, op_id: &str, strategy: impl Into<String>) {
        if let Some(entry) = self.strategies.write().await.get_mut(op_id) {
            *entry = strategy.into();
        }
    }

    pub async fn remove(&self, op_id: &str) {
        self.strategies.write().await.remove(op_id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_all_choices_upgrade_strategy() {
        assert_eq!(
            split_conflict_choice("overwrite_all"),
            ("overwrite", Some("overwrite"))
        );
        assert_eq!(
            split_conflict_choice("autorename_all"),
            ("autorename", Some("autorename"))
        );
    }
}
