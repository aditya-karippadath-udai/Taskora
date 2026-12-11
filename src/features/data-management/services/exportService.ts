import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {
  exportWebAllData,
  exportWebCalendar,
  exportWebProjects,
  exportWebTasks,
  getWebExportPreview,
} from '@/features/data-management/services/webExportService';
import type {
  ExportCalendarRequest,
  ExportFormat,
  ExportPreviewResult,
  ExportProjectsRequest,
  ExportResult,
  ExportTasksRequest,
} from '@/features/data-management/types/export';

export function downloadExportText(content: string, fileName: string, format: ExportFormat): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const mime =
    format === 'json'
      ? 'application/json;charset=utf-8'
      : format === 'csv'
        ? 'text/csv;charset=utf-8'
        : 'text/calendar;charset=utf-8';
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportService = {
  async exportTasks(request: ExportTasksRequest): Promise<ExportResult> {
    if (!isTauriRuntime()) {
      return exportWebTasks(request);
    }
    return invoke<ExportResult>('export_tasks', {request});
  },

  async exportProjects(request: ExportProjectsRequest): Promise<ExportResult> {
    if (!isTauriRuntime()) {
      return exportWebProjects(request);
    }
    return invoke<ExportResult>('export_projects', {request});
  },

  async exportAllData(outputPath?: string | null): Promise<ExportResult> {
    if (!isTauriRuntime()) {
      return exportWebAllData();
    }
    return invoke<ExportResult>('export_all_data', {outputPath: outputPath ?? null});
  },

  async exportCalendar(request: ExportCalendarRequest): Promise<ExportResult> {
    if (!isTauriRuntime()) {
      return exportWebCalendar(request);
    }
    return invoke<ExportResult>('export_calendar', {request});
  },

  async getExportPreview(request: ExportTasksRequest): Promise<ExportPreviewResult> {
    if (!isTauriRuntime()) {
      return getWebExportPreview(request);
    }
    return invoke<ExportPreviewResult>('get_export_preview', {request});
  },

  async pickSavePath(defaultFilename: string, extension: string): Promise<string | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    return invoke<string | null>('pick_export_save_path', {
      defaultFilename,
      extension,
    });
  },
};
