'use strict';

/*
 * MEME OCEAN — API de servidor
 * Requisitos: Node.js 18 ou superior.
 * Executar: node null.js
 *
 * O servidor também entrega index.html, então o jogo e a API ficam
 * na mesma origem. Os dados são gravados automaticamente em
 * meme-ocean-data.json (arquivo de dados gerado em tempo de execução).
 *
 * Esta é uma API de protótipo: IDs de jogador não são autenticação.
 * Antes de publicar para várias pessoas, adicione login real e banco de dados.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const WebSocket = require('ws');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, 'meme-ocean-data.json');
const MAX_BODY = 16 * 1024;
const MAX_PLAYERS = 5000;

const defaultData = () => ({ version: 1, players: {}, leaderboard: [] });
let database = loadDatabase();
const rateBuckets = new Map();

function loadDatabase() {
  try {
    if (!fs.existsSync(DATA_FILE)) return defaultData();
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.players) return defaultData();
    return { version: 1, players: parsed.players, leaderboard: [] };
  } catch (error) {
    console.error('[Meme Ocean] Não foi possível ler o arquivo de dados:', error.message);
    return defaultData();
  }
}

let saveTimer = null;
function saveDatabase() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const temporary = DATA_FILE + '.tmp';
    try {
      fs.writeFileSync(temporary, JSON.stringify(database, null, 2), 'utf8');
      fs.renameSync(temporary, DATA_FILE);
    } catch (error) {
      console.error('[Meme Ocean] Erro ao salvar:', error.message);
      try { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); } catch (_) {}
    }
  }, 120);
}

function send(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(body);
}

function sendText(res, status, text, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(text),
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(text);
}

function cleanId(value) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return /^[a-zA-Z0-9_-]{3,40}$/.test(id) ? id : null;
}

function cleanName(value) {
  if (typeof value !== 'string') return 'Capitão Maré';
  const name = value.trim().replace(/[<>]/g, '').slice(0, 22);
  return name || 'Capitão Maré';
}

function numberInRange(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function getProfile(id) {
  if (!database.players[id]) {
    if (Object.keys(database.players).length >= MAX_PLAYERS) {
      const oldest = Object.entries(database.players)
        .sort((a, b) => (a[1].updatedAt || 0) - (b[1].updatedAt || 0))[0];
      if (oldest) delete database.players[oldest[0]];
    }
    database.players[id] = {
      id,
      name: 'Capitão Maré',
      coins: 250,
      gems: 3,
      xp: 25,
      level: 1,
      finds: 0,
      islands: 1,
      memes: 1,
      updatedAt: Date.now(),
      createdAt: Date.now()
    };
    saveDatabase();
  }
  return database.players[id];
}

function publicProfile(profile) {
  return {
    id: profile.id,
    name: profile.name,
    coins: profile.coins,
    gems: profile.gems,
    xp: profile.xp,
    level: profile.level,
    finds: profile.finds,
    islands: profile.islands,
    memes: profile.memes,
    updatedAt: profile.updatedAt
  };
}

function rateLimit(req, res) {
  const address = (req.socket.remoteAddress || 'unknown').slice(0, 80);
  const now = Date.now();
  let entry = rateBuckets.get(address);
  if (!entry || now - entry.start > 60_000) {
    entry = { start: now, count: 0 };
    rateBuckets.set(address, entry);
  }
  entry.count += 1;
  if (entry.count > 180) {
    send(res, 429, { error: 'Muitas solicitações. Aguarde um pouco e tente novamente.' });
    return false;
  }
  if (rateBuckets.size > 2000) {
    for (const [key, value] of rateBuckets) {
      if (now - value.start > 120_000) rateBuckets.delete(key);
    }
  }
  return true;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (Buffer.byteLength(raw) > MAX_BODY) {
        reject(Object.assign(new Error('Corpo da solicitação muito grande.'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (_) { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function updateProfile(profile, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Envie um objeto JSON válido.'), { status: 400 });
  }

  // O servidor aceita apenas campos conhecidos e aplica limites.
  if (input.name !== undefined) profile.name = cleanName(input.name);
  if (input.coins !== undefined) profile.coins = numberInRange(input.coins, 0, 9_999_999, profile.coins);
  if (input.gems !== undefined) profile.gems = numberInRange(input.gems, 0, 99_999, profile.gems);
  if (input.xp !== undefined) profile.xp = numberInRange(input.xp, 0, 999_999, profile.xp);
  if (input.level !== undefined) profile.level = numberInRange(input.level, 1, 999, profile.level);
  if (input.finds !== undefined) profile.finds = numberInRange(input.finds, 0, 9_999_999, profile.finds);
  if (input.islands !== undefined) profile.islands = numberInRange(input.islands, 1, 999, profile.islands);
  if (input.memes !== undefined) profile.memes = numberInRange(input.memes, 1, 999, profile.memes);
  profile.updatedAt = Date.now();
  saveDatabase();
  return profile;
}

function leaderboard() {
  return Object.values(database.players)
    .sort((a, b) => (b.level - a.level) || (b.xp - a.xp) || (b.coins - a.coins))
    .slice(0, 10)
    .map((p, index) => ({
      position: index + 1,
      name: p.name,
      level: p.level,
      coins: p.coins
    }));
}

async function handleApi(req, res, url) {
  if (!rateLimit(req, res)) return;
  const parts = url.pathname.split('/').filter(Boolean);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return send(res, 200, {
      ok: true,
      game: 'Meme Ocean',
      apiVersion: '1.0.0',
      uptime: Math.floor(process.uptime()),
      players: Object.keys(database.players).length,
      serverTime: new Date().toISOString()
    });
  }

  if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
    return send(res, 200, { leaderboard: leaderboard() });
  }

  if (parts[0] === 'api' && parts[1] === 'profile' && parts.length === 3) {
    const id = cleanId(decodeURIComponent(parts[2]));
    if (!id) return send(res, 400, { error: 'ID de jogador inválido.' });

    if (req.method === 'GET') {
      const profile = getProfile(id);
      return send(res, 200, { profile: publicProfile(profile) });
    }

    if (req.method === 'PUT') {
      const input = await readJson(req);
      const profile = updateProfile(getProfile(id), input);
      return send(res, 200, { ok: true, profile: publicProfile(profile) });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/daily-reward') {
    const input = await readJson(req);
    const id = cleanId(input.playerId);
    if (!id) return send(res, 400, { error: 'ID de jogador inválido.' });
    const profile = getProfile(id);
    const today = new Date().toISOString().slice(0, 10);
    if (profile.lastDailyReward === today) {
      return send(res, 409, { error: 'A recompensa de hoje já foi resgatada.', profile: publicProfile(profile) });
    }
    profile.lastDailyReward = today;
    profile.coins = Math.min(9_999_999, profile.coins + 40);
    profile.updatedAt = Date.now();
    saveDatabase();
    return send(res, 200, {
      ok: true,
      message: 'Recompensa diária recebida.',
      reward: { coins: 40 },
      profile: publicProfile(profile)
    });
  }

  return send(res, 404, { error: 'Rota não encontrada.' });
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, url) {
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch (_) { return sendText(res, 400, 'URL inválida.'); }
  if (pathname === '/') pathname = '/index.html';

  // Nunca exponha arquivos internos, dados do jogador ou o próprio servidor.
  const segments = pathname.split('/').filter(Boolean);
  const privateNames = new Set([
    'null.js',
    'server.js',
    'meme-ocean-data.json',
    'meme-ocean-data.json.tmp',
    'node_modules',
    '.git'
  ]);
  if (segments.some(segment =>
    segment.startsWith('.') || privateNames.has(segment.toLowerCase())
  )) {
    return sendText(res, 404, 'Arquivo não encontrado.');
  }

  const filePath = path.resolve(ROOT, '.' + pathname);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, 'index.html')) {
    return sendText(res, 403, 'Acesso negado.');
  }
  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) return sendText(res, 404, 'Arquivo não encontrado.');
    const stream = fs.createReadStream(filePath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': path.basename(filePath) === 'index.html' ? 'no-cache' : 'public, max-age=3600'
    });
    stream.pipe(res);
    stream.on('error', () => {
      if (!res.headersSent) sendText(res, 500, 'Erro ao ler arquivo.');
      else res.destroy();
    });
  });
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://' + (req.headers.host || 'localhost')); }
  catch (_) { return sendText(res, 400, 'URL inválida.'); }

  if (url.pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, url);
    } catch (error) {
      if (!res.headersSent) {
        send(res, error.status || 500, {
          error: error.status ? error.message : 'Erro interno do servidor.'
        });
      }
      if (!error.status) console.error('[Meme Ocean API]', error);
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendText(res, 405, 'Método não permitido.');
  }
  serveStatic(req, res, url);
});


const wss = new WebSocket.Server({ server, path: '/multiplayer' });
const livePlayers = new Map();
const MAX_LIVE_PLAYERS = 10;
function broadcastPlayers() {
 const payload = JSON.stringify({ type: 'players', players: Array.from(livePlayers.values()) });
 for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(payload);
}
wss.on('connection', socket => {
 if (livePlayers.size >= MAX_LIVE_PLAYERS) { socket.close(1013, 'Sala cheia'); return; }
 const id = crypto.randomUUID();
 const player = { id, name: 'Capitão Maré', x: 0, z: 8 };
 livePlayers.set(id, player);
 socket.send(JSON.stringify({ type: 'welcome', id, maxPlayers: MAX_LIVE_PLAYERS }));
 broadcastPlayers();
 let lastUpdate = 0;
 socket.on('message', raw => {
  if (raw.length > 1024 || Date.now() - lastUpdate < 80) return;
  let data; try { data = JSON.parse(raw.toString()); } catch (_) { return; }
  if (!data || data.type !== 'move') return;
  const x = Number(data.x), z = Number(data.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  lastUpdate = Date.now();
  player.x = Math.max(-13.2, Math.min(13.2, x));
  player.z = Math.max(-11.5, Math.min(11.5, z));
  player.name = typeof data.name === 'string' ? data.name.replaceAll('<','').replaceAll('>','').trim().slice(0,22) || 'Capitão Maré' : player.name;
  broadcastPlayers();
 });
 socket.on('close', () => { livePlayers.delete(id); broadcastPlayers(); });
 socket.on('error', () => { livePlayers.delete(id); broadcastPlayers(); });
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('🌊 MEME OCEAN está no ar!');
  console.log('Jogo: http://localhost:' + PORT);
  console.log('API:  http://localhost:' + PORT + '/api/health');
  console.log('Placar: http://localhost:' + PORT + '/api/leaderboard');
  console.log('');
});

function shutdown() {
  console.log('\nSalvando dados e encerrando servidor...');
  clearTimeout(saveTimer);
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(database, null, 2), 'utf8');
  } catch (error) {
    console.error('Falha ao salvar dados:', error.message);
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
