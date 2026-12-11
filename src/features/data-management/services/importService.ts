import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {refreshAllWorkspaceStores} from '@/features/data-management/services/backupService';
import {
  detectWebImportFormat,
  executeWebImport,
  listWebImportHistory,
  previewWebImport,
} from '@/features/data-management/services/webImportService';
import type {
  ExecuteImportInput,
  ImportFormat,
  ImportHistoryItem,
  ImportPreviewResponse,
  ImportResult,
  ParseImportFileInput,
} from '@/features/data-management/types/import';

export const importService = {
  async detectImportFormat(
    fileName: string,
    filePath?: string | null,
    content?: string | null,
  ): Promise<ImportFormat> {
    if (!isTauriRuntime()) {
      return detectWebImportFormat(fileName, content ?? '');
    }
    return invoke<ImportFormat>('detect_import_format', {
      fileName,
      filePath: filePath ?? null,
      content: content ?? null,
    });
  },

  async previewImport(input: ParseImportFileInput): Promise<ImportPreviewResponse> {
    if (!isTauriRuntime()) {
      return previewWebImport(input);
    }
    return invoke<ImportPreviewResponse>('preview_import', {input});
  },

  async executeImport(input: ExecuteImportInput): Promise<ImportResult> {
    const result = !isTauriRuntime()
      ? executeWebImport(input)
      : await invoke<ImportResult>('execute_import', {input});
    await refreshAllWorkspaceStores();
    return result;
  },

  async listImportHistory(): Promise<ImportHistoryItem[]> {
    if (!isTauriRuntime()) {
      return listWebImportHistory();
    }
    return invoke<ImportHistoryItem[]>('list_import_history');
  },

  async pickImportFile(): Promise<string | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    return invoke<string | null>('pick_import_file');
  },
};
