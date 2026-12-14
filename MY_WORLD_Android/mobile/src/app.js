import { api, getApiBaseUrl, setApiBaseUrl, getToken, setToken } from './api.js';

const $ = (id) => document.getElementById(id);
const state = { worldId: null, world: null, worlds: [] };
const views = ['worldsView', 'worldView', 'settingsView'];

function showView(id) {
  views.forEach((view) => $(view).classList.toggle('hidden', view !== id));
  $('bottomNav').classList.toggle('hidden', id === 'worldView');
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.nav === (id === 'settingsView' ? 'settings' : 'worlds')));
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 2800);
}
function status(id, message, error = false) {
  $(id).textContent = message;
  $(id).classList.toggle('error', error);
}
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function dateLabel(iso) {
  if (!iso) return 'Недавно';
  return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

async function ensureSession() {
  if (getToken()) {
    try { await api.worlds(); return; }
    catch (error) {
      if (!/авторизац|401/i.test(error.message)) throw error;
      setToken(null);
    }
  }
  const result = await api.guest();
  setToken(result.token);
}

async function loadWorlds() {
  const data = await api.worlds();
  state.worlds = data.worlds || [];
  $('worldList').innerHTML = state.worlds.map((w) => `
    <button class="world-card" data-world="${w.id}">
      <div class="world-card-top"><span class="world-symbol">✧</span><span class="world-count">${w.character_count || 0} жителей</span></div>
      <h2>${escapeHtml(w.name)}</h2><p>${escapeHtml(w.description || 'История ещё не началась.')}</p>
      <div class="world-card-bottom"><span>${escapeHtml(w.genre || 'Авторский мир')}</span><span>Открыть →</span></div>
    </button>`).join('');
  $('emptyWorlds').classList.toggle('hidden', state.worlds.length > 0);
  document.querySelectorAll('[data-world]').forEach((b) => b.addEventListener('click', () => openWorld(b.dataset.world)));
}

async function openWorld(id) {
  const data = await api.world(id);
  state.worldId = id;
  state.world = data;
  const w = data.world;
  $('worldTitle').textContent = w.name;
  $('worldDescription').textContent = w.description || '';
  $('worldGenre').textContent = `${w.genre || 'WORLD'} · ${w.setting || 'CUSTOM SETTING'}`;
  $('worldDate').textContent = `Игровая дата: ${w.game_date || 'не установлена'}`;
  renderEvents(data.events || []);
  renderCharacters(data.characters || []);
  renderEvents(data.events || [], 'historyList');
  if (data.aiConfig) {
    $('aiBaseUrl').value = data.aiConfig.base_url || '';
    $('aiModel').value = data.aiConfig.model || '';
    $('aiPrompt').value = data.aiConfig.system_prompt || '';
  } else {
    $('aiBaseUrl').value = ''; $('aiModel').value = ''; $('aiPrompt').value = '';
  }
  showTab('overview');
  showView('worldView');
}

function renderEvents(events, target = 'eventList') {
  $(target).innerHTML = events.length ? events.map((e) => `<article class="event-card"><div class="event-meta">${escapeHtml(dateLabel(e.created_at))} · ${escapeHtml(e.event_type || 'Событие')}</div><p>${escapeHtml(e.description || e.content || '')}</p></article>`).join('') : '<div class="empty-inline">Событий пока нет.</div>';
}
function renderCharacters(characters) {
  $('characterList').innerHTML = characters.length ? characters.map((c) => `<article class="character-card"><div class="avatar">${escapeHtml((c.name || '?').slice(0, 1).toUpperCase())}</div><div class="character-main"><strong>${escapeHtml(c.name)}</strong><span>${escapeHtml(c.age ? `${c.age} лет` : 'Возраст не указан')} · ${escapeHtml(c.occupation || 'Без профессии')}</span><div class="need-row"><span>Голод</span><div class="meter"><i style="width:${Math.max(0, Math.min(100, c.hunger ?? 20))}%"></i></div><span>${Math.round(c.hunger ?? 20)}</span></div></div></article>`).join('') : '<div class="empty-inline">В этом мире пока нет персонажей.</div>';
}
function showTab(tab) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  ['overview', 'characters', 'history', 'settings'].forEach((name) => $(`tab${name[0].toUpperCase()}${name.slice(1)}`).classList.toggle('hidden', name !== tab));
}

$('newWorldButton').addEventListener('click', async () => {
  const name = prompt('Название нового мира:');
  if (!name?.trim()) return;
  const description = prompt('Краткое описание мира (необязательно):') || '';
  const genre = prompt('Жанр (например, современность, фэнтези, хоррор):') || 'Авторский';
  try { const result = await api.createWorld({ name: name.trim(), description, genre }); await loadWorlds(); await openWorld(result.world.id); }
  catch (error) { toast(error.message); }
});
$('backToWorlds').addEventListener('click', () => showView('worldsView'));
$('newCharacterButton').addEventListener('click', async () => {
  const name = prompt('Имя персонажа:');
  if (!name?.trim()) return;
  const ageText = prompt('Возраст (можно оставить пустым):') || '';
  const occupation = prompt('Профессия или занятие:') || '';
  const personality = prompt('Кратко опиши характер:') || '';
  try { await api.createCharacter(state.worldId, { name: name.trim(), age: ageText ? Number(ageText) : null, occupation, personality }); await openWorld(state.worldId); }
  catch (error) { toast(error.message); }
});
$('sendEventButton').addEventListener('click', async () => {
  const text = $('eventInput').value.trim();
  if (!text) return;
  $('sendEventButton').disabled = true;
  status('eventStatus', 'Мир реагирует…');
  try { const result = await api.interact(state.worldId, text); $('eventInput').value = ''; status('eventStatus', 'Событие сохранено.'); await openWorld(state.worldId); if (result.reply) toast('Получен ответ мира.'); }
  catch (error) { status('eventStatus', error.message, true); }
  finally { $('sendEventButton').disabled = false; }
});
$('saveAiButton').addEventListener('click', async () => {
  const data = { baseUrl: $('aiBaseUrl').value.trim(), model: $('aiModel').value.trim(), apiKey: $('aiKey').value, systemPrompt: $('aiPrompt').value };
  try { await api.saveAi(state.worldId, data); $('aiKey').value = ''; status('aiStatus', 'Настройки сохранены. Ключ зашифрован на сервере.'); }
  catch (error) { status('aiStatus', error.message, true); }
});

$('settingsButton').addEventListener('click', () => {
  $('serverUrlInput').value = getApiBaseUrl();
  showView('settingsView');
});
$('settingsBack').addEventListener('click', () => showView('worldsView'));
$('connectServerButton').addEventListener('click', async () => {
  const url = $('serverUrlInput').value.trim().replace(/\/$/, '');
  if (!/^https?:\/\//i.test(url)) return status('serverStatus', 'Введи полный адрес, начинающийся с http:// или https://', true);
  const previousUrl = getApiBaseUrl();
  setApiBaseUrl(url);
  if (previousUrl !== url) setToken(null);
  $('connectServerButton').disabled = true;
  status('serverStatus', 'Проверяем сервер и создаём анонимную сессию…');
  try {
    await ensureSession();
    await loadWorlds();
    status('serverStatus', 'Подключение успешно. Аккаунт создавать не нужно.');
    showView('worldsView');
  } catch (error) {
    status('serverStatus', error.message, true);
  } finally { $('connectServerButton').disabled = false; }
});
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.nav === 'settings') { $('serverUrlInput').value = getApiBaseUrl(); showView('settingsView'); }
  else showView('worldsView');
}));
$('themeSelect').addEventListener('change', (e) => { document.documentElement.dataset.theme = e.target.value; localStorage.setItem('myworld_theme', e.target.value); });

const savedTheme = localStorage.getItem('myworld_theme');
if (savedTheme) { document.documentElement.dataset.theme = savedTheme; $('themeSelect').value = savedTheme; }
$('serverUrlInput').value = getApiBaseUrl();
showView('worldsView');
if (getApiBaseUrl()) {
  ensureSession().then(loadWorlds).catch((error) => {
    status('serverStatus', error.message, true);
    $('serverUrlInput').value = getApiBaseUrl();
    showView('settingsView');
  });
} else {
  $('emptyWorlds').classList.remove('hidden');
  $('emptyWorlds').querySelector('p').textContent = 'Сначала укажи адрес сервера в настройках, затем создай первый мир.';
}
