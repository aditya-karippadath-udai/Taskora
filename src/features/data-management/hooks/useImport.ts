import {useState} from 'react';
import {importService} from '@/features/data-management/services/importService';
import {useDataManagementStore} from '@/features/data-management/stores/dataManagementStore';
import type {
  ExecuteImportInput,
  ImportPreviewResponse,
  ImportResult,
  ParseImportFileInput,
} from '@/features/data-management/types/import';

export function useImport() {
  const importHistory = useDataManagementStore((s) => s.importHistory);
  const loadImportHistory = useDataManagementStore((s) => s.loadImportHistory);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);

  const parseAndPreview = async (input: ParseImportFileInput) => {
    setIsParsing(true);
    try {
      const res = await importService.previewImport(input);
      setPreview(res);
      return res;
    } finally {
      setIsParsing(false);
    }
  };

  const executeImport = async (input: ExecuteImportInput) => {
    setIsExecuting(true);
    try {
      const res = await importService.executeImport(input);
      setResult(res);
      await loadImportHistory();
      return res;
    } finally {
      setIsExecuting(false);
    }
  };

  return {
    importHistory,
    preview,
    setPreview,
    result,
    setResult,
    isParsing,
    isExecuting,
    parseAndPreview,
    executeImport,
  };
}
