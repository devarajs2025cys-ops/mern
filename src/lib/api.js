import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'pulseworks_token';
export const USER_STORAGE_KEY = 'pulseworks_user';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 8000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export function extractApiError(error, fallback = 'Request failed') {
  return error?.response?.data?.message || error?.message || fallback;
}

export async function fetchHealth() {
  const response = await apiClient.get('/health');
  return response.data;
}

export async function fetchTasks() {
  const response = await apiClient.get('/tasks');
  return response.data;
}

export async function createTask(payload) {
  const response = await apiClient.post('/tasks', payload);
  return response.data;
}

export async function toggleTaskStatus(id, completed) {
  const response = await apiClient.patch(`/tasks/${id}`, { completed });
  return response.data;
}

export async function deleteTask(id) {
  const response = await apiClient.delete(`/tasks/${id}`);
  return response.data;
}

export async function fetchUsers() {
  const response = await apiClient.get('/auth/users');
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

export async function fetchMe() {
  const response = await apiClient.get('/auth/me');
  return response.data;
}

export async function updateUserProfile(payload) {
  const response = await apiClient.put('/auth/profile', payload);
  return response.data;
}
