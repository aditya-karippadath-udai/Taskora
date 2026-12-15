pub mod analytics;
pub mod backup;
pub mod backup_manifest;
pub mod desktop;
pub mod export;
pub mod filter;
pub mod goal;
pub mod goal_history;
pub mod import;
pub mod insight;
pub mod label;
pub mod notification;
pub mod parsed_task;
pub mod project;
pub mod recurrence;
pub mod reminder;
pub mod search;
pub mod system;
pub mod task;
pub mod workspace;

pub use crate::models::system::{AppRuntimeInfo, HealthCheckResponse};
pub use backup::{
    BackupCompatibility, BackupDiagnosticsInfo, BackupFrequency, BackupInspection,
    BackupProgressEvent, BackupRecord, BackupRetentionPolicy, BackupSettings, BackupStatus,
    BackupSummaryCounts, CleanupBackupsResult, CreateBackupInput, RestoreBackupInput,
    RestoreResult, UpdateBackupSettingsInput,
};
pub use backup_manifest::{BackupFormatManifest, BackupType};
pub use desktop::{
    AppDiagnosticsReport, DiagnosticCheckItem, DiagnosticLogEntry, SaveWindowGeometryInput,
    SavedWindowGeometry, UpdateWindowPreferencesInput, WindowPreferences,
};
pub use export::{
    ExportCalendarRequest, ExportFormat, ExportPreviewResult, ExportProjectsRequest, ExportResult,
    ExportScope, ExportTasksRequest,
};
pub use import::{
    CsvColumnMapping, DuplicateAction, DuplicateOverride, DuplicateStrategy, ExecuteImportInput,
    ImportFieldTarget, ImportFormat, ImportHistoryItem, ImportPreviewResponse, ImportPreviewRow,
    ImportResult, ParseImportFileInput,
};
pub use analytics::{
    ActivityHistoryEntry, ActivityHistoryPage, ActivityHistoryQuery, AnalyticsDateRangeQuery,
    CompletionHeatmapResponse, CompletionTrendPoint, CompletionTrendsResponse,
    EstimatedWorkloadBucket, EstimatedWorkloadResponse, HeatmapDayCell, PeriodComparisonDelta,
    PriorityBucketMetric, PriorityDistributionResponse, ProductivityOverview,
    ProductivitySettings, ProjectAnalyticsDetail, ProjectAnalyticsItem, SchedulingInsightsResponse,
    SectionProgressMetric, TaskCreationCompletionStats, UpdateProductivitySettingsInput,
    WeekdayCompletionMetric,
};
pub use filter::{
    CreateCustomFilterInput, CustomFilter, ExecuteCustomFilterInput, FilterConditionNode,
    FilterDefinition, FilterExecutionPage, FilterField, FilterLogic, FilterPreviewResult,
    FilterScopeOverride, FilterValidationResult, PreviewFilterInput, ReorderCustomFiltersInput,
    UpdateCustomFilterInput,
};
pub use goal::{
    CreateGoalInput, GoalMetricType, GoalStatus, GoalType, GoalWithProgress, ProductivityGoal,
    UpdateGoalInput,
};
pub use goal_history::{
    GoalProgressHistoryEntry, StreakDayStatus, StreakHistoryResponse, StreakPeriodSummary,
};
pub use insight::{InsightSeverity, ProductivityInsight};
pub use search::{
    DateCondition, DurationCondition, DurationOperator, ParsedSearchQuery, SearchAllResponse,
    SearchCondition, SearchHistoryEntry, SearchLabelHit, SearchProjectHit, SearchRequest,
    SearchSectionHit, SearchSettings, SearchSuggestionItem, SearchTaskHit, SearchTasksPage,
    UpdateSearchSettingsInput,
};
pub use label::{CreateLabelInput, Label, UpdateLabelInput};
pub use notification::{
    AutostartStatus, DesktopCapabilities, DispatchResult, MissedReminderPolicy,
    NotificationActionInput, NotificationActionType, NotificationCloseBehavior,
    NotificationHistoryItem, NotificationHistoryPage, NotificationHistoryQuery,
    NotificationPermissionStatus, NotificationSettings, TriggeredReminderEvent,
    UpdateNotificationSettingsInput,
};
pub use parsed_task::{
    ApplyNaturalLanguageUpdateInput, DateOrder, LabelCandidate, NaturalLanguageUpdateChange,
    NaturalLanguageUpdatePreview, ParseContextInput, ParsedConfidence, ParsedReminder, ParsedTask,
    ProjectCandidate, SectionCandidate,
};
pub use project::{
    CreateProjectFromTemplateInput, CreateProjectInput, CreateSectionInput, DeleteProjectMode,
    Project, ProjectStatistics, ProjectTemplate, ProjectViewType, ReorderProjectsInput,
    ReorderSectionsInput, SaveProjectAsTemplateInput, Section, UpdateProjectInput,
    UpdateSectionInput,
};
pub use recurrence::{
    CreateRecurrenceRuleInput, CreateRecurrenceRuleResponse, DeleteOccurrenceInput,
    EditOccurrenceInput, EndCondition, GenerationResult, MonthlyPolicy, ParsedRecurrence,
    RecurrenceEditScope, RecurrenceFrequency, RecurrencePreviewRequest, RecurrencePreviewResponse,
    RecurrenceRule, RecurrenceStatus, RescheduleOccurrenceInput, SeriesOccurrenceItem,
    SeriesOccurrencesResponse, TaskRecurrenceLink, UpdateRecurrenceRuleInput,
};
pub use reminder::{
    CreateReminderInput, Reminder, ReminderStatus, ReminderTemplate, ReminderType,
    SnoozeReminderInput, UpcomingReminderItem, UpcomingRemindersQuery, UpdateReminderInput,
};
pub use task::{
    CreateSubtaskInput, CreateTaskInput, ReorderTasksInput, SearchTasksResponse, Task,
    TaskActivity, TaskStatus, TodayTasksResponse, UpdateSubtaskInput, UpdateTaskInput,
};
pub use workspace::{
    BulkUpdateTasksInput, CreateSavedFilterInput, DailyCompletionStat, DashboardSummary,
    FavoriteItemsResponse, RecentSearchItem, SavedFilter, TaskViewPageResult, TaskViewQuery,
    UpdateSavedFilterInput, ViewPreferences,
};
