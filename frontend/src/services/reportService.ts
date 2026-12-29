import { api, downloadApiFile } from '@/services/apiClient';
import type { DailyReportFile, ExportFormat, ReportKind } from '@/types/domain';

export const reportService = {
  downloadReport(
    kind: ReportKind,
    format: ExportFormat,
    classId?: number | '',
  ): Promise<string> {
    return downloadApiFile(
      `/reports/${kind}`,
      {
        format,
        class_id: classId || undefined,
      },
      `laporan-${kind}.${format}`,
    );
  },

  listDailyReports(): Promise<DailyReportFile[]> {
    return api.get<DailyReportFile[]>('/reports/daily');
  },

  downloadDailyReport(filename: string): Promise<string> {
    return downloadApiFile(`/reports/daily/${encodeURIComponent(filename)}`, undefined, filename);
  },
};
