import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, ClipboardPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { EMPLOYEES, taskSchema } from '@/lib/taskSchema';
import { cn } from '@/lib/utils';

const selectClassName =
  'flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-indigo-500 focus-visible:ring-3 focus-visible:ring-indigo-500/20 aria-invalid:border-destructive aria-invalid:ring-destructive/20';

function FieldError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-600">
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

/**
 * Create New Task Form powered by React Hook Form and Zod validation.
 */
export default function CreateTaskForm({ onTaskCreated, lastSubmitted }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      description: '',
      assignedEmployee: '',
      priority: '',
      dueDate: '',
      status: '',
    },
  });

  const onSubmit = (data) => {
    console.log('Submitted Task:', data);
    if (onTaskCreated) {
      onTaskCreated(data);
    }
    reset();
  };

  return (
    <Card className="border-slate-200 bg-white shadow-lg shadow-slate-200/50">
      <CardHeader className="border-b border-slate-100 pb-5">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ClipboardPlus className="size-5" aria-hidden="true" />
          </span>
          <div>
            <CardTitle className="text-xl font-bold text-slate-900">
              Create New Task
            </CardTitle>
            <CardDescription className="mt-0.5 text-slate-500">
              All fields are validated with Zod before logging &amp; queuing the task.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <Label htmlFor="task-title" className="text-slate-700">
              Task Title
            </Label>
            <Input
              id="task-title"
              type="text"
              placeholder="e.g., Implement OAuth token refresh flow"
              aria-invalid={Boolean(errors.title)}
              className="mt-1.5 h-10 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              {...register('title')}
            />
            <FieldError message={errors.title?.message} />
          </div>

          <div>
            <Label htmlFor="task-description" className="text-slate-700">
              Description
            </Label>
            <Textarea
              id="task-description"
              placeholder="Provide a brief description of the task deliverables..."
              aria-invalid={Boolean(errors.description)}
              className="mt-1.5 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              {...register('description')}
            />
            <FieldError message={errors.description?.message} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="task-employee" className="text-slate-700">
                Assigned Employee
              </Label>
              <select
                id="task-employee"
                aria-invalid={Boolean(errors.assignedEmployee)}
                className={cn(selectClassName, 'mt-1.5 border-slate-300')}
                {...register('assignedEmployee')}
              >
                <option value="">Select an employee...</option>
                {EMPLOYEES.map((employee) => (
                  <option key={employee} value={employee}>
                    {employee}
                  </option>
                ))}
              </select>
              <FieldError message={errors.assignedEmployee?.message} />
            </div>

            <div>
              <Label htmlFor="task-priority" className="text-slate-700">
                Priority
              </Label>
              <select
                id="task-priority"
                aria-invalid={Boolean(errors.priority)}
                className={cn(selectClassName, 'mt-1.5 border-slate-300')}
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
              <Label htmlFor="task-due-date" className="text-slate-700">
                Due Date
              </Label>
              <Input
                id="task-due-date"
                type="date"
                aria-invalid={Boolean(errors.dueDate)}
                className="mt-1.5 h-10 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
                {...register('dueDate')}
              />
              <FieldError message={errors.dueDate?.message} />
            </div>

            <div>
              <Label htmlFor="task-status" className="text-slate-700">
                Task Status
              </Label>
              <select
                id="task-status"
                aria-invalid={Boolean(errors.status)}
                className={cn(selectClassName, 'mt-1.5 border-slate-300')}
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

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-11 w-full bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Create Task
          </Button>
        </form>

        {lastSubmitted && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">
                Task &ldquo;{lastSubmitted.title}&rdquo; created and logged to browser console!
              </p>
              <p className="mt-0.5 text-emerald-700">
                Assigned to {lastSubmitted.assignedEmployee} &bull; {lastSubmitted.priority} priority
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
