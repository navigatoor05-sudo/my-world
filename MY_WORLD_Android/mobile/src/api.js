const API_URL_KEY = 'myworld_server_url';
const TOKEN_KEY = 'myworld_session_token';

export const getApiBaseUrl = () => (localStorage.getItem(API_URL_KEY) || '').trim().replace(/\/$/, '');
export const setApiBaseUrl = (url) => localStorage.setItem(API_URL_KEY, String(url || '').trim().replace(/\/$/, ''));
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export async function request(path, options = {}) {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) throw new Error('Сначала укажи IP-адрес или URL сервера в настройках.');
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  } catch {
    throw new Error('Не удалось подключиться к серверу. Проверь адрес и интернет-соединение.');
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Ошибка сервера (${response.status})`);
  return payload;
}

export const api = {
  guest: () => request('/auth/guest', { method: 'POST', body: '{}' }),
  worlds: () => request('/worlds'),
  createWorld: (data) => request('/worlds', { method: 'POST', body: JSON.stringify(data) }),
  world: (id) => request(`/worlds/${id}`),
  createCharacter: (id, data) => request(`/worlds/${id}/characters`, { method: 'POST', body: JSON.stringify(data) }),
  interact: (id, text) => request(`/worlds/${id}/interact`, { method: 'POST', body: JSON.stringify({ text }) }),
  saveAi: (id, data) => request(`/worlds/${id}/ai-config`, { method: 'PUT', body: JSON.stringify(data) })
};
