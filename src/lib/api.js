import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractApiError(error, fallback = 'Request failed') {
  return error?.response?.data?.message || error?.message || fallback;
}

export async function fetchHealth() {
  const response = await apiClient.get('/health');
  return response.data;
}

export async function summarizeTask(prompt) {
  const response = await apiClient.post('/ai', { prompt });
  return response.data.response;
}

export async function fetchTasks(params = {}) {
  const response = await apiClient.get('/tasks', { params });
  return response.data;
}

export async function getTaskById(id) {
  const response = await apiClient.get(`/tasks/${id}`);
  return response.data;
}

export async function createTask(payload) {
  const response = await apiClient.post('/tasks', payload);
  return response.data;
}

export async function updateTask(id, payload) {
  const response = await apiClient.put(`/tasks/${id}`, payload);
  return response.data;
}

export async function toggleTaskStatus(id, completed) {
  const response = await apiClient.patch(`/tasks/${id}`, { completed });
  return response.data;
}

export async function updateTaskProgress(id, status) {
  const response = await apiClient.patch(`/tasks/${id}`, { status });
  return response.data;
}

export async function addTaskComment(taskId, text) {
  const response = await apiClient.post(`/tasks/${taskId}/comments`, { text });
  return response.data;
}

export async function uploadFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await apiClient.post('/uploads', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  });
  return response.data.file;
}

export async function uploadTaskReport(taskId, file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await apiClient.post(`/tasks/${taskId}/report`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  });
  return response.data.task;
}

export async function deleteTaskReport(taskId) {
  const response = await apiClient.delete(`/tasks/${taskId}/report`);
  return response.data.task;
}

export async function deleteTask(id) {
  const response = await apiClient.delete(`/tasks/${id}`);
  return response.data;
}

export async function fetchUsers(params = {}) {
  const response = await apiClient.get('/users', { params });
  return response.data;
}

export async function fetchEmployees() {
  const response = await apiClient.get('/users/employees');
  return response.data;
}

export async function createUser(payload) {
  const response = await apiClient.post('/users', payload);
  return response.data;
}

export async function updateUser(id, payload) {
  const response = await apiClient.put(`/users/${id}`, payload);
  return response.data;
}

export async function updateUserStatus(id, isActive) {
  const response = await apiClient.patch(`/users/${id}/status`, { isActive });
  return response.data;
}

export async function deleteUser(id) {
  const response = await apiClient.delete(`/users/${id}`);
  return response.data;
}

export async function registerUser(payload) {
  const response = await apiClient.post('/auth/register', payload);
  return response.data;
}

export async function loginUser(payload) {
  const response = await apiClient.post('/auth/login', payload);
  return response.data;
}

export async function logoutUser() {
  const response = await apiClient.post('/auth/logout');
  return response.data;
}

export async function fetchMe() {
  const response = await apiClient.get('/auth/me');
  return response.data;
}

export async function fetchSocketToken() {
  const response = await apiClient.get('/auth/socket-token');
  return response.data;
}

export async function updateUserProfile(payload) {
  const response = await apiClient.put('/auth/profile', payload);
  return response.data;
}

export async function uploadProfileImage(file) {
  const formData = new FormData();
  formData.append('image', file);
  const response = await apiClient.post('/auth/profile/image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

export async function deleteProfileImage() {
  const response = await apiClient.delete('/auth/profile/image');
  return response.data;
}

export async function fetchActivities(params = {}) {
  const response = await apiClient.get('/activities', { params });
  return response.data;
}

export async function fetchNotifications(params = {}) {
  const response = await apiClient.get('/activities/notifications', { params });
  return response.data;
}

export async function markNotificationRead(id) {
  const response = await apiClient.patch(`/activities/notifications/${id}/read`);
  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await apiClient.patch('/activities/notifications/read-all');
  return response.data;
}

export async function fetchTeams() {
  const response = await apiClient.get('/teams');
  return response.data;
}

export async function fetchTeamById(id) {
  const response = await apiClient.get(`/teams/${id}`);
  return response.data;
}

export async function createTeam(payload) {
  const response = await apiClient.post('/teams', payload);
  return response.data;
}

export async function updateTeam(id, payload) {
  const response = await apiClient.put(`/teams/${id}`, payload);
  return response.data;
}

export async function deleteTeam(id) {
  const response = await apiClient.delete(`/teams/${id}`);
  return response.data;
}

export async function addTeamMember(teamId, userId) {
  const response = await apiClient.post(`/teams/${teamId}/members`, { userId });
  return response.data;
}

export async function removeTeamMember(teamId, userId) {
  const response = await apiClient.delete(`/teams/${teamId}/members/${userId}`);
  return response.data;
}

export async function fetchProjects() {
  const response = await apiClient.get('/projects');
  return response.data;
}

export async function fetchProjectById(id) {
  const response = await apiClient.get(`/projects/${id}`);
  return response.data;
}

export async function createProject(payload) {
  const response = await apiClient.post('/projects', payload);
  return response.data;
}

export async function updateProject(id, payload) {
  const response = await apiClient.put(`/projects/${id}`, payload);
  return response.data;
}

export async function deleteProject(id) {
  const response = await apiClient.delete(`/projects/${id}`);
  return response.data;
}

export async function fetchDashboardSummary() {
  const response = await apiClient.get('/dashboard/summary');
  return response.data;
}
