import { useCallback, useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import {
  createUser,
  deleteUser,
  extractApiError,
  fetchUsers,
  updateUser,
  updateUserStatus,
} from '@/lib/api';
import {
  USER_ROLES,
  userCreateSchema,
  userUpdateSchema,
} from '@/lib/taskSchema';

const PAGE_LIMIT = 8;

const EMPTY_FORM_VALUES = {
  fullName: '',
  email: '',
  password: '',
  role: 'Employee',
  isActive: true,
};

const selectClassName =
  'flex h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-zinc-900 focus-visible:ring-3 focus-visible:ring-zinc-900/15';

function FieldError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-600">
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const { subscribe } = useSocket();

  const [listState, setListState] = useState({
    users: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: true,
    error: '',
  });

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  const [editingUser, setEditingUser] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [busyUserId, setBusyUserId] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const isEditing = Boolean(editingUser);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(isEditing ? userUpdateSchema : userCreateSchema),
    defaultValues: EMPTY_FORM_VALUES,
  });

  const watchedIsActive = useWatch({ control, name: 'isActive' });

  const reloadUsers = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = searchInput.trim();
      setAppliedSearch((prev) => {
        if (prev !== normalized) setPage(1);
        return normalized;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    const params = {
      paginated: true,
      page,
      limit: PAGE_LIMIT,
      ...(appliedSearch ? { search: appliedSearch } : {}),
      ...(roleFilter !== 'all' ? { role: roleFilter } : {}),
      ...(statusFilter !== 'all' ? { isActive: statusFilter } : {}),
    };

    fetchUsers(params)
      .then((res) => {
        if (!active) return;
        const usersList = Array.isArray(res) ? res : res?.users || [];
        setListState({
          users: usersList,
          total: Array.isArray(res) ? res.length : Number(res?.total || 0),
          page: Array.isArray(res) ? 1 : Number(res?.page || page),
          totalPages: Array.isArray(res) ? 1 : Number(res?.totalPages || 1),
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setListState((prev) => ({
          ...prev,
          loading: false,
          error: extractApiError(err, 'Failed to load workspace users.'),
        }));
      });

    return () => {
      active = false;
    };
  }, [appliedSearch, roleFilter, statusFilter, page, refreshTick]);

  useEffect(() => {
    const events = [
      'user:created',
      'user:updated',
      'user:status_changed',
      'user:deleted',
    ];
    const unsubs = events.map((evt) => subscribe(evt, () => reloadUsers()));
    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [subscribe, reloadUsers]);

  const startEditUser = (targetUser) => {
    setEditingUser(targetUser);
    setConfirmDeleteId('');
    setFeedback({ type: '', message: '' });
    reset({
      fullName: targetUser.fullName || '',
      email: targetUser.email || '',
      password: '',
      role: targetUser.role || 'Employee',
      isActive: targetUser.isActive !== false,
    });
  };

  const cancelEdit = () => {
    setEditingUser(null);
    reset(EMPTY_FORM_VALUES);
  };

  const onSubmit = async (values) => {
    setFeedback({ type: '', message: '' });
    try {
      if (isEditing && editingUser) {
        const payload = {
          fullName: values.fullName.trim(),
          email: values.email.trim(),
          role: values.role,
          isActive: Boolean(values.isActive),
          ...(values.password ? { password: values.password } : {}),
        };
        const updated = await updateUser(editingUser.id, payload);
        setFeedback({
          type: 'success',
          message: `Updated ${updated.fullName} (${updated.role}).`,
        });
        cancelEdit();
        reloadUsers();
      } else {
        const created = await createUser({
          fullName: values.fullName.trim(),
          email: values.email.trim(),
          password: values.password,
          role: values.role,
          isActive: Boolean(values.isActive),
        });
        setFeedback({
          type: 'success',
          message: `Created ${created.fullName} as ${created.role}.`,
        });
        reset(EMPTY_FORM_VALUES);
        setPage(1);
        reloadUsers();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Unable to save user details.'),
      });
    }
  };

  const handleToggleStatus = async (targetUser) => {
    setBusyUserId(targetUser.id);
    setFeedback({ type: '', message: '' });
    try {
      const nextActive = !(targetUser.isActive !== false);
      await updateUserStatus(targetUser.id, nextActive);
      setFeedback({
        type: 'success',
        message: `${targetUser.fullName} has been ${nextActive ? 'activated' : 'deactivated'}.`,
      });
      reloadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Unable to update account status.'),
      });
    } finally {
      setBusyUserId('');
    }
  };

  const handleDeleteUser = async (targetUser) => {
    setBusyUserId(targetUser.id);
    setFeedback({ type: '', message: '' });
    try {
      await deleteUser(targetUser.id);
      if (editingUser?.id === targetUser.id) {
        cancelEdit();
      }
      setConfirmDeleteId('');
      setFeedback({
        type: 'success',
        message: `Deleted user ${targetUser.fullName}.`,
      });
      if (listState.users.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        reloadUsers();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Unable to delete user.'),
      });
    } finally {
      setBusyUserId('');
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setRoleFilter('all');
    setStatusFilter('all');
    setPage(1);
  };

  const activeOnPage = listState.users.filter((u) => u.isActive !== false).length;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Admin Directory
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
            User Management
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Create accounts, assign Admin/Manager/Employee roles, and manage account access.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-right">
            <p className="text-xs text-zinc-500">Matching Users</p>
            <p className="text-lg font-semibold text-zinc-900">{listState.total}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-right">
            <p className="text-xs text-zinc-500">Active on Page</p>
            <p className="text-lg font-semibold text-emerald-700">{activeOnPage}</p>
          </div>
        </div>
      </div>

      {feedback.message ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mb-6 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Card className="border-zinc-200 bg-white">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                <UserPlus className="h-4 w-4 text-zinc-500" />
                {isEditing ? 'Edit User' : 'Create User'}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                {isEditing
                  ? `Updating ${editingUser.fullName}. Leave password empty to keep it unchanged.`
                  : 'Add a new workspace member with an explicit role.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div>
                  <Label htmlFor="user-fullName">Full Name</Label>
                  <Input
                    id="user-fullName"
                    placeholder="Alex Rivera"
                    aria-invalid={Boolean(errors.fullName)}
                    className="mt-1.5"
                    {...register('fullName')}
                  />
                  <FieldError message={errors.fullName?.message} />
                </div>

                <div>
                  <Label htmlFor="user-email">Email</Label>
                  <Input
                    id="user-email"
                    type="email"
                    placeholder="alex@pulseworks.ai"
                    aria-invalid={Boolean(errors.email)}
                    className="mt-1.5"
                    {...register('email')}
                  />
                  <FieldError message={errors.email?.message} />
                </div>

                <div>
                  <Label htmlFor="user-password">
                    {isEditing ? 'New Password (optional)' : 'Password'}
                  </Label>
                  <Input
                    id="user-password"
                    type="password"
                    placeholder={isEditing ? 'Leave blank to keep current' : 'Minimum 6 characters'}
                    aria-invalid={Boolean(errors.password)}
                    className="mt-1.5"
                    {...register('password')}
                  />
                  <FieldError message={errors.password?.message} />
                </div>

                <div>
                  <Label htmlFor="user-role">Role</Label>
                  <select
                    id="user-role"
                    className={`mt-1.5 ${selectClassName}`}
                    aria-invalid={Boolean(errors.role)}
                    {...register('role')}
                  >
                    {USER_ROLES.map((roleOption) => (
                      <option key={roleOption} value={roleOption}>
                        {roleOption}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errors.role?.message} />
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm">
                  <span className="font-medium text-zinc-700">Account Active</span>
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
                    checked={Boolean(watchedIsActive)}
                    {...register('isActive')}
                  />
                </label>

                <div className="flex items-center gap-2 pt-1">
                  <Button type="submit" disabled={isSubmitting} className="flex-1">
                    {isSubmitting
                      ? 'Saving...'
                      : isEditing
                        ? 'Save Changes'
                        : 'Create User'}
                  </Button>
                  {isEditing ? (
                    <Button type="button" variant="outline" onClick={cancelEdit}>
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8">
          <Card className="border-zinc-200 bg-white">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                  <Users className="h-4 w-4 text-zinc-500" />
                  Workspace Accounts
                </CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                    <Input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search name or email..."
                      className="h-9 w-48 pl-8 text-xs sm:w-56"
                      aria-label="Search users"
                    />
                  </div>
                  <select
                    value={roleFilter}
                    onChange={(e) => {
                      setRoleFilter(e.target.value);
                      setPage(1);
                    }}
                    className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 outline-none focus:border-zinc-900"
                    aria-label="Filter by role"
                  >
                    <option value="all">All Roles</option>
                    {USER_ROLES.map((roleOption) => (
                      <option key={roleOption} value={roleOption}>
                        {roleOption}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 outline-none focus:border-zinc-900"
                    aria-label="Filter by account status"
                  >
                    <option value="all">All Statuses</option>
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </select>
                  {(appliedSearch || roleFilter !== 'all' || statusFilter !== 'all') ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={resetFilters}
                      className="h-9 gap-1 px-2 text-xs text-zinc-600"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </Button>
                  ) : null}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {listState.error ? (
                <div className="p-6 text-sm text-rose-600">{listState.error}</div>
              ) : listState.loading ? (
                <div className="p-8 text-center text-sm text-zinc-500">
                  Loading users...
                </div>
              ) : listState.users.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-500">
                  No users matched the current search or filters.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {listState.users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const isActive = u.isActive !== false;
                    const isBusy = busyUserId === u.id;
                    const confirmingDelete = confirmDeleteId === u.id;

                    return (
                      <div
                        key={u.id}
                        className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-zinc-50/70"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-medium text-zinc-900">
                              {u.fullName}
                            </p>
                            {isSelf ? (
                              <Badge variant="outline" className="text-[11px]">
                                <ShieldCheck className="mr-1 h-3 w-3" />
                                You
                              </Badge>
                            ) : null}
                            <Badge
                              variant={u.role === 'Admin' ? 'neutral' : 'secondary'}
                            >
                              {u.role}
                            </Badge>
                            <Badge variant={isActive ? 'success' : 'destructive'}>
                              {isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-zinc-500">
                            {u.email}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => startEditUser(u)}
                            disabled={isBusy}
                            className="h-8 gap-1 text-xs"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>

                          {!isSelf ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => handleToggleStatus(u)}
                              className="h-8 gap-1 text-xs"
                            >
                              {isActive ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 text-amber-700" />
                                  Deactivate
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                                  Activate
                                </>
                              )}
                            </Button>
                          ) : null}

                          {!isSelf &&
                            (confirmingDelete ? (
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteUser(u)}
                                  className="h-8 text-xs"
                                >
                                  Confirm
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setConfirmDeleteId('')}
                                  className="h-8 text-xs"
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(u.id)}
                                className="h-8 gap-1 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </Button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-zinc-100 px-5 py-3 text-xs text-zinc-500">
                <span>
                  Page {listState.page} of {listState.totalPages} ({listState.total} total)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={listState.page <= 1 || listState.loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      listState.page >= listState.totalPages || listState.loading
                    }
                    onClick={() =>
                      setPage((p) => Math.min(listState.totalPages, p + 1))
                    }
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
