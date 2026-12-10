use std::collections::HashSet;

use rusqlite::params;
use uuid::Uuid;

use crate::database::DatabaseState;
use crate::models::ProductivityInsight;
use crate::services::analytics::completion_metrics::{
    load_productivity_settings, utc_now_iso, AnalyticsServiceError,
};
use crate::services::insights::insight_rules;

pub fn get_productivity_insights(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<Vec<ProductivityInsight>, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        let candidates = insight_rules::generate_candidate_insights(conn, &settings, today_override)?;

        let mut stmt = conn.prepare("SELECT insight_key FROM insight_dismissals")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let dismissed_keys: HashSet<String> = rows.collect::<Result<HashSet<_>, _>>()?;

        Ok(candidates
            .into_iter()
            .filter(|insight| !dismissed_keys.contains(&insight.key))
            .collect())
    })
}

pub fn dismiss_productivity_insight(
    db: &DatabaseState,
    insight_key: &str,
    metric_fingerprint: Option<&str>,
) -> Result<(), AnalyticsServiceError> {
    let key = insight_key.trim();
    if key.is_empty() {
        return Err(AnalyticsServiceError::Validation(
            "Insight key cannot be empty.".to_string(),
        ));
    }
    let fingerprint = metric_fingerprint.unwrap_or("dismissed").trim().to_string();
    let now = utc_now_iso();
    let id = Uuid::new_v4().to_string();

    db.with_connection(|conn| {
        conn.execute(
            "INSERT INTO insight_dismissals (id, insight_key, metric_fingerprint, dismissed_at)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(insight_key) DO UPDATE SET
                metric_fingerprint = excluded.metric_fingerprint,
                dismissed_at = excluded.dismissed_at",
            params![id, key, fingerprint, now],
        )?;
        Ok(())
    })
}

pub fn reset_dismissed_insights(db: &DatabaseState) -> Result<(), AnalyticsServiceError> {
    db.with_connection(|conn| {
        conn.execute("DELETE FROM insight_dismissals", [])?;
        Ok(())
    })
}
