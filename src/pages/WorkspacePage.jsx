import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Crown,
  Eye,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import ActivityFeed from '@/components/ActivityFeed';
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
  addTeamMember,
  createProject,
  createTeam,
  deleteProject,
  deleteTeam,
  extractApiError,
  fetchEmployees,
  fetchProjectById,
  fetchProjects,
  fetchTeamById,
  fetchTeams,
  fetchUsers,
  removeTeamMember,
  updateProject,
  updateTeam,
} from '@/lib/api';
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_VARIANTS,
  projectFormSchema,
  teamFormSchema,
} from '@/lib/taskSchema';

const EMPTY_TEAM_VALUES = {
  name: '',
  description: '',
  lead: '',
};

const EMPTY_PROJECT_VALUES = {
  name: '',
  description: '',
  startDate: '',
  endDate: '',
  status: 'Planning',
  team: '',
  managerId: '',
};

const selectClassName =
  'h-9 w-full rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-800 outline-none focus:border-zinc-900';

function FieldError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600">
      <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export default function WorkspacePage() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const { subscribe } = useSocket();
  const [dataState, setDataState] = useState({
    ownerKey: '',
    teams: [],
    projects: [],
    directory: [],
    error: '',
  });
  const [refreshTick, setRefreshTick] = useState(0);
  const [memberDrafts, setMemberDrafts] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [editingTeam, setEditingTeam] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState('');
  const [detailModal, setDetailModal] = useState({
    kind: '',
    loading: false,
    error: '',
    data: null,
  });

  const role = user?.role || 'Employee';
  const activeOwnerKey = user?.id ? `${user.id}:${role}` : '';
  const isAdmin = role === 'Admin';
  const isManager = role === 'Manager';
  const canManage = isAdmin || isManager;

  const isSynced = Boolean(activeOwnerKey) && dataState.ownerKey === activeOwnerKey;
  const teams = isSynced ? dataState.teams : [];
  const projects = isSynced ? dataState.projects : [];
  const directory = isSynced ? dataState.directory : [];
  const loading = Boolean(authLoading || (isAuthenticated && !isSynced));

  const managerCandidates = directory.filter(
    (u) => u.role === 'Manager' || u.role === 'Admin'
  );

  const teamForm = useForm({
    resolver: zodResolver(teamFormSchema),
    defaultValues: EMPTY_TEAM_VALUES,
  });

  const projectForm = useForm({
    resolver: zodResolver(projectFormSchema),
    defaultValues: EMPTY_PROJECT_VALUES,
  });

  const reloadWorkspace = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !activeOwnerKey) return;

    let active = true;
    Promise.all([
      fetchTeams(),
      fetchProjects(),
      isAdmin ? fetchUsers() : isManager ? fetchEmployees() : Promise.resolve([]),
    ])
      .then(([teamsData, projectsData, usersData]) => {
        if (!active) return;
        setDataState({
          ownerKey: activeOwnerKey,
          teams: Array.isArray(teamsData) ? teamsData : [],
          projects: Array.isArray(projectsData) ? projectsData : [],
          directory: Array.isArray(usersData) ? usersData : [],
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setDataState({
          ownerKey: activeOwnerKey,
          teams: [],
          projects: [],
          directory: [],
          error: extractApiError(err, 'Unable to load workspace teams and projects.'),
        });
      });

    return () => {
      active = false;
    };
  }, [activeOwnerKey, authLoading, isAuthenticated, isAdmin, isManager, refreshTick]);

  useEffect(() => {
    if (!activeOwnerKey) return undefined;

    const upsertTeam = (incoming) => {
      if (!incoming?.id) return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        const exists = prev.teams.some((t) => t.id === incoming.id);
        return {
          ...prev,
          teams: exists
            ? prev.teams.map((t) => (t.id === incoming.id ? incoming : t))
            : [incoming, ...prev.teams],
        };
      });
    };

    const removeTeam = (payload) => {
      if (!payload?.id) return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        return {
          ...prev,
          teams: prev.teams.filter((t) => t.id !== payload.id),
        };
      });
    };

    const upsertProject = (incoming) => {
      if (!incoming?.id) return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        const exists = prev.projects.some((p) => p.id === incoming.id);
        return {
          ...prev,
          projects: exists
            ? prev.projects.map((p) => (p.id === incoming.id ? incoming : p))
            : [incoming, ...prev.projects],
        };
      });
    };

    const removeProject = (payload) => {
      if (!payload?.id) return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        return {
          ...prev,
          projects: prev.projects.filter((p) => p.id !== payload.id),
        };
      });
    };

    const unsubs = [
      subscribe('team:created', upsertTeam),
      subscribe('team:updated', upsertTeam),
      subscribe('team:deleted', removeTeam),
      subscribe('project:created', upsertProject),
      subscribe('project:updated', upsertProject),
      subscribe('project:deleted', removeProject),
      subscribe('task:created', reloadWorkspace),
      subscribe('task:updated', reloadWorkspace),
      subscribe('task:deleted', reloadWorkspace),
    ];
    return () => unsubs.forEach((off) => off());
  }, [activeOwnerKey, subscribe, reloadWorkspace]);

  const startEditTeam = (team) => {
    setEditingTeam(team);
    setConfirmDeleteKey('');
    setFeedback({ type: '', message: '' });
    teamForm.reset({
      name: team.name || '',
      description: team.description || '',
      lead: team.lead?.id || (typeof team.lead === 'string' ? team.lead : '') || '',
    });
  };

  const cancelEditTeam = () => {
    setEditingTeam(null);
    teamForm.reset(EMPTY_TEAM_VALUES);
  };

  const handleSubmitTeam = async (values) => {
    if (busyKey) return;
    setBusyKey(editingTeam ? `edit-team-${editingTeam.id}` : 'create-team');
    setFeedback({ type: '', message: '' });

    try {
      if (editingTeam) {
        const updated = await updateTeam(editingTeam.id, {
          name: values.name.trim(),
          description: values.description.trim(),
          lead: values.lead || null,
        });
        setDataState((prev) => ({
          ...prev,
          teams: prev.teams.map((t) => (t.id === updated.id ? updated : t)),
        }));
        setFeedback({ type: 'success', message: `Updated team "${updated.name}".` });
        cancelEditTeam();
      } else {
        const created = await createTeam({
          name: values.name.trim(),
          description: values.description.trim(),
          ...(values.lead ? { lead: values.lead, members: [values.lead] } : {}),
        });
        setDataState((prev) =>
          prev.ownerKey !== activeOwnerKey || prev.teams.some((t) => t.id === created.id)
            ? prev
            : { ...prev, teams: [created, ...prev.teams] }
        );
        setFeedback({ type: 'success', message: `Created team "${created.name}".` });
        teamForm.reset(EMPTY_TEAM_VALUES);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Could not save team.'),
      });
    } finally {
      setBusyKey('');
    }
  };

  const handleDeleteTeam = async (team) => {
    setBusyKey(`del-team-${team.id}`);
    setFeedback({ type: '', message: '' });
    try {
      await deleteTeam(team.id);
      setDataState((prev) => ({
        ...prev,
        teams: prev.teams.filter((t) => t.id !== team.id),
      }));
      if (editingTeam?.id === team.id) cancelEditTeam();
      setConfirmDeleteKey('');
      setFeedback({ type: 'success', message: `Deleted team "${team.name}".` });
      reloadWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Could not delete team.'),
      });
    } finally {
      setBusyKey('');
    }
  };

  const handleAddMember = async (teamId) => {
    const userId = memberDrafts[teamId];
    if (!userId || busyKey) return;
    setBusyKey(`add-${teamId}`);
    setFeedback({ type: '', message: '' });
    try {
      const updated = await addTeamMember(teamId, userId);
      setMemberDrafts((prev) => ({ ...prev, [teamId]: '' }));
      setDataState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t.id === updated.id ? updated : t)),
      }));
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Could not add team member.'),
      });
    } finally {
      setBusyKey('');
    }
  };

  const handleRemoveMember = async (teamId, userId) => {
    if (!userId || busyKey) return;
    setBusyKey(`rm-${teamId}-${userId}`);
    setFeedback({ type: '', message: '' });
    try {
      const updated = await removeTeamMember(teamId, userId);
      setDataState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t.id === updated.id ? updated : t)),
      }));
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Could not remove team member.'),
      });
    } finally {
      setBusyKey('');
    }
  };

  const startEditProject = (project) => {
    setEditingProject(project);
    setConfirmDeleteKey('');
    setFeedback({ type: '', message: '' });
    projectForm.reset({
      name: project.name || '',
      description: project.description || '',
      startDate: project.startDate || '',
      endDate: project.endDate || '',
      status: project.status || 'Planning',
      team: project.team?.id || (typeof project.team === 'string' ? project.team : '') || '',
      managerId: project.managerId || '',
    });
  };

  const cancelEditProject = () => {
    setEditingProject(null);
    projectForm.reset(EMPTY_PROJECT_VALUES);
  };

  const handleSubmitProject = async (values) => {
    if (busyKey) return;
    setBusyKey(editingProject ? `edit-proj-${editingProject.id}` : 'create-project');
    setFeedback({ type: '', message: '' });

    const payload = {
      name: values.name.trim(),
      description: values.description.trim(),
      startDate: values.startDate || '',
      endDate: values.endDate || '',
      status: values.status,
      team: values.team || null,
      ...(isAdmin ? { managerId: values.managerId || null } : {}),
    };

    try {
      if (editingProject) {
        const updated = await updateProject(editingProject.id, payload);
        setDataState((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
        }));
        setFeedback({ type: 'success', message: `Updated project "${updated.name}".` });
        cancelEditProject();
      } else {
        const created = await createProject(payload);
        setDataState((prev) =>
          prev.ownerKey !== activeOwnerKey || prev.projects.some((p) => p.id === created.id)
            ? prev
            : { ...prev, projects: [created, ...prev.projects] }
        );
        setFeedback({ type: 'success', message: `Created project "${created.name}".` });
        projectForm.reset(EMPTY_PROJECT_VALUES);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Could not save project.'),
      });
    } finally {
      setBusyKey('');
    }
  };

  const handleProjectStatusChange = async (projectId, status) => {
    if (busyKey) return;
    setBusyKey(`proj-${projectId}`);
    setFeedback({ type: '', message: '' });
    try {
      const updated = await updateProject(projectId, { status });
      setDataState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
      }));
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Could not update project status.'),
      });
    } finally {
      setBusyKey('');
    }
  };

  const handleDeleteProject = async (project) => {
    setBusyKey(`del-proj-${project.id}`);
    setFeedback({ type: '', message: '' });
    try {
      await deleteProject(project.id);
      setDataState((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== project.id),
      }));
      if (editingProject?.id === project.id) cancelEditProject();
      setConfirmDeleteKey('');
      setFeedback({ type: 'success', message: `Deleted project "${project.name}".` });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Could not delete project.'),
      });
    } finally {
      setBusyKey('');
    }
  };

  const openTeamDetails = async (teamId) => {
    setDetailModal({ kind: 'team', loading: true, error: '', data: null });
    try {
      const details = await fetchTeamById(teamId);
      setDetailModal({ kind: 'team', loading: false, error: '', data: details });
    } catch (err) {
      setDetailModal({
        kind: 'team',
        loading: false,
        error: extractApiError(err, 'Could not load team details.'),
        data: null,
      });
    }
  };

  const openProjectDetails = async (projectId) => {
    setDetailModal({ kind: 'project', loading: true, error: '', data: null });
    try {
      const details = await fetchProjectById(projectId);
      setDetailModal({ kind: 'project', loading: false, error: '', data: details });
    } catch (err) {
      setDetailModal({
        kind: 'project',
        loading: false,
        error: extractApiError(err, 'Could not load project details.'),
        data: null,
      });
    }
  };

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              Workspace
            </h1>
            {user?.role && <Badge variant="neutral">{role}</Badge>}
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            {canManage
              ? 'Manage teams, project schedules, assignments, and live task progress.'
              : 'View your assigned teams, project milestones, and workspace activity.'}
          </p>
        </div>

        {(dataState.error || feedback.message) && (
          <div
            role={feedback.type === 'success' ? 'status' : 'alert'}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertCircle className="size-4 shrink-0" />
            )}
            <span>{feedback.message || dataState.error}</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-zinc-200 bg-white shadow-xs">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                <Users className="size-4 text-zinc-700" aria-hidden="true" />
                Teams ({teams.length})
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Team leaders, membership, and linked projects
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {canManage && (
                <form
                  noValidate
                  onSubmit={teamForm.handleSubmit(handleSubmitTeam)}
                  className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                >
                  <div className="flex items-center justify-between">
                    <Label htmlFor="team-name" className="text-xs font-medium text-zinc-700">
                      {editingTeam ? `Edit Team: ${editingTeam.name}` : 'New Team'}
                    </Label>
                    {editingTeam && (
                      <button
                        type="button"
                        onClick={cancelEditTeam}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900"
                      >
                        <X className="size-3" />
                        Cancel
                      </button>
                    )}
                  </div>

                  <div>
                    <Input
                      id="team-name"
                      type="text"
                      placeholder="e.g., Platform Engineering"
                      aria-invalid={Boolean(teamForm.formState.errors.name)}
                      className="h-9 border-zinc-300 bg-white text-xs"
                      {...teamForm.register('name')}
                    />
                    <FieldError message={teamForm.formState.errors.name?.message} />
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <Input
                        type="text"
                        placeholder="Description (optional)"
                        className="h-9 border-zinc-300 bg-white text-xs"
                        {...teamForm.register('description')}
                      />
                      <FieldError message={teamForm.formState.errors.description?.message} />
                    </div>
                    <select
                      aria-label="Team Leader"
                      className={selectClassName}
                      {...teamForm.register('lead')}
                    >
                      <option value="">Assign Team Leader (optional)...</option>
                      {directory.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={teamForm.formState.isSubmitting || Boolean(busyKey)}
                      className="h-8 gap-1 bg-zinc-900 px-3 text-xs text-white hover:bg-zinc-800"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      {editingTeam ? 'Save Team' : 'Create Team'}
                    </Button>
                  </div>
                </form>
              )}

              {loading ? (
                <div className="space-y-2.5">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-16 animate-pulse rounded-lg bg-zinc-100" />
                  ))}
                </div>
              ) : teams.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No teams found.
                </p>
              ) : (
                <ul className="space-y-3">
                  {teams.map((team) => {
                    const memberIds = new Set(team.members.map((m) => m.id));
                    const leadName =
                      team.lead && typeof team.lead === 'object' ? team.lead.fullName : '';
                    const isConfirmingDelete = confirmDeleteKey === `team:${team.id}`;

                    return (
                      <li
                        key={team.id}
                        className="rounded-lg border border-zinc-200 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-zinc-900">{team.name}</p>
                              <Badge variant="outline" className="text-[10px]">
                                {team.members.length} members
                              </Badge>
                            </div>
                            {leadName && (
                              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700">
                                <Crown className="size-3 text-amber-600" aria-hidden="true" />
                                Lead: {leadName}
                              </p>
                            )}
                            {team.description && (
                              <p className="mt-0.5 text-zinc-500">{team.description}</p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void openTeamDetails(team.id)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                            >
                              <Eye className="size-3" />
                              Details
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => startEditTeam(team)}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                              >
                                <Pencil className="size-3" />
                                Edit
                              </button>
                            )}
                            {isAdmin &&
                              (isConfirmingDelete ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyKey === `del-team-${team.id}`}
                                    onClick={() => void handleDeleteTeam(team)}
                                    className="rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-medium text-white"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey('')}
                                    className="rounded px-1 text-[11px] text-zinc-500"
                                  >
                                    No
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(`team:${team.id}`)}
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="size-3" />
                                </button>
                              ))}
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {team.members.map((m) => (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-800"
                            >
                              {m.fullName || m.id}
                              {canManage && (
                                <button
                                  type="button"
                                  disabled={busyKey === `rm-${team.id}-${m.id}`}
                                  onClick={() => void handleRemoveMember(team.id, m.id)}
                                  aria-label={`Remove ${m.fullName} from ${team.name}`}
                                  className="text-zinc-400 hover:text-rose-600"
                                >
                                  <UserMinus className="size-3" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>

                        {canManage && directory.length > 0 && (
                          <div className="mt-3 flex gap-2 border-t border-zinc-100 pt-2.5">
                            <select
                              aria-label={`Add member to ${team.name}`}
                              value={memberDrafts[team.id] || ''}
                              onChange={(e) =>
                                setMemberDrafts((prev) => ({
                                  ...prev,
                                  [team.id]: e.target.value,
                                }))
                              }
                              className="h-8 flex-1 rounded-md border border-zinc-300 bg-white px-2 text-xs text-zinc-800"
                            >
                              <option value="">Select member to add...</option>
                              {directory.map((u) => {
                                const alreadyAdded = memberIds.has(u.id);
                                return (
                                  <option key={u.id} value={u.id} disabled={alreadyAdded}>
                                    {u.fullName} ({u.role})
                                    {alreadyAdded ? ' — Already in team' : ''}
                                  </option>
                                );
                              })}
                            </select>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!memberDrafts[team.id] || busyKey === `add-${team.id}`}
                              onClick={() => void handleAddMember(team.id)}
                              className="h-8 gap-1 border-zinc-300 px-2.5 text-xs text-zinc-800"
                            >
                              <UserPlus className="size-3" aria-hidden="true" />
                              Add
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-zinc-200 bg-white shadow-xs">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                <FolderKanban className="size-4 text-zinc-700" aria-hidden="true" />
                Projects ({projects.length})
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Timelines, team ownership, and task completion progress
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {canManage && (
                <form
                  noValidate
                  onSubmit={projectForm.handleSubmit(handleSubmitProject)}
                  className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                >
                  <div className="flex items-center justify-between">
                    <Label htmlFor="project-name" className="text-xs font-medium text-zinc-700">
                      {editingProject
                        ? `Edit Project: ${editingProject.name}`
                        : 'New Project'}
                    </Label>
                    {editingProject && (
                      <button
                        type="button"
                        onClick={cancelEditProject}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900"
                      >
                        <X className="size-3" />
                        Cancel
                      </button>
                    )}
                  </div>

                  <div>
                    <Input
                      id="project-name"
                      type="text"
                      placeholder="e.g., Q4 Security Rollout"
                      aria-invalid={Boolean(projectForm.formState.errors.name)}
                      className="h-9 border-zinc-300 bg-white text-xs"
                      {...projectForm.register('name')}
                    />
                    <FieldError message={projectForm.formState.errors.name?.message} />
                  </div>

                  <Input
                    type="text"
                    placeholder="Description (optional)"
                    className="h-8 border-zinc-300 bg-white text-xs"
                    {...projectForm.register('description')}
                  />

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="project-start" className="text-[11px] text-zinc-600">
                        Start Date
                      </Label>
                      <Input
                        id="project-start"
                        type="date"
                        className="mt-1 h-8 border-zinc-300 bg-white text-xs"
                        {...projectForm.register('startDate')}
                      />
                      <FieldError message={projectForm.formState.errors.startDate?.message} />
                    </div>
                    <div>
                      <Label htmlFor="project-end" className="text-[11px] text-zinc-600">
                        End Date
                      </Label>
                      <Input
                        id="project-end"
                        type="date"
                        className="mt-1 h-8 border-zinc-300 bg-white text-xs"
                        {...projectForm.register('endDate')}
                      />
                      <FieldError message={projectForm.formState.errors.endDate?.message} />
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3">
                    <select
                      aria-label="Project status"
                      className={selectClassName}
                      {...projectForm.register('status')}
                    >
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Assign team to project"
                      className={selectClassName}
                      {...projectForm.register('team')}
                    >
                      <option value="">Assign team...</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>

                    {isAdmin && (
                      <select
                        aria-label="Project Manager"
                        className={selectClassName}
                        {...projectForm.register('managerId')}
                      >
                        <option value="">Project manager...</option>
                        {managerCandidates.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName} ({m.role})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <Button
                    type="submit"
                    size="sm"
                    disabled={projectForm.formState.isSubmitting || Boolean(busyKey)}
                    className="h-8 gap-1 bg-zinc-900 px-3 text-xs text-white hover:bg-zinc-800"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    {editingProject ? 'Save Project' : 'Create Project'}
                  </Button>
                </form>
              )}

              {loading ? (
                <div className="space-y-2.5">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-16 animate-pulse rounded-lg bg-zinc-100" />
                  ))}
                </div>
              ) : projects.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No projects found.
                </p>
              ) : (
                <ul className="space-y-3">
                  {projects.map((project) => {
                    const stats = project.taskStats || {
                      total: 0,
                      completed: 0,
                      progressPercent: project.status === 'Completed' ? 100 : 0,
                    };
                    const isConfirmingDelete = confirmDeleteKey === `proj:${project.id}`;

                    return (
                      <li
                        key={project.id}
                        className="space-y-2.5 rounded-lg border border-zinc-200 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-zinc-900">{project.name}</p>
                              <Badge
                                variant={PROJECT_STATUS_VARIANTS[project.status] || 'outline'}
                              >
                                {project.status}
                              </Badge>
                            </div>
                            {project.description && (
                              <p className="mt-0.5 text-zinc-500">{project.description}</p>
                            )}
                            <p className="mt-1 text-zinc-500">
                              {project.team?.name ? `Team: ${project.team.name} • ` : ''}
                              {project.manager?.fullName
                                ? `PM: ${project.manager.fullName} • `
                                : ''}
                              {project.members.length} assigned
                            </p>
                            {(project.startDate || project.endDate) && (
                              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-zinc-500">
                                <Calendar className="size-3" />
                                {project.startDate || 'TBD'} &rarr; {project.endDate || 'TBD'}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openProjectDetails(project.id)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                            >
                              <Eye className="size-3" />
                              Details
                            </button>
                            {canManage && (
                              <>
                                <select
                                  aria-label={`Status for ${project.name}`}
                                  value={project.status}
                                  disabled={busyKey === `proj-${project.id}`}
                                  onChange={(e) =>
                                    void handleProjectStatusChange(project.id, e.target.value)
                                  }
                                  className="h-7 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-800"
                                >
                                  {PROJECT_STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => startEditProject(project)}
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                                >
                                  <Pencil className="size-3" />
                                </button>
                                {isConfirmingDelete ? (
                                  <span className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={busyKey === `del-proj-${project.id}`}
                                      onClick={() => void handleDeleteProject(project)}
                                      className="rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-medium text-white"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteKey('')}
                                      className="rounded px-1 text-[11px] text-zinc-500"
                                    >
                                      No
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(`proj:${project.id}`)}
                                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="size-3" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
                            <span>Task Progress</span>
                            <span>
                              {stats.completed}/{stats.total} completed ({stats.progressPercent}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-all"
                              style={{ width: `${stats.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <ActivityFeed />
      </div>

      {detailModal.kind && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="max-h-[85vh] w-full max-w-lg overflow-y-auto border-zinc-200 bg-white shadow-xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-zinc-100 pb-3">
              <CardTitle className="text-base font-semibold text-zinc-900">
                {detailModal.kind === 'team' ? 'Team Details' : 'Project Details'}
              </CardTitle>
              <button
                type="button"
                onClick={() =>
                  setDetailModal({ kind: '', loading: false, error: '', data: null })
                }
                aria-label="Close details modal"
                className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="size-4" />
              </button>
            </CardHeader>
            <CardContent className="space-y-4 pt-4 text-xs">
              {detailModal.loading ? (
                <p className="text-zinc-500">Loading details...</p>
              ) : detailModal.error ? (
                <p className="text-rose-600">{detailModal.error}</p>
              ) : detailModal.kind === 'team' && detailModal.data ? (
                <>
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">
                      {detailModal.data.name}
                    </p>
                    {detailModal.data.description && (
                      <p className="mt-1 text-zinc-600">{detailModal.data.description}</p>
                    )}
                    {detailModal.data.lead?.fullName && (
                      <p className="mt-2 font-medium text-zinc-800">
                        Team Leader: {detailModal.data.lead.fullName}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1.5 font-semibold text-zinc-700">
                      Members ({detailModal.data.members?.length || 0})
                    </p>
                    <ul className="space-y-1.5">
                      {(detailModal.data.members || []).map((m) => (
                        <li
                          key={m.id}
                          className="flex items-center justify-between rounded border border-zinc-200 px-2.5 py-1.5"
                        >
                          <span>
                            <span className="font-medium text-zinc-900">{m.fullName}</span>{' '}
                            <span className="text-zinc-500">({m.email})</span>
                          </span>
                          <Badge variant="outline">{m.role}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-1.5 font-semibold text-zinc-700">
                      Linked Projects ({detailModal.data.projects?.length || 0})
                    </p>
                    {(detailModal.data.projects || []).length === 0 ? (
                      <p className="text-zinc-500">No projects assigned to this team yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {detailModal.data.projects.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between rounded border border-zinc-200 px-2.5 py-1.5"
                          >
                            <span className="font-medium text-zinc-900">{p.name}</span>
                            <Badge variant={PROJECT_STATUS_VARIANTS[p.status] || 'outline'}>
                              {p.status}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : detailModal.kind === 'project' && detailModal.data ? (
                <>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-zinc-900">
                        {detailModal.data.name}
                      </p>
                      <Badge
                        variant={
                          PROJECT_STATUS_VARIANTS[detailModal.data.status] || 'outline'
                        }
                      >
                        {detailModal.data.status}
                      </Badge>
                    </div>
                    {detailModal.data.description && (
                      <p className="mt-1 text-zinc-600">{detailModal.data.description}</p>
                    )}
                    <p className="mt-2 text-zinc-600">
                      Schedule: {detailModal.data.startDate || 'TBD'} &rarr;{' '}
                      {detailModal.data.endDate || 'TBD'}
                    </p>
                    {detailModal.data.manager?.fullName && (
                      <p className="mt-1 text-zinc-700">
                        Project Manager: {detailModal.data.manager.fullName}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1.5 font-semibold text-zinc-700">
                      Tasks ({detailModal.data.tasks?.length || 0}) &bull;{' '}
                      {detailModal.data.taskStats?.progressPercent || 0}% complete
                    </p>
                    {(detailModal.data.tasks || []).length === 0 ? (
                      <p className="text-zinc-500">No tasks linked to this project yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {detailModal.data.tasks.map((t) => (
                          <li
                            key={t.id}
                            className="flex items-center justify-between rounded border border-zinc-200 px-2.5 py-1.5"
                          >
                            <span className="truncate font-medium text-zinc-900">
                              {t.title}
                            </span>
                            <Badge variant="outline">{t.status}</Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  );
}
