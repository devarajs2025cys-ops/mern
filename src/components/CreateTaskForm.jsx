import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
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
import { createTask, extractApiError, updateTask } from '@/lib/api';
import { EMPLOYEES, taskSchema } from '@/lib/taskSchema';
import { cn } from '@/lib/utils';

const EMPTY_VALUES = {
  title: '',
  description: '',
  assignedEmployee: '',
  priority: '',
  dueDate: '',
  status: '',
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
}) {
  const [submitError, setSubmitError] = useState('');
  const isEditing = Boolean(editingTask);

  const {
    register,
    handleSubmit,
    reset,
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
      });
    } else {
      reset(EMPTY_VALUES);
    }
  }, [editingTask, reset]);

  const employeeOptions = editingTask?.assignedEmployee &&
    !employees.includes(editingTask.assignedEmployee)
    ? [editingTask.assignedEmployee, ...employees]
    : employees;

  const onSubmit = async (data) => {
    setSubmitError('');
    try {
      if (isEditing) {
        const taskId = editingTask.id || editingTask._id;
        const updatedTask = await updateTask(taskId, data);
        console.log('Updated Task:', updatedTask);
        if (onTaskUpdated) {
          onTaskUpdated(updatedTask);
        }
      } else {
        console.log('Submitted Task:', data);
        const savedTask = await createTask(data);
        if (onTaskCreated) {
          onTaskCreated(savedTask);
        }
        reset(EMPTY_VALUES);
      }
    } catch (err) {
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="task-employee" className="text-zinc-700">
                Assigned Employee
              </Label>
              <select
                id="task-employee"
                aria-invalid={Boolean(errors.assignedEmployee)}
                className={cn(selectClassName, 'mt-1.5')}
                {...register('assignedEmployee')}
              >
                <option value="">Select employee...</option>
                {employeeOptions.map((employee) => (
                  <option key={employee} value={employee}>
                    {employee}
                  </option>
                ))}
              </select>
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
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
              <FieldError message={errors.status?.message} />
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={isSubmitting}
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
