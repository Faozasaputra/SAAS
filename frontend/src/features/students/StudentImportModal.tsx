import { Download, Upload } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/services/errorHandler';
import { studentService } from '@/services/studentService';
import { useToastStore } from '@/stores/toastStore';
import type { StudentImportCheckResult } from '@/types/domain';

export interface StudentImportModalProps {
  open: boolean;
  onClose: () => void;
  onCommitted: () => void;
}

export function StudentImportModal({ open, onClose, onCommitted }: StudentImportModalProps) {
  const fileId = useId();
  const pushToast = useToastStore((s) => s.pushToast);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [report, setReport] = useState<StudentImportCheckResult | null>(null);

  const reset = () => {
    setSelectedFile(null);
    setIsChecking(false);
    setIsCommitting(false);
    setErrorMessage(null);
    setReport(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await studentService.downloadImportTemplate();
      pushToast({ title: 'Template Excel diunduh.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh template',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleCheckFile = async () => {
    if (!selectedFile) {
      pushToast({ title: 'Pilih berkas Excel terlebih dahulu.', variant: 'warning' });
      return;
    }
    setIsChecking(true);
    setErrorMessage(null);
    setReport(null);
    try {
      const checked = await studentService.validateImport(selectedFile);
      setReport(checked);
    } catch (error) {
      const msg =
        error instanceof ApiError
          ? (error.firstFieldMessage ?? error.message)
          : error instanceof Error
            ? error.message
            : 'Gagal memeriksa berkas Excel.';
      setErrorMessage(msg);
    } finally {
      setIsChecking(false);
    }
  };

  const handleCommit = async () => {
    if (!report) return;
    setIsCommitting(true);
    setErrorMessage(null);
    try {
      const res = await studentService.commitImport(report.id);
      pushToast({ title: `${res.saved} mahasiswa disimpan.`, variant: 'success' });
      onCommitted();
      handleClose();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menyimpan data import.');
    } finally {
      setIsCommitting(false);
    }
  };

  const badRows = report ? report.total_rows - report.valid_rows : 0;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Import mahasiswa"
      description="Unduh template, isi datanya, lalu unggah. Data belum tersimpan sampai Anda menyetujui hasil pemeriksaan."
      size="md"
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            isLoading={isDownloadingTemplate}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => void handleDownloadTemplate()}
          >
            Unduh template
          </Button>
          <Button
            variant="brand"
            size="sm"
            isLoading={isChecking}
            leftIcon={<Upload className="h-4 w-4" />}
            onClick={() => void handleCheckFile()}
          >
            Periksa berkas
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={fileId} className="block text-xs font-semibold text-ink">
            Berkas Excel (.xlsx, maksimal 5 MB)
          </label>
          <input
            id={fileId}
            type="file"
            accept=".xlsx"
            onChange={(event) => {
              setSelectedFile(event.target.files?.[0] ?? null);
              setReport(null);
              setErrorMessage(null);
            }}
            className="block w-full rounded-lg border border-line-strong bg-elevated px-3 py-2 text-xs text-ink file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-ink"
          />
        </div>

        {errorMessage && (
          <Notice variant="danger" role="alert">
            {errorMessage}
          </Notice>
        )}

        {report && (
          <div className="space-y-3">
            <Notice variant={badRows > 0 ? 'warning' : 'success'}>
              {report.valid_rows} dari {report.total_rows} baris siap disimpan.
              {badRows > 0 ? ` ${badRows} baris bermasalah akan dilewati.` : ''}
            </Notice>

            {report.errors.length > 0 && (
              <ul className="max-h-52 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-sunken/60 px-3.5 py-2 text-xs">
                {report.errors.slice(0, 20).map((err, idx) => (
                  <li
                    key={`${err.row}-${idx}`}
                    className="flex items-start gap-2.5 py-2 first:pt-0.5 last:pb-0.5"
                  >
                    <strong className="shrink-0 font-semibold text-ink">Baris {err.row}</strong>
                    <span className="text-ink-muted">
                      {Object.values(err.fields).join(' ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {report.valid_rows > 0 && (
              <div className="flex justify-end pt-1">
                <Button
                  variant="brand"
                  isLoading={isCommitting}
                  onClick={() => void handleCommit()}
                >
                  Simpan {report.valid_rows} mahasiswa
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
