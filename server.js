import express from 'express';
import http from 'http';
import './maps.js';
import './games.js';
import { createStore, reward, view, shop } from './progress.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { createClient } from '@supabase/supabase-js';

// Valeurs publiques du projet (visibles dans le navigateur par conception). La sécurité repose sur les règles RLS.
const env = name => process.env[name]?.trim() || '';
const url = /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(env('SUPABASE_URL')) ? env('SUPABASE_URL') : 'https://ioaexjlbmgmbbgzgbydm.supabase.co';
const key = env('SUPABASE_ANON_KEY').startsWith('sb_publishable_') ? env('SUPABASE_ANON_KEY') : 'sb_publishable_3Ac99wKUxygEqvxSxtfzzA_q2YeUG_J';
const { TURN_URL, TURN_USER, TURN_PASS, PORT = 3000 } = process.env;

const SCENARIOS = {
  'last-games': ['The Last Games', 15], airship: ['100 Days Airship', 6], submarine: ['Deep Submarine', 6],
  prison: ['Prison 10', 10], island: ['Lost Island', 12], hotel: ['Abandoned Hotel', 8],
  apocalypse: ['Apocalypse City', 20], station: ['Space Station', 6]
};
const RANGE = 260, SPEED = 220;
const rooms = new Map();
const store = createStore(url, process.env.SUPABASE_SECRET_KEY?.trim());
const sync = r => io.to(r.code).emit('match', { mode: r.scenario, playing: r.playing, game: r.playing ? GAMES.view(r.game, Date.now()) : null,
  players: [...r.players].map(([id, p]) => ({ id, pseudo: p.pseudo, ready: p.ready, host: id === r.players.keys().next().value })) });
async function finish(r) {
  const g = r.game; r.playing = false;
  const ranking = GAMES.ranking(g), left = 300 - (Date.now() - g.started) / 1000;
  for (const p of g.players) { p.ready = false; p.alive = true; }
  sync(r);
  // Victoire par abandon de tous les adversaires : aucun gain, pour éviter les points gratuits entre amis.
  const forfeit = g.out.length > 0 && g.out.every(p => p.quit);
  const saves = await Promise.all(g.players.map(async p => {
    if (forfeit) return null;
    try { return await store.update(p.uid, d => reward(d, { won: p === g.winner, rank: ranking.find(x => x.id === p.id).rank, left, multi: true, mode: g.mode, items: p.score, rooms: p.seen.size })); }
    catch (e) { console.error('Sauvegarde', e.message); return null; }
  }));
  const winner = { pseudo: g.winner.pseudo, level: saves[g.players.indexOf(g.winner)] ? view(saves[g.players.indexOf(g.winner)].data).level : null };
  g.players.forEach((p, i) => { const x = saves[i]; if (p.quit) return; io.to(p.id).emit('result', { won: p === g.winner, winner, ranking, seconds: Math.round(300 - left), saved: !!x?.saved, xp: x?.out.xp, coins: x?.out.coins, done: forfeit ? ['Adversaires partis : aucune récompense'] : x?.out.done }); });
}
const app = express(), server = http.createServer(app), io = new Server(server, { maxHttpBufferSize: 1e5 });
// La page est cherchée dans public/ puis à la racine, même renommée par le navigateur (« index (1).html »).
const root = path.dirname(fileURLToPath(import.meta.url));
app.get('/', (_, res) => {
  // Parmi tous les fichiers index*.html, on sert celui qui porte le numéro de version le plus élevé.
  const version = f => Number(fs.readFileSync(f, 'utf8').match(/v0\.1\.(\d+)/)?.[1] ?? 0);
  const files = [path.join(root, 'public'), root].filter(d => fs.existsSync(d))
    .flatMap(d => fs.readdirSync(d).filter(f => /^index.*\.html$/i.test(f)).map(f => path.join(d, f)));
  if (!files.length) return res.status(404).send('index.html est absent du dépôt GitHub.');
  res.set('Cache-Control', 'no-store').sendFile(files.sort((x, y) => version(y) - version(x))[0]);
});
app.use(express.static(path.join(root, 'public')));
for (const f of ['menu.js', 'games.js']) app.get('/' + f, (_, res) => res.sendFile(path.join(root, f)));
app.get('/maps.js', (_, res) => res.sendFile(path.join(root, 'maps.js')));
app.get('/health', (_, res) => res.json({ ok: true, rooms: rooms.size }));
app.get('/config', (_, res) => res.json({ url, key }));

io.use(async (s, next) => {
  const token = s.handshake.auth.token;
  const db = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: { user } } = await db.auth.getUser(token);
  if (!user?.email_confirmed_at) return next(new Error('Session invalide ou e-mail non vérifié'));
  const { data } = await db.from('profiles').select('pseudo').eq('id', user.id).single();
  if (!data) return next(new Error('Profil introuvable'));
  s.data = { uid: user.id, pseudo: data.pseudo, last: 0 };
  next();
});

const lobby = () => ({
  scenarios: SCENARIOS,
  rooms: [...rooms.values()].filter(r => !r.private).map(r => ({ code: r.code, scenario: r.scenario, count: r.players.size }))
});
const publish = () => io.emit('lobby', lobby());

function leave(s) {
  const r = rooms.get(s.data.room);
  if (!r) return;
  if (r.playing) GAMES.leave(r.game, s.id);
  r.players.delete(s.id); s.leave(r.code); s.data.room = null;
  io.to(r.code).emit('chat', { from: 'Système', text: `${s.data.pseudo} est parti` });
  if (!r.players.size) rooms.delete(r.code);
  if (r.players.size) sync(r);
  publish();
}
function join(s, r, reply) {
  if (!r) return reply({ error: 'Partie introuvable' });
  if (r.playing) return reply({ error: 'La partie a déjà commencé' });
  if ([...r.players.values()].some(p => p.uid === s.data.uid)) return reply({ error: 'Vous êtes déjà dans cette partie' });
  if (r.players.size >= SCENARIOS[r.scenario][1]) return reply({ error: 'Partie complète' });
  leave(s);
  const free = spawns(MAPS[r.scenario]).filter(([x, y]) => [...r.players.values()].every(p => Math.hypot(p.x - x, p.y - y) > 36));
  const [x, y] = free[Math.floor(Math.random() * free.length)];
  r.players.set(s.id, { uid: s.data.uid, pseudo: s.data.pseudo, x, y, dx: 0, dy: 0, ready: false, items: 0, seen: new Set(), look: s.data.look });
  setImmediate(() => sync(r));
  s.data.room = r.code; s.join(r.code);
  reply({ code: r.code, title: SCENARIOS[r.scenario][0], scenario: r.scenario, used: [...r.used] });
  io.to(r.code).emit('chat', { from: 'Système', text: `${s.data.pseudo} est arrivé` });
  publish();
}

io.on('connection', s => {
  const ice = [{ urls: 'stun:stun.l.google.com:19302' }];
  if (TURN_URL) ice.push({ urls: TURN_URL, username: TURN_USER, credential: TURN_PASS });
  s.emit('ice', ice); s.emit('lobby', lobby());
  const on = (ev, fn) => s.on(ev, (d, cb) => fn(d ?? {}, typeof cb === 'function' ? cb : () => {}));
  on('create', (d, reply) => {
    if (!Object.hasOwn(SCENARIOS, d.scenario)) return reply({ error: 'Scénario inconnu' });
    leave(s);
    if (rooms.size >= 200) return reply({ error: 'Serveur saturé' });
    let code; do code = Math.random().toString(36).slice(2, 8).toUpperCase(); while (rooms.has(code));
    const r = { code, scenario: d.scenario, private: !!d.private, players: new Map(), used: new Set(), playing: false };
    rooms.set(code, r); join(s, r, reply);
  });
  on('join', (d, reply) => join(s, rooms.get(String(d.code).trim().toUpperCase()), reply));
  on('leave', () => leave(s));
  const account = async (reply, fn = () => {}) => {
    try {
      let error;
      const { data, saved } = await store.update(s.data.uid, d => { error = fn(d); });
      s.data.look = { outfit: data.outfit, hat: data.hat };
      const p = rooms.get(s.data.room)?.players.get(s.id); if (p) p.look = s.data.look;
      reply(error ? { error } : { ...view(data), saved });
    } catch (e) { console.error('Compte', e.message); reply({ error: 'Progression indisponible pour le moment.' }); }
  };
  on('meta', (_, reply) => account(reply));
  on('shop', (d, reply) => account(reply, data => shop(data, String(d.id))));
  on('ready', () => { const r = rooms.get(s.data.room), p = r?.players.get(s.id); if (p && !r.playing) { p.ready = !p.ready; sync(r); } });
  on('start', (_, reply) => {
    const r = rooms.get(s.data.room);
    if (!r || r.playing || r.players.keys().next().value !== s.id) return reply({ error: 'Seul le créateur peut lancer la manche.' });
    if (r.players.size < 2) return reply({ error: 'Il faut au moins 2 joueurs.' });
    if ([...r.players.values()].some(p => !p.ready)) return reply({ error: 'Tous les joueurs doivent être prêts.' });
    const free = spawns(MAPS[r.scenario]);
    [...r.players.values()].forEach((p, i) => { [p.x, p.y] = free[i]; p.seen.clear(); });
    r.game = GAMES.create(r.scenario, MAPS[r.scenario], [...r.players], Date.now()); r.playing = true;
    sync(r); reply({});
  });
  on('use', () => { const r = rooms.get(s.data.room); if (r?.playing) GAMES.act(r.game, s.id, Date.now()); });
  on('input', d => {
    const p = rooms.get(s.data.room)?.players.get(s.id);
    if (p) { p.dx = Math.sign(+d.dx || 0); p.dy = Math.sign(+d.dy || 0); }
  });
  on('chat', d => {
    const text = String(d.text || '').trim().slice(0, 300);
    if (!text || !s.data.room || Date.now() - s.data.last < 700) return;
    s.data.last = Date.now();
    io.to(s.data.room).emit('chat', { from: s.data.pseudo, text });
  });
  on('signal', d => {
    const r = rooms.get(s.data.room), a = r?.players.get(s.id), b = r?.players.get(d.to);
    if (a && b && Math.hypot(a.x - b.x, a.y - b.y) < RANGE) io.to(d.to).emit('signal', { from: s.id, data: d.data });
  });
  s.on('disconnect', () => leave(s));
});

setInterval(() => {
  for (const r of rooms.values()) {
    const map = MAPS[r.scenario];
    if (r.playing) { GAMES.step(r.game, Date.now()); if (r.game.winner) finish(r); else sync(r); }
    for (const p of r.players.values()) {
      if (r.playing) map.rooms.forEach(([, x, y, w, h], i) => { if (p.x > x && p.x < x + w && p.y > y && p.y < y + h) p.seen.add(i); });
      const n = Math.hypot(p.dx, p.dy) || 1, x = p.x + p.dx / n * SPEED / 20, y = p.y + p.dy / n * SPEED / 20;
      if (p.alive === false) continue;
      if (!blocked(map, x, p.y)) p.x = x;
      if (!blocked(map, p.x, y)) p.y = y;
    }
    io.to(r.code).emit('state', [...r.players].map(([id, p]) => ({ id, pseudo: p.pseudo, x: p.x, y: p.y, look: p.look, alive: p.alive !== false })));
  }
}, 50);
server.listen(PORT, () => console.log('LASTWORLD sur le port ' + PORT));
