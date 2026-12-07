import { useState } from 'react';
import { Calendar, Pencil, User, X } from 'lucide-react';
import FileUpload from '@/components/FileUpload';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { extractApiError, updateTaskProgress } from '@/lib/api';
import {
  PRIORITY_VARIANTS,
  STATUS_VARIANTS,
  getTaskProgressOptions,
} from '@/lib/taskSchema';

export default function TaskDetailsModal({ task, onClose, onEdit, onTaskUpdated }) {
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState('');

  if (!task) return null;

  const taskId = task.id || task._id;
  const progressOptions = getTaskProgressOptions(task.status);

  const handleProgressChange = async (event) => {
    const nextStatus = event.target.value;
    if (!taskId || nextStatus === task.status || updatingStatus) return;

    setUpdatingStatus(true);
    setStatusError('');
    try {
      const updatedTask = await updateTaskProgress(taskId, nextStatus);
      onTaskUpdated?.(updatedTask);
    } catch (err) {
      setStatusError(extractApiError(err, 'Could not update task progress.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Task details"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={PRIORITY_VARIANTS[task.priority] || 'secondary'}>
                {task.priority}
              </Badge>
              <Badge variant={STATUS_VARIANTS[task.status] || 'outline'}>
                {task.status}
              </Badge>
            </div>
            <h2 className="text-lg font-semibold text-zinc-900">{task.title}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <p className="text-sm leading-relaxed text-zinc-700">{task.description}</p>

          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-100 bg-zinc-50 p-3 text-xs">
            <div>
              <dt className="flex items-center gap-1 text-zinc-500">
                <User className="size-3.5" aria-hidden="true" />
                Assignee
              </dt>
              <dd className="mt-1 font-medium text-zinc-900">
                {task.assignedEmployee}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-zinc-500">
                <Calendar className="size-3.5" aria-hidden="true" />
                Due Date
              </dt>
              <dd className="mt-1 font-medium text-zinc-900">{task.dueDate}</dd>
            </div>
          </dl>

          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="modal-task-progress"
                className="text-xs font-medium text-zinc-700"
              >
                Task Progress
              </label>
              <select
                id="modal-task-progress"
                value={task.status}
                disabled={updatingStatus}
                onChange={handleProgressChange}
                className="h-8 rounded-md border border-zinc-300 bg-white px-2.5 text-xs font-medium text-zinc-900 shadow-xs outline-none focus-visible:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/15 disabled:opacity-60"
              >
                {progressOptions.map((statusOption) => (
                  <option key={statusOption} value={statusOption}>
                    {statusOption}
                  </option>
                ))}
              </select>
            </div>
            {statusError && (
              <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600">
                {statusError}
              </p>
            )}
          </div>

          <FileUpload task={task} onTaskUpdated={onTaskUpdated} />

          {task.updatedAt && (
            <p className="text-[11px] text-zinc-400">
              Last updated {new Date(task.updatedAt).toLocaleString()}
            </p>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2 border-t border-zinc-100 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="border-zinc-300 text-zinc-700"
          >
            Close
          </Button>
          {onEdit && (
            <Button
              type="button"
              onClick={() => {
                onClose();
                onEdit(task);
              }}
              className="gap-1.5 bg-zinc-900 text-white hover:bg-zinc-800"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit Task
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
