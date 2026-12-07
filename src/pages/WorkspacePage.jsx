import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { FolderKanban, Plus, UserMinus, UserPlus, Users } from 'lucide-react';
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
  extractApiError,
  fetchEmployees,
  fetchProjects,
  fetchTeams,
  fetchUsers,
  removeTeamMember,
  updateProject,
} from '@/lib/api';

const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed'];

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
  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectTeamId, setProjectTeamId] = useState('');
  const [memberDrafts, setMemberDrafts] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [actionError, setActionError] = useState('');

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
  }, [activeOwnerKey, authLoading, isAuthenticated, isAdmin, isManager]);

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

    const unsubs = [
      subscribe('team:created', upsertTeam),
      subscribe('team:updated', upsertTeam),
      subscribe('project:created', upsertProject),
      subscribe('project:updated', upsertProject),
    ];
    return () => unsubs.forEach((off) => off());
  }, [activeOwnerKey, subscribe]);

  if (!authLoading && !isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const handleCreateTeam = async (event) => {
    event.preventDefault();
    if (!teamName.trim() || busyKey) return;
    setBusyKey('create-team');
    setActionError('');
    try {
      const created = await createTeam({
        name: teamName.trim(),
        description: teamDescription.trim(),
      });
      setTeamName('');
      setTeamDescription('');
      setDataState((prev) =>
        prev.ownerKey !== activeOwnerKey || prev.teams.some((t) => t.id === created.id)
          ? prev
          : { ...prev, teams: [created, ...prev.teams] }
      );
    } catch (err) {
      setActionError(extractApiError(err, 'Could not create team.'));
    } finally {
      setBusyKey('');
    }
  };

  const handleAddMember = async (teamId) => {
    const userId = memberDrafts[teamId];
    if (!userId || busyKey) return;
    setBusyKey(`add-${teamId}`);
    setActionError('');
    try {
      const updated = await addTeamMember(teamId, userId);
      setMemberDrafts((prev) => ({ ...prev, [teamId]: '' }));
      setDataState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t.id === updated.id ? updated : t)),
      }));
    } catch (err) {
      setActionError(extractApiError(err, 'Could not add team member.'));
    } finally {
      setBusyKey('');
    }
  };

  const handleRemoveMember = async (teamId, userId) => {
    if (!userId || busyKey) return;
    setBusyKey(`rm-${teamId}-${userId}`);
    setActionError('');
    try {
      const updated = await removeTeamMember(teamId, userId);
      setDataState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t.id === updated.id ? updated : t)),
      }));
    } catch (err) {
      setActionError(extractApiError(err, 'Could not remove team member.'));
    } finally {
      setBusyKey('');
    }
  };

  const handleCreateProject = async (event) => {
    event.preventDefault();
    if (!projectName.trim() || busyKey) return;
    setBusyKey('create-project');
    setActionError('');
    try {
      const created = await createProject({
        name: projectName.trim(),
        description: projectDescription.trim(),
        team: projectTeamId || null,
      });
      setProjectName('');
      setProjectDescription('');
      setProjectTeamId('');
      setDataState((prev) =>
        prev.ownerKey !== activeOwnerKey || prev.projects.some((p) => p.id === created.id)
          ? prev
          : { ...prev, projects: [created, ...prev.projects] }
      );
    } catch (err) {
      setActionError(extractApiError(err, 'Could not create project.'));
    } finally {
      setBusyKey('');
    }
  };

  const handleProjectStatusChange = async (projectId, status) => {
    if (busyKey) return;
    setBusyKey(`proj-${projectId}`);
    setActionError('');
    try {
      const updated = await updateProject(projectId, { status });
      setDataState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
      }));
    } catch (err) {
      setActionError(extractApiError(err, 'Could not update project status.'));
    } finally {
      setBusyKey('');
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
              ? 'Manage teams and projects with live Socket.IO notifications.'
              : 'View your assigned teams, projects, and live workspace activity.'}
          </p>
        </div>

        {(dataState.error || actionError) && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {actionError || dataState.error}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-zinc-200 bg-white shadow-xs">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                <Users className="size-4 text-zinc-700" aria-hidden="true" />
                Teams ({teams.length})
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Team membership and instant room notifications
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {canManage && (
                <form
                  onSubmit={handleCreateTeam}
                  className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                >
                  <Label htmlFor="team-name" className="text-xs font-medium text-zinc-700">
                    New Team
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="team-name"
                      type="text"
                      placeholder="e.g., Platform Engineering"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      required
                      className="h-9 border-zinc-300 bg-white text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === 'create-team'}
                      className="h-9 gap-1 bg-zinc-900 px-3 text-xs text-white hover:bg-zinc-800"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Create
                    </Button>
                  </div>
                  <Input
                    type="text"
                    placeholder="Description (optional)"
                    value={teamDescription}
                    onChange={(e) => setTeamDescription(e.target.value)}
                    className="h-8 border-zinc-300 bg-white text-xs"
                  />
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
                    const availableToAdd = directory.filter((u) => !memberIds.has(u.id));

                    return (
                      <li
                        key={team.id}
                        className="rounded-lg border border-zinc-200 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-zinc-900">{team.name}</p>
                            {team.description && (
                              <p className="mt-0.5 text-zinc-500">{team.description}</p>
                            )}
                          </div>
                          <Badge variant="outline" className="text-[10px]">
                            {team.members.length} members
                          </Badge>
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

                        {canManage && availableToAdd.length > 0 && (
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
                              {availableToAdd.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.fullName} ({u.role})
                                </option>
                              ))}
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
                Project status changes notify assigned team members live
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {canManage && (
                <form
                  onSubmit={handleCreateProject}
                  className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                >
                  <Label htmlFor="project-name" className="text-xs font-medium text-zinc-700">
                    New Project
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="project-name"
                      type="text"
                      placeholder="e.g., Q4 Security Rollout"
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      required
                      className="h-9 border-zinc-300 bg-white text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === 'create-project'}
                      className="h-9 gap-1 bg-zinc-900 px-3 text-xs text-white hover:bg-zinc-800"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Create
                    </Button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      type="text"
                      placeholder="Description (optional)"
                      value={projectDescription}
                      onChange={(e) => setProjectDescription(e.target.value)}
                      className="h-8 border-zinc-300 bg-white text-xs"
                    />
                    <select
                      aria-label="Assign team to project"
                      value={projectTeamId}
                      onChange={(e) => setProjectTeamId(e.target.value)}
                      className="h-8 rounded-md border border-zinc-300 bg-white px-2 text-xs text-zinc-800"
                    >
                      <option value="">Assign team (optional)...</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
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
                  {projects.map((project) => (
                    <li
                      key={project.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-zinc-900">{project.name}</p>
                        <p className="mt-0.5 text-zinc-500">
                          {project.team?.name
                            ? `Team: ${project.team.name} • `
                            : ''}
                          {project.members.length} assigned
                        </p>
                      </div>

                      {canManage ? (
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
                      ) : (
                        <Badge variant="outline">{project.status}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <ActivityFeed />
      </div>
    </main>
  );
}
