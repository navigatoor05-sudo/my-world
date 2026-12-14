import { API_BASE_URL } from './config.js';

const TOKEN_KEY = 'myworld_session_token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export async function request(path, options = {}) {
  if (API_BASE_URL.includes('YOUR-WORKER')) throw new Error('Сначала укажи адрес API в src/config.js.');
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Ошибка сервера (${response.status})`);
  return payload;
}

export const api = {
  register: (email, password) => request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }),
  login: (email, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  worlds: () => request('/worlds'),
  createWorld: (data) => request('/worlds', { method: 'POST', body: JSON.stringify(data) }),
  world: (id) => request(`/worlds/${id}`),
  createCharacter: (id, data) => request(`/worlds/${id}/characters`, { method: 'POST', body: JSON.stringify(data) }),
  interact: (id, text) => request(`/worlds/${id}/interact`, { method: 'POST', body: JSON.stringify({ text }) }),
  saveAi: (id, data) => request(`/worlds/${id}/ai-config`, { method: 'PUT', body: JSON.stringify(data) })
};
