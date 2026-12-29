import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { DropZone } from '@/components/forms/DropZone';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/services/errorHandler';
import {
  gradeService,
  type ClassImportKind,
  type CommittedClassImportResult,
} from '@/services/gradeService';
import { useToastStore } from '@/stores/toastStore';
import type { ExportFormat, ImportedFile, ImportRowError } from '@/types/domain';

const KIND_COPY: Record<ClassImportKind, { noun: string; hint: string }> = {
  nilai: {
    noun: 'nilai',
    hint: 'Kolom NIM dan nama komponen, misalnya Tugas, UTS, UAS. Sel kosong berarti belum dinilai.',
  },
  presensi: {
    noun: 'presensi',
    hint: 'Kolom NIM, Pertemuan, dan Status. Isi status dengan hadir, izin, sakit, atau alpa.',
  },
};

export function ImportErrorsList({ errors }: { errors: readonly ImportRowError[] }) {
  if (errors.length === 0) return null;
  return (
    <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-sunken/60 px-3.5 py-2 text-xs">
      {errors.slice(0, 30).map((err, idx) => (
        <li key={`${err.row}-${idx}`} className="flex items-start gap-2.5 py-2 first:pt-0.5 last:pb-0.5">
          <strong className="shrink-0 font-semibold text-ink">
            {err.row ? `Baris ${err.row}` : 'Berkas'}
          </strong>
          <span className="text-ink-muted">
            {err.nim ? `${err.nim}. ` : ''}
            {Object.values(err.fields).join(' ')}
          </span>
        </li>
      ))}
    </ul>
  );
}

export interface ClassFileImportModalProps {
  open: boolean;
  onClose: () => void;
  kind: ClassImportKind;
  classInfo: { id: number; label: string } | null;
  onCommitted: () => void;
}

export function ClassFileImportModal({
  open,
  onClose,
  kind,
  classInfo,
  onCommitted,
}: ClassFileImportModalProps) {
  const pushToast = useToastStore((s) => s.pushToast);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<'template' | ExportFormat | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validatedReport, setValidatedReport] = useState<ImportedFile | null>(null);
  const [committedReport, setCommittedReport] = useState<CommittedClassImportResult | null>(null);

  const resetState = () => {
    setSelectedName(null);
    setIsChecking(false);
    setIsCommitting(false);
    setDownloadingFormat(null);
    setErrorMessage(null);
    setValidatedReport(null);
    setCommittedReport(null);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  if (!classInfo) return null;
  const copy = KIND_COPY[kind];

  const handleTemplateDownload = async () => {
    setDownloadingFormat('template');
    try {
      await gradeService.downloadImportTemplate(kind, classInfo.id);
      pushToast({ title: 'Berkas isian diunduh.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh berkas isian',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleFileSelect = async (file: File) => {
    setSelectedName(file.name);
    setErrorMessage(null);
    setValidatedReport(null);
    setCommittedReport(null);
    setIsChecking(true);
    try {
      const report = await gradeService.validateClassImport(kind, classInfo.id, file);
      setValidatedReport(report);
    } catch (error) {
      const msg =
        error instanceof ApiError
          ? (error.firstFieldMessage ?? error.message)
          : error instanceof Error
            ? error.message
            : 'Gagal memeriksa berkas.';
      setErrorMessage(msg);
    } finally {
      setIsChecking(false);
    }
  };

  const handleCommit = async () => {
    if (!validatedReport) return;
    setIsCommitting(true);
    setErrorMessage(null);
    try {
      const saved = await gradeService.commitClassImport(validatedReport.id);
      setCommittedReport(saved);
      onCommitted();
      pushToast({
        title:
          kind === 'nilai'
            ? `${saved.changed} nilai tersimpan.`
            : `${saved.changed} presensi tersimpan.`,
        variant: 'success',
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menyimpan data berkas.');
    } finally {
      setIsCommitting(false);
    }
  };

  const handleReportDownload = async (importId: number, format: ExportFormat) => {
    setDownloadingFormat(format);
    try {
      await gradeService.downloadImportReport(importId, format);
      pushToast({ title: 'Laporan diunduh.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh laporan',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={`Isi ${copy.noun} dari berkas`}
      description={`Unduh berkas isian yang sudah berisi peserta ${classInfo.label}, lengkapi, lalu unggah kembali.`}
      size="md"
      footer={
        <Button variant="secondary" onClick={handleClose}>
          Tutup
        </Button>
      }
    >
      <div className="space-y-4">
        <div>
          <Button
            variant="secondary"
            size="sm"
            isLoading={downloadingFormat === 'template'}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => void handleTemplateDownload()}
          >
            Unduh berkas isian
          </Button>
        </div>

        <DropZone
          accept=".xlsx,.csv"
          hint={`Excel atau CSV, maksimal 5 MB. ${copy.hint}`}
          selectedFileName={selectedName}
          disabled={isChecking || isCommitting}
          onFileSelect={(file) => void handleFileSelect(file)}
        />

        {isChecking && selectedName && (
          <Notice variant="info" role="status">
            Memeriksa {selectedName}…
          </Notice>
        )}

        {errorMessage && (
          <Notice variant="danger" role="alert">
            {errorMessage}
          </Notice>
        )}

        {validatedReport && !committedReport && (
          <div className="space-y-3">
            <Notice variant={validatedReport.errors.length > 0 ? 'warning' : 'success'}>
              {validatedReport.valid_rows} dari {validatedReport.total_rows} baris siap disimpan.
              {validatedReport.errors.length > 0
                ? ` ${validatedReport.errors.length} catatan di bawah ini.`
                : ''}
            </Notice>

            <ImportErrorsList errors={validatedReport.errors} />

            {validatedReport.valid_rows > 0 && (
              <div className="flex justify-end">
                <Button
                  variant="brand"
                  isLoading={isCommitting}
                  onClick={() => void handleCommit()}
                >
                  Simpan {validatedReport.valid_rows} baris
                </Button>
              </div>
            )}
          </div>
        )}

        {committedReport && (
          <div className="space-y-3">
            <Notice variant="success" role="status">
              {kind === 'nilai'
                ? `${committedReport.changed} nilai tersimpan dan nilai akhir sudah dihitung. Laporan siap diunduh.`
                : `${committedReport.changed} presensi tersimpan dan batas kehadiran sudah diperiksa. Laporan siap diunduh.`}
            </Notice>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                isLoading={downloadingFormat === 'pdf'}
                leftIcon={<FileText className="h-4 w-4" />}
                onClick={() => void handleReportDownload(committedReport.id, 'pdf')}
              >
                Unduh laporan PDF
              </Button>
              <Button
                variant="secondary"
                size="sm"
                isLoading={downloadingFormat === 'xlsx'}
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                onClick={() => void handleReportDownload(committedReport.id, 'xlsx')}
              >
                Unduh laporan Excel
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
