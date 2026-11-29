import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'https://jsonplaceholder.typicode.com',
  timeout: 8000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export async function fetchMockTodos(limit = 6) {
  const response = await apiClient.get('/todos', {
    params: { _limit: limit },
  });
  return response.data;
}

export async function fetchMockUsers(limit = 5) {
  const response = await apiClient.get('/users', {
    params: { _limit: limit },
  });
  return response.data;
}

export async function toggleMockTodo(id, completed) {
  const response = await apiClient.patch(`/todos/${id}`, { completed });
  return response.data;
}

export async function createMockTodo(payload) {
  const response = await apiClient.post('/todos', payload);
  return response.data;
}
