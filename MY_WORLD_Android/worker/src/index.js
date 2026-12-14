const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const corsHeaders = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'content-type,authorization' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...corsHeaders } });
const fail = (message, status = 400) => json({ error: message }, status);
const uid = () => crypto.randomUUID();
const enc = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function passwordHash(password, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/.{1,2}/g).map((x) => parseInt(x, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, material, 256);
  return { hash: b64(bits), salt: hex(salt) };
}
async function hmacKey(secret) { return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']); }
async function signToken(userId, env) {
  const payload = b64(enc.encode(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + Number(env.JWT_TTL_SECONDS || 2592000) })));
  const key = await hmacKey(env.JWT_SECRET);
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return `${payload}.${b64(signature)}`;
}
async function auth(request, env) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token || !env.JWT_SECRET) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  try {
    const key = await hmacKey(env.JWT_SECRET);
    const valid = await crypto.subtle.verify('HMAC', key, unb64(signature), enc.encode(payload));
    if (!valid) return null;
    const data = JSON.parse(new TextDecoder().decode(unb64(payload)));
    if (data.exp < Date.now() / 1000) return null;
    return data.sub;
  } catch { return null; }
}
async function body(request) { try { return await request.json(); } catch { return {}; } }
async function ownedWorld(env, worldId, userId) {
  return env.DB.prepare('SELECT * FROM worlds WHERE id = ? AND user_id = ?').bind(worldId, userId).first();
}
async function encryptionKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(env.AI_ENCRYPTION_SECRET));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function encryptSecret(value, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey(env);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(value));
  return { encrypted: b64(ciphertext), iv: b64(iv) };
}
async function decryptSecret(value, iv, env) {
  const key = await encryptionKey(env);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(value));
  return new TextDecoder().decode(clear);
}
async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (path === '/health' && request.method === 'GET') return json({ ok: true, service: 'my-world-api', version: '0.2.0' });

  // Anonymous installation session: no email, password, or registration screen.
  if (path === '/auth/guest' && request.method === 'POST') {
    const id = uid();
    const email = `guest-${id}@local.myworld.invalid`;
    const randomPassword = b64(crypto.getRandomValues(new Uint8Array(32)));
    const { hash, salt } = await passwordHash(randomPassword);
    await env.DB.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)')
      .bind(id, email, hash, salt).run();
    return json({ token: await signToken(id, env), user: { id, guest: true } }, 201);
  }

  if (path === '/auth/register' && request.method === 'POST') {
    const data = await body(request);
    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Укажи корректный email.');
    if (password.length < 10 || password.length > 200) return fail('Пароль должен содержать от 10 до 200 символов.');
    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (existing) return fail('Аккаунт с таким email уже существует.', 409);
    const { hash, salt } = await passwordHash(password);
    const id = uid();
    await env.DB.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)').bind(id, email, hash, salt).run();
    return json({ token: await signToken(id, env), user: { id, email } }, 201);
  }
  if (path === '/auth/login' && request.method === 'POST') {
    const data = await body(request);
    const email = String(data.email || '').trim().toLowerCase();
    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    if (!user) return fail('Неверный email или пароль.', 401);
    const candidate = await passwordHash(String(data.password || ''), user.password_salt);
    if (candidate.hash !== user.password_hash) return fail('Неверный email или пароль.', 401);
    return json({ token: await signToken(user.id, env), user: { id: user.id, email: user.email } });
  }

  const userId = await auth(request, env);
  if (!userId) return fail('Требуется авторизация.', 401);

  if (path === '/worlds' && request.method === 'GET') {
    const result = await env.DB.prepare(`SELECT w.*, (SELECT COUNT(*) FROM characters c WHERE c.world_id=w.id) AS character_count FROM worlds w WHERE user_id=? ORDER BY updated_at DESC`).bind(userId).all();
    return json({ worlds: result.results || [] });
  }
  if (path === '/worlds' && request.method === 'POST') {
    const data = await body(request);
    const name = String(data.name || '').trim();
    if (!name || name.length > 80) return fail('Название мира обязательно (до 80 символов).');
    const id = uid();
    await env.DB.prepare('INSERT INTO worlds (id,user_id,name,description,genre,setting,rules) VALUES (?,?,?,?,?,?,?)').bind(id, userId, name, String(data.description || '').slice(0, 3000), String(data.genre || '').slice(0, 80), String(data.setting || '').slice(0, 160), String(data.rules || '').slice(0, 12000)).run();
    await env.DB.prepare('INSERT INTO events (id,world_id,event_type,description,actor) VALUES (?,?,?,?,?)').bind(uid(), id, 'system', `Мир «${name}» создан.`, 'system').run();
    return json({ world: await env.DB.prepare('SELECT * FROM worlds WHERE id=?').bind(id).first() }, 201);
  }

  const portraitUpload = path.match(/^\/worlds\/([0-9a-f-]+)\/characters\/([0-9a-f-]+)\/portrait$/i);
  if (portraitUpload && request.method === 'POST') {
    const [, worldId, characterId] = portraitUpload;
    if (!await ownedWorld(env, worldId, userId)) return fail('Мир не найден.', 404);
    const character = await env.DB.prepare('SELECT id FROM characters WHERE id=? AND world_id=?').bind(characterId, worldId).first();
    if (!character) return fail('Персонаж не найден.', 404);
    const type = request.headers.get('content-type') || '';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) return fail('Поддерживаются JPEG, PNG и WebP.');
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 5 * 1024 * 1024) return fail('Максимальный размер портрета — 5 МБ.');
    const key = `${userId}/${worldId}/${characterId}/${uid()}`;
    await env.PORTRAITS.put(key, bytes, { httpMetadata: { contentType: type } });
    await env.DB.prepare('UPDATE characters SET portrait_key=? WHERE id=?').bind(key, characterId).run();
    return json({ ok: true });
  }
  const portraitGet = path.match(/^\/portraits\/(.+)$/);
  if (portraitGet && request.method === 'GET') {
    const key = decodeURIComponent(portraitGet[1]);
    if (!key.startsWith(`${userId}/`)) return fail('Нет доступа.', 403);
    const object = await env.PORTRAITS.get(key);
    if (!object) return fail('Изображение не найдено.', 404);
    return new Response(object.body, { headers: { ...corsHeaders, 'content-type': object.httpMetadata?.contentType || 'application/octet-stream', 'cache-control': 'private, max-age=3600' } });
  }

  const worldMatch = path.match(/^\/worlds\/([0-9a-f-]+)(?:\/(.*))?$/i);
  if (worldMatch) {
    const worldId = worldMatch[1];
    const action = worldMatch[2] || '';
    const world = await ownedWorld(env, worldId, userId);
    if (!world) return fail('Мир не найден.', 404);
    if (!action && request.method === 'GET') {
      const [characters, events, config] = await Promise.all([
        env.DB.prepare('SELECT * FROM characters WHERE world_id=? ORDER BY created_at').bind(worldId).all(),
        env.DB.prepare('SELECT * FROM events WHERE world_id=? ORDER BY created_at DESC LIMIT 60').bind(worldId).all(),
        env.DB.prepare('SELECT base_url,model,system_prompt,updated_at FROM ai_configs WHERE world_id=?').bind(worldId).first()
      ]);
      return json({ world, characters: characters.results || [], events: events.results || [], aiConfig: config || null });
    }
    if (action === 'characters' && request.method === 'POST') {
      const data = await body(request);
      const name = String(data.name || '').trim();
      if (!name || name.length > 80) return fail('Имя персонажа обязательно (до 80 символов).');
      const id = uid();
      await env.DB.prepare(`INSERT INTO characters (id,world_id,name,surname,age,gender,appearance,personality,biography,occupation,goals,location,activity) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, worldId, name, String(data.surname || ''), Number.isFinite(Number(data.age)) && data.age !== null && data.age !== '' ? Number(data.age) : null, String(data.gender || ''), String(data.appearance || ''), String(data.personality || ''), String(data.biography || ''), String(data.occupation || ''), String(data.goals || ''), String(data.location || ''), String(data.activity || '')).run();
      await env.DB.prepare('INSERT INTO events (id,world_id,event_type,description,actor) VALUES (?,?,?,?,?)').bind(uid(), worldId, 'character', `В мире появился персонаж: ${name}.`, 'system').run();
      return json({ character: await env.DB.prepare('SELECT * FROM characters WHERE id=?').bind(id).first() }, 201);
    }
    if (action === 'ai-config' && request.method === 'PUT') {
      const data = await body(request);
      const baseUrl = String(data.baseUrl || '').trim().replace(/\/$/, '');
      const model = String(data.model || '').trim();
      if (!/^https:\/\//i.test(baseUrl)) return fail('Base URL должен начинаться с https://');
      if (!model) return fail('Укажи название модели.');
      let encryptedKey, iv;
      if (data.apiKey) ({ encrypted: encryptedKey, iv } = await encryptSecret(String(data.apiKey), env));
      else {
        const old = await env.DB.prepare('SELECT encrypted_key,iv FROM ai_configs WHERE world_id=?').bind(worldId).first();
        if (!old) return fail('Для первой настройки нужен API-ключ.');
        encryptedKey = old.encrypted_key; iv = old.iv;
      }
      await env.DB.prepare(`INSERT INTO ai_configs (world_id,base_url,model,encrypted_key,iv,system_prompt,updated_at) VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(world_id) DO UPDATE SET base_url=excluded.base_url,model=excluded.model,encrypted_key=excluded.encrypted_key,iv=excluded.iv,system_prompt=excluded.system_prompt,updated_at=CURRENT_TIMESTAMP`).bind(worldId, baseUrl, model, encryptedKey, iv, String(data.systemPrompt || '').slice(0, 30000)).run();
      return json({ ok: true });
    }
    if (action === 'interact' && request.method === 'POST') {
      const data = await body(request);
      const text = String(data.text || '').trim();
      if (!text || text.length > 5000) return fail('Событие должно содержать от 1 до 5000 символов.');
      await env.DB.prepare('INSERT INTO events (id,world_id,event_type,description,actor) VALUES (?,?,?,?,?)').bind(uid(), worldId, 'god', text, 'Бог').run();
      const [config, characters, recent] = await Promise.all([
        env.DB.prepare('SELECT * FROM ai_configs WHERE world_id=?').bind(worldId).first(),
        env.DB.prepare('SELECT name,age,personality,occupation,mood,location,activity,hp,hunger,thirst,energy,social FROM characters WHERE world_id=? LIMIT 30').bind(worldId).all(),
        env.DB.prepare('SELECT event_type,description,created_at FROM events WHERE world_id=? ORDER BY created_at DESC LIMIT 12').bind(worldId).all()
      ]);
      if (!config) return json({ ok: true, reply: 'Событие записано. Подключи ИИ в настройках этого мира, чтобы получить реакции персонажей.' });
      try {
        const apiKey = await decryptSecret(config.encrypted_key, config.iv, env);
        const system = `${config.system_prompt || 'Ты рассказчик симулятора жизни MY WORLD. Соблюдай правила мира и индивидуальность персонажей.'}\n\nМИР: ${world.name}\nОПИСАНИЕ: ${world.description}\nПРАВИЛА: ${world.rules}\nПЕРСОНАЖИ: ${JSON.stringify(characters.results || [])}\nНЕДАВНИЕ СОБЫТИЯ: ${JSON.stringify(recent.results || [])}\nОтвечай по-русски. Не утверждай, что изменил базу данных или характеристики; только опиши правдоподобную реакцию.`;
        const response = await fetch(`${config.base_url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model: config.model, messages: [{ role: 'system', content: system }, { role: 'user', content: text }], temperature: 0.8 }) });
        if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
        const result = await response.json();
        const reply = String(result.choices?.[0]?.message?.content || 'ИИ не вернул текстовый ответ.').slice(0, 10000);
        await env.DB.prepare('INSERT INTO events (id,world_id,event_type,description,actor) VALUES (?,?,?,?,?)').bind(uid(), worldId, 'narration', reply, 'ИИ').run();
        await env.DB.prepare('UPDATE worlds SET updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(worldId).run();
        return json({ ok: true, reply });
      } catch (error) {
        return json({ ok: true, reply: 'Событие сохранено, но ИИ не ответил. Проверь API-настройки и баланс провайдера.', aiError: String(error.message || error) });
      }
    }
    if (action === 'characters' && request.method === 'GET') {
      const result = await env.DB.prepare('SELECT * FROM characters WHERE world_id=?').bind(worldId).all();
      return json({ characters: result.results || [] });
    }
  }

  return fail('Маршрут не найден.', 404);
}

async function scheduledTick(env) {
  const worlds = await env.DB.prepare('SELECT id,game_minutes,time_speed FROM worlds').all();
  for (const world of worlds.results || []) {
    const characters = await env.DB.prepare('SELECT id,hunger,thirst,energy,sleepiness,hygiene,social FROM characters WHERE world_id=?').bind(world.id).all();
    if (!characters.results?.length) continue;
    const elapsed = 15 * Math.max(1, Math.min(10, world.time_speed || 1));
    const updates = characters.results.map((c) => env.DB.prepare(`UPDATE characters SET hunger=MIN(100,hunger+?),thirst=MIN(100,thirst+?),energy=MAX(0,energy-?),sleepiness=MIN(100,sleepiness+?),hygiene=MAX(0,hygiene-?),social=MAX(0,social-?) WHERE id=?`).bind(elapsed * 0.025, elapsed * 0.04, elapsed * 0.008, elapsed * 0.02, elapsed * 0.004, elapsed * 0.003, c.id));
    updates.push(env.DB.prepare('UPDATE worlds SET game_minutes=game_minutes+?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(elapsed, world.id));
    await env.DB.batch(updates);
  }
}

export default {
  async fetch(request, env) {
    try { return await route(request, env); }
    catch (error) { return fail('Внутренняя ошибка сервера.', 500); }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(scheduledTick(env));
  }
};
