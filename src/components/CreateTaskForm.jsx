import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  createTask,
  extractApiError,
  summarizeTask,
  updateTask,
  uploadTaskReport,
} from '@/lib/api';
import {
  ACCEPTED_REPORT_ACCEPT,
  formatReportSize,
  validateReportFile,
} from '@/lib/reportFile';
import { EMPLOYEES, getTaskProgressOptions, taskSchema } from '@/lib/taskSchema';
import { cn } from '@/lib/utils';

const EMPTY_VALUES = {
  title: '',
  description: '',
  assignedEmployee: '',
  priority: '',
  dueDate: '',
  status: '',
  project: '',
  team: '',
};

const selectClassName =
  'flex h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-zinc-900 focus-visible:ring-3 focus-visible:ring-zinc-900/15 aria-invalid:border-destructive aria-invalid:ring-destructive/20';

function FieldError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-600">
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

/**
 * Reusable Task Form supporting Create and Edit modes with RHF, Zod, and MongoDB persistence.
 */
export default function CreateTaskForm({
  onTaskCreated,
  onTaskUpdated,
  editingTask = null,
  onCancelEdit,
  lastSubmitted,
  employees = EMPLOYEES,
  assigneeUsers = [],
  teams = [],
  projects = [],
}) {
  const [submitError, setSubmitError] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [assigneeDraft, setAssigneeDraft] = useState({ key: 'new', id: undefined });
  const [reportDraft, setReportDraft] = useState({
    key: 'new',
    file: null,
    error: '',
    version: 0,
  });
  const isEditing = Boolean(editingTask);
  const formKey = editingTask?.id || editingTask?._id || 'new';
  const selectedReportFile = reportDraft.key === formKey ? reportDraft.file : null;
  const reportError = reportDraft.key === formKey ? reportDraft.error : '';
  const reportInputVersion = reportDraft.key === formKey ? reportDraft.version : 0;

  const {
    control,
    register,
    handleSubmit,
    getValues,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(taskSchema),
    defaultValues: EMPTY_VALUES,
  });

  useEffect(() => {
    if (editingTask) {
      reset({
        title: editingTask.title || '',
        description: editingTask.description || '',
        assignedEmployee: editingTask.assignedEmployee || '',
        priority: editingTask.priority || '',
        dueDate: editingTask.dueDate || '',
        status: editingTask.status || 'Pending',
        project: editingTask.project ? String(editingTask.project) : '',
        team: editingTask.team ? String(editingTask.team) : '',
      });
    } else {
      reset(EMPTY_VALUES);
    }
  }, [editingTask, reset]);

  const watchedProjectId = useWatch({ control, name: 'project', defaultValue: '' });
  const watchedTeamId = useWatch({ control, name: 'team', defaultValue: '' });

  const selectedProject = projects.find((p) => p.id === watchedProjectId) || null;
  const linkedTeamId =
    watchedTeamId ||
    selectedProject?.team?.id ||
    (typeof selectedProject?.team === 'string' ? selectedProject.team : '') ||
    '';
  const selectedTeam = teams.find((t) => t.id === linkedTeamId) || null;

  const scopedMemberIds = new Set([
    ...(selectedProject?.members || []).map((m) => m.id || String(m)),
    ...(selectedTeam?.members || []).map((m) => m.id || String(m)),
    ...(selectedTeam?.lead
      ? [selectedTeam.lead.id || String(selectedTeam.lead)]
      : []),
  ]);

  const roleRank = { Employee: 0, Manager: 1, Admin: 2 };
  const sortedDirectory =
    assigneeUsers.length > 0
      ? [...assigneeUsers].sort(
          (a, b) =>
            (roleRank[a.role] ?? 3) - (roleRank[b.role] ?? 3) ||
            a.fullName.localeCompare(b.fullName)
        )
      : [];

  const matchingScopedUsers =
    (watchedProjectId || watchedTeamId) && scopedMemberIds.size > 0
      ? sortedDirectory.filter((u) => scopedMemberIds.has(u.id))
      : [];
  const isScopedByMembers = matchingScopedUsers.length > 0;
  const displayedUsers = isScopedByMembers ? matchingScopedUsers : sortedDirectory;

  const baseAssigneeOptions =
    displayedUsers.length > 0
      ? displayedUsers.map((u) => ({
          value: u.id,
          id: u.id,
          fullName: u.fullName,
          label: `${u.fullName} (${u.role}${u.email ? ` — ${u.email}` : ''})`,
        }))
      : employees.map((name) => ({
          value: name,
          id: null,
          fullName: name,
          label: name,
        }));

  const watchedAssignedEmployee = useWatch({
    control,
    name: 'assignedEmployee',
    defaultValue: '',
  });
  const activeAssigneeId =
    assigneeDraft.key === formKey && assigneeDraft.id !== undefined
      ? assigneeDraft.id
      : editingTask?.assignedTo ||
        baseAssigneeOptions.find((opt) => opt.fullName === watchedAssignedEmployee)?.id ||
        null;

  const assigneeOptions =
    editingTask?.assignedEmployee &&
    !baseAssigneeOptions.some(
      (opt) =>
        (activeAssigneeId && opt.id === activeAssigneeId) ||
        opt.fullName === editingTask.assignedEmployee
    )
      ? [
          {
            value: editingTask.assignedTo || editingTask.assignedEmployee,
            id: editingTask.assignedTo || null,
            fullName: editingTask.assignedEmployee,
            label: editingTask.assignedEmployee,
          },
          ...baseAssigneeOptions,
        ]
      : baseAssigneeOptions;

  const selectedAssigneeOption = assigneeOptions.find(
    (opt) =>
      (activeAssigneeId && opt.id === activeAssigneeId) ||
      opt.fullName === watchedAssignedEmployee
  );

  const handleAssigneeSelect = (event) => {
    const picked = assigneeOptions.find((opt) => opt.value === event.target.value);
    setAssigneeDraft({ key: formKey, id: picked?.id || null });
    setValue('assignedEmployee', picked ? picked.fullName : '', {
      shouldDirty: true,
      shouldValidate: true,
    });
  };
  const description = useWatch({
    control,
    name: 'description',
    defaultValue: '',
  });

  const handleSummarize = async () => {
    const taskDescription = getValues('description');
    if (!taskDescription.trim()) return;

    setSummaryError('');
    setIsSummarizing(true);
    try {
      const summary = await summarizeTask(taskDescription);
      setValue('description', summary, {
        shouldDirty: true,
        shouldValidate: true,
      });
    } catch (err) {
      setSummaryError(
        extractApiError(err, 'Could not summarize this task with Gemini.')
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleReportSelection = (event) => {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setReportDraft((prev) => ({
        key: formKey,
        file: null,
        error: '',
        version: prev.key === formKey ? prev.version : 0,
      }));
      return;
    }

    const validationError = validateReportFile(file);
    if (validationError) {
      event.target.value = '';
      setReportDraft((prev) => ({
        key: formKey,
        file: null,
        error: validationError,
        version: prev.key === formKey ? prev.version + 1 : 1,
      }));
      return;
    }

    setReportDraft((prev) => ({
      key: formKey,
      file,
      error: '',
      version: prev.key === formKey ? prev.version : 0,
    }));
  };

  const clearSelectedReport = () => {
    setReportDraft((prev) => ({
      key: formKey,
      file: null,
      error: '',
      version: prev.key === formKey ? prev.version + 1 : 1,
    }));
  };

  const onSubmit = async (data) => {
    setSubmitError('');
    let savedTask = null;
    const payload = {
      ...data,
      project: data.project || null,
      team: data.team || null,
      ...(selectedAssigneeOption?.id ? { assignedTo: selectedAssigneeOption.id } : {}),
    };
    try {
      if (isEditing) {
        const taskId = editingTask.id || editingTask._id;
        savedTask = await updateTask(taskId, payload);
        if (selectedReportFile) {
          savedTask = await uploadTaskReport(savedTask.id || savedTask._id, selectedReportFile);
        }
        console.log('Updated Task:', savedTask);
        clearSelectedReport();
        setAssigneeDraft({ key: formKey, id: undefined });
        if (onTaskUpdated) {
          onTaskUpdated(savedTask);
        }
      } else {
        console.log('Submitted Task:', payload);
        savedTask = await createTask(payload);
        if (selectedReportFile) {
          savedTask = await uploadTaskReport(savedTask.id || savedTask._id, selectedReportFile);
        }
        clearSelectedReport();
        setAssigneeDraft({ key: formKey, id: undefined });
        if (onTaskCreated) {
          onTaskCreated(savedTask);
        }
        reset(EMPTY_VALUES);
      }
    } catch (err) {
      if (savedTask) {
        clearSelectedReport();
        if (isEditing && onTaskUpdated) {
          onTaskUpdated(savedTask);
        } else if (!isEditing && onTaskCreated) {
          onTaskCreated(savedTask);
          reset(EMPTY_VALUES);
        }
        setSubmitError(
          `Task was saved, but report upload failed: ${extractApiError(err, 'Could not upload report.')}`
        );
        return;
      }

      setSubmitError(
        extractApiError(
          err,
          isEditing ? 'Could not update task in MongoDB.' : 'Could not save task to MongoDB.'
        )
      );
    }
  };

  return (
    <Card className="border-zinc-200 bg-white shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between border-b border-zinc-100 pb-4">
        <CardTitle className="text-lg font-semibold text-zinc-900">
          {isEditing ? 'Edit Task' : 'Create New Task'}
        </CardTitle>
        {isEditing && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            aria-label="Cancel editing"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="size-3.5" aria-hidden="true" />
            Cancel
          </button>
        )}
      </CardHeader>

      <CardContent>
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="task-title" className="text-zinc-700">
              Task Title
            </Label>
            <Input
              id="task-title"
              type="text"
              placeholder="e.g., Implement OAuth token refresh"
              aria-invalid={Boolean(errors.title)}
              className="mt-1.5 h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
              {...register('title')}
            />
            <FieldError message={errors.title?.message} />
          </div>

          <div>
            <Label htmlFor="task-description" className="text-zinc-700">
              Description
            </Label>
            <Textarea
              id="task-description"
              placeholder="Brief task description..."
              aria-invalid={Boolean(errors.description)}
              className="mt-1.5 min-h-20 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
              {...register('description')}
            />
            <FieldError message={errors.description?.message} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-zinc-500">
                Gemini can condense this into a clear 2–3 sentence summary.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSummarize}
                disabled={!description.trim() || isSummarizing || isSubmitting}
                className="h-8 gap-1.5 border-zinc-300 text-xs text-zinc-700"
              >
                <Sparkles
                  className={cn('size-3.5', isSummarizing && 'animate-pulse')}
                  aria-hidden="true"
                />
                {isSummarizing ? 'Summarizing...' : 'Summarize with Gemini'}
              </Button>
            </div>
            {summaryError && (
              <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
                {summaryError}
              </p>
            )}
          </div>

          {(projects.length > 0 || teams.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="task-project" className="text-zinc-700">
                  Project <span className="font-normal text-zinc-500">(Optional)</span>
                </Label>
                <select
                  id="task-project"
                  className={cn(selectClassName, 'mt-1.5')}
                  {...register('project')}
                >
                  <option value="">No project linked</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="task-team" className="text-zinc-700">
                  Team <span className="font-normal text-zinc-500">(Optional)</span>
                </Label>
                <select
                  id="task-team"
                  className={cn(selectClassName, 'mt-1.5')}
                  {...register('team')}
                >
                  <option value="">No team linked</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="task-employee" className="text-zinc-700">
                Assigned Employee
              </Label>
              <input type="hidden" {...register('assignedEmployee')} />
              <select
                id="task-employee"
                aria-invalid={Boolean(errors.assignedEmployee)}
                value={selectedAssigneeOption?.value || ''}
                onChange={handleAssigneeSelect}
                className={cn(selectClassName, 'mt-1.5')}
              >
                <option value="">Select employee...</option>
                {assigneeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {isScopedByMembers && (
                <p className="mt-1 text-[11px] text-zinc-500">
                  Showing members from the selected project/team.
                </p>
              )}
              <FieldError message={errors.assignedEmployee?.message} />
            </div>

            <div>
              <Label htmlFor="task-priority" className="text-zinc-700">
                Priority
              </Label>
              <select
                id="task-priority"
                aria-invalid={Boolean(errors.priority)}
                className={cn(selectClassName, 'mt-1.5')}
                {...register('priority')}
              >
                <option value="">Select priority...</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
              <FieldError message={errors.priority?.message} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="task-due-date" className="text-zinc-700">
                Due Date
              </Label>
              <Input
                id="task-due-date"
                type="date"
                aria-invalid={Boolean(errors.dueDate)}
                className="mt-1.5 h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
                {...register('dueDate')}
              />
              <FieldError message={errors.dueDate?.message} />
            </div>

            <div>
              <Label htmlFor="task-status" className="text-zinc-700">
                Task Status
              </Label>
              <select
                id="task-status"
                aria-invalid={Boolean(errors.status)}
                className={cn(selectClassName, 'mt-1.5')}
                {...register('status')}
              >
                <option value="">Select status...</option>
                {getTaskProgressOptions(editingTask?.status).map((statusOption) => (
                  <option key={statusOption} value={statusOption}>
                    {statusOption}
                  </option>
                ))}
              </select>
              <FieldError message={errors.status?.message} />
            </div>
          </div>

          <div>
            <Label htmlFor="task-report-file" className="text-zinc-700">
              Task Report <span className="font-normal text-zinc-500">(Optional &bull; PDF, JPG, PNG, max 10 MB)</span>
            </Label>

            {isEditing && editingTask?.reportFile && !selectedReportFile && (
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
                <FileText className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span className="truncate">
                  Current report:{' '}
                  <a
                    href={editingTask.reportFile.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-zinc-900 underline"
                  >
                    {editingTask.reportFile.originalName}
                  </a>{' '}
                  ({formatReportSize(editingTask.reportFile.size)})
                </span>
              </div>
            )}

            <div className="mt-1.5 flex items-center gap-2">
              <label
                htmlFor="task-report-file"
                className="flex h-10 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-700 hover:border-zinc-500 hover:bg-zinc-100"
              >
                <FileUp className="size-4 shrink-0 text-zinc-600" aria-hidden="true" />
                <span className="truncate">
                  {selectedReportFile
                    ? `${selectedReportFile.name} (${formatReportSize(selectedReportFile.size)})`
                    : isEditing && editingTask?.reportFile
                      ? 'Choose replacement report (PDF, JPG, PNG)...'
                      : 'Attach completion report (PDF, JPG, PNG)...'}
                </span>
                <input
                  key={`${formKey}-${reportInputVersion}`}
                  id="task-report-file"
                  type="file"
                  accept={ACCEPTED_REPORT_ACCEPT}
                  onChange={handleReportSelection}
                  className="sr-only"
                />
              </label>

              {selectedReportFile && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearSelectedReport}
                  className="h-10 border-zinc-300 text-xs text-zinc-700"
                >
                  Clear
                </Button>
              )}
            </div>
            <FieldError message={reportError} />
          </div>

          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={isSubmitting || isSummarizing}
              className="h-10 flex-1 bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              {isSubmitting
                ? isEditing
                  ? 'Updating...'
                  : 'Saving...'
                : isEditing
                  ? 'Update Task'
                  : 'Create Task'}
            </Button>
            {isEditing && onCancelEdit && (
              <Button
                type="button"
                variant="outline"
                onClick={onCancelEdit}
                className="h-10 border-zinc-300 text-zinc-700"
              >
                Cancel
              </Button>
            )}
          </div>
        </form>

        {submitError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            <AlertCircle className="size-4 shrink-0 text-rose-600" />
            <span>{submitError}</span>
          </div>
        )}

        {lastSubmitted && !submitError && !isEditing && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            <span>
              Saved &ldquo;{lastSubmitted.title}&rdquo; ({lastSubmitted.assignedEmployee}) to MongoDB.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
