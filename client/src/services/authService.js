import api, { setCsrfToken } from './api';

export async function registerUser({ name, email, password }) {
  const response = await api.post('/auth/register', { name, email, password });
  return response.data.data;
}

export async function loginUser({ email, password }) {
  const response = await api.post('/auth/login', { email, password });
  return response.data.data;
}

export async function logoutUser() {
  await api.post('/auth/logout');
  setCsrfToken(null);
}

export async function fetchCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data.data;
}
