import {useState} from 'react';
import {exportService} from '@/features/data-management/services/exportService';
import type {
  ExportCalendarRequest,
  ExportPreviewResult,
  ExportProjectsRequest,
  ExportResult,
  ExportTasksRequest,
} from '@/features/data-management/types/export';

export function useExport() {
  const [preview, setPreview] = useState<ExportPreviewResult | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const loadPreview = async (request: ExportTasksRequest) => {
    setIsLoadingPreview(true);
    try {
      const res = await exportService.getExportPreview(request);
      setPreview(res);
      return res;
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const runTasksExport = async (request: ExportTasksRequest): Promise<ExportResult> => {
    setIsExporting(true);
    try {
      return await exportService.exportTasks(request);
    } finally {
      setIsExporting(false);
    }
  };

  const runProjectsExport = async (request: ExportProjectsRequest): Promise<ExportResult> => {
    setIsExporting(true);
    try {
      return await exportService.exportProjects(request);
    } finally {
      setIsExporting(false);
    }
  };

  const runCalendarExport = async (request: ExportCalendarRequest): Promise<ExportResult> => {
    setIsExporting(true);
    try {
      return await exportService.exportCalendar(request);
    } finally {
      setIsExporting(false);
    }
  };

  return {
    preview,
    isLoadingPreview,
    isExporting,
    loadPreview,
    runTasksExport,
    runProjectsExport,
    runCalendarExport,
  };
}
