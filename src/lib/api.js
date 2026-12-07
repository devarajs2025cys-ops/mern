import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 8000,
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

export async function fetchTasks() {
  const response = await apiClient.get('/tasks');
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

export async function deleteTask(id) {
  const response = await apiClient.delete(`/tasks/${id}`);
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

export async function fetchUsers() {
  const response = await apiClient.get('/users');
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
