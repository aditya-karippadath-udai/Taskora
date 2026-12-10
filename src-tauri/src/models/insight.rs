use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InsightSeverity {
    Positive,
    Info,
    Warning,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductivityInsight {
    pub key: String,
    pub category: String,
    pub title: String,
    pub summary: String,
    pub supporting_metric: String,
    pub severity: InsightSeverity,
    pub metric_fingerprint: String,
    pub generated_at: String,
}
