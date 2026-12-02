import { useId, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  FileUp,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { deleteTaskReport, extractApiError, uploadTaskReport } from '@/lib/api';
import {
  ACCEPTED_REPORT_ACCEPT,
  formatReportSize,
  validateReportFile,
} from '@/lib/reportFile';

export default function FileUpload({ task, onTaskUpdated, compact = false }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  if (!task) return null;

  const taskId = task.id || task._id;
  const report = task.reportFile || null;
  const isCompleted = task.status === 'Completed' || Boolean(task.completed);
  const isBusy = Boolean(busyAction);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    if (!file || !taskId || isBusy) return;

    setError('');
    setStatusMessage('');

    const validationError = validateReportFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setBusyAction('upload');
    try {
      const updatedTask = await uploadTaskReport(taskId, file);
      if (onTaskUpdated) {
        onTaskUpdated(updatedTask);
      }
      setStatusMessage('Report attached.');
    } catch (uploadError) {
      setError(extractApiError(uploadError, 'Could not upload the selected report.'));
    } finally {
      setBusyAction('');
    }
  };

  const handleRemove = async () => {
    if (!taskId || isBusy) return;

    setError('');
    setStatusMessage('');
    setBusyAction('remove');
    try {
      const updatedTask = await deleteTaskReport(taskId);
      if (onTaskUpdated) {
        onTaskUpdated(updatedTask);
      }
      setStatusMessage('Report removed.');
    } catch (removeError) {
      setError(extractApiError(removeError, 'Could not remove the attached report.'));
    } finally {
      setBusyAction('');
    }
  };

  const triggerPicker = () => {
    inputRef.current?.click();
  };

  return (
    <div
      className={
        compact
          ? 'mt-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2'
          : 'rounded-lg border border-zinc-200 bg-zinc-50 p-3'
      }
    >
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPTED_REPORT_ACCEPT}
        onChange={handleFileChange}
        disabled={isBusy}
        className="sr-only"
        aria-label={`Upload report for ${task.title}`}
      />

      {report ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-700">
            <FileText className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <a
              href={report.url}
              target="_blank"
              rel="noreferrer"
              className="truncate font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-700"
            >
              {report.originalName}
            </a>
            <span className="shrink-0 text-[11px] text-zinc-500">
              ({formatReportSize(report.size)})
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={report.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
            >
              View
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={triggerPicker}
              className="h-6.5 border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
            >
              {busyAction === 'upload' ? 'Uploading...' : 'Replace'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={handleRemove}
              aria-label={`Remove report for ${task.title}`}
              className="h-6.5 border-zinc-200 bg-white px-2 text-[11px] font-medium text-rose-600 hover:border-rose-200 hover:bg-rose-50"
            >
              <Trash2 className="size-3" aria-hidden="true" />
              {busyAction === 'remove' ? 'Removing...' : 'Remove'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-700">
              {isCompleted ? 'Completion Report' : 'Task Report'}
            </p>
            <p className="text-[11px] text-zinc-500">
              {isCompleted
                ? 'Task completed — upload report (PDF, JPG, PNG up to 10 MB).'
                : 'Attach report after completing (PDF, JPG, PNG up to 10 MB).'}
            </p>
          </div>

          <Button
            type="button"
            variant={isCompleted ? 'default' : 'outline'}
            size="sm"
            disabled={isBusy}
            onClick={triggerPicker}
            className={
              isCompleted
                ? 'h-7 bg-zinc-900 px-2.5 text-xs font-medium text-white hover:bg-zinc-800'
                : 'h-7 border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100'
            }
          >
            <FileUp className="size-3.5" aria-hidden="true" />
            {busyAction === 'upload'
              ? 'Uploading...'
              : isCompleted
                ? 'Upload Report'
                : 'Attach Report'}
          </Button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-rose-600"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      {statusMessage && !error && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </p>
      )}
    </div>
  );
}
