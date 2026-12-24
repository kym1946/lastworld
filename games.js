// Règles des huit modes. Seul le serveur exécute les parties ; le navigateur ne lit que les textes.
(() => {
const LIMIT = 240000, SUDDEN = 8000;
const inRoom = (p, r) => p.x > r[1] && p.x < r[1] + r[3] && p.y > r[2] && p.y < r[2] + r[4];
const near = (p, x, y, d = 80) => Math.hypot(p.x - x, p.y - y) < d;
const alive = g => g.players.filter(p => p.alive);
const pick = (g, n) => Math.floor(g.rng() * n);
// Le moins bon d'abord ; égalité parfaite départagée au hasard.
const worst = list => [...list].sort((a, b) => a.score - b.score || a.hp - b.hp || a.luck - b.luck);
function kill(g, list, why) {
  let dead = worst(list.filter(p => p.alive));
  if (dead.length && dead.length >= alive(g).length) dead = dead.slice(0, -1); // il reste toujours un vainqueur
  for (const p of dead) { p.alive = false; p.dx = p.dy = 0; g.out.push(p); g.log.push(`${p.pseudo} est éliminé : ${why}`); }
}
const every = (g, key, ms, now) => now >= (g[key] || 0) && (g[key] = now + ms, true);
const item = (g, p) => g.map.items.findIndex(([, x, y]) => near(p, x, y));

const MODES = {
 'last-games': { rule: 'À chaque manche, rejoignez la cible allumée et appuyez sur E. Le dernier à valider est éliminé.',
  round(g, now) { g.targets = [(g.targets[0] + 1 + pick(g, g.map.items.length - 1)) % g.map.items.length]; g.done = new Set(); g.next = now + 30000; },
  start(g, now) { g.targets = [0]; this.round(g, now); },
  act(g, p, now) {
    if (item(g, p) !== g.targets[0] || g.done.has(p.id)) return;
    g.done.add(p.id); p.score++;
    if (g.done.size >= alive(g).length - 1) { kill(g, alive(g).filter(q => !g.done.has(q.id)), 'arrivé dernier'); this.round(g, now); }
  },
  tick(g, now) { if (now >= g.next) { kill(g, worst(alive(g).filter(p => !g.done.has(p.id))).slice(0, 1), 'manche ratée'); this.round(g, now); } } },
 airship: { rule: 'Des pannes apparaissent. Réparez-les avec E. Chaque jour (40 s), le moins utile quitte le dirigeable.',
  start(g, now) { g.day = 1; g.next = now + 40000; g.points = {}; g.targets = [0]; },
  act(g, p) { const i = item(g, p); if (!g.targets.includes(i)) return; g.targets = g.targets.filter(t => t !== i); p.score++; g.points[p.id] = (g.points[p.id] || 0) + 1; },
  tick(g, now) {
    if (every(g, 'breakAt', 4000, now)) { const i = pick(g, g.map.items.length); if (!g.targets.includes(i)) g.targets.push(i); }
    if (now >= g.next) { const day = p => g.points[p.id] || 0, low = Math.min(...alive(g).map(day)); kill(g, worst(alive(g).filter(p => day(p) === low)).slice(0, 1), `jour ${g.day}`); g.day++; g.points = {}; g.next = now + 40000; }
  } },
 submarine: { rule: 'Votre oxygène baisse. Rechargez aux stations (E) : chacune se vide pendant 12 s. Une salle inondée asphyxie 3 fois plus vite.',
  start(g) { g.ready = g.map.items.map(() => 0); g.danger = []; },
  act(g, p, now) { const i = item(g, p); if (i < 0 || now < g.ready[i]) return; g.ready[i] = now + 12000; p.hp = Math.min(100, p.hp + 45); p.score++; },
  tick(g, now, dt) {
    if (every(g, 'floodAt', 20000, now)) g.danger = [pick(g, g.map.rooms.length)];
    for (const p of alive(g)) p.hp -= dt * 2.2 * (g.danger.some(i => inRoom(p, g.map.rooms[i])) ? 3 : 1);
    g.targets = g.ready.map((t, i) => now >= t ? i : -1).filter(i => i >= 0);
    kill(g, alive(g).filter(p => p.hp <= 0), 'plus d’oxygène');
  } },
 prison: { rule: 'Gagnez de la réputation aux points de mission (E). Près d’un détenu, E vote contre lui. Toutes les 40 s, le plus visé est transféré.',
  start(g, now) { g.votes = {}; g.used = {}; g.next = now + 40000; },
  act(g, p, now) {
    const i = item(g, p);
    if (i >= 0) { if (now < (g.used[p.id + i] || 0)) return; g.used[p.id + i] = now + 20000; p.score++; return; }
    const t = alive(g).find(q => q !== p && near(p, q.x, q.y, 90)); if (t) g.votes[p.id] = t.id;
  },
  tick(g, now) {
    if (now < g.next) return;
    const count = q => alive(g).filter(p => g.votes[p.id] === q.id).length, max = Math.max(...alive(g).map(count));
    kill(g, worst(alive(g).filter(q => count(q) === max)).slice(0, 1), max ? `${max} vote(s)` : 'réputation la plus faible');
    g.votes = {}; g.next = now + 40000;
  } },
 island: { rule: 'La faim monte : pêchez, fouillez (E), puis mangez au feu de camp. Pendant les tempêtes, abritez-vous au Camp.',
  start(g, now) { g.stormAt = now + 30000; for (const p of g.players) p.food = 0; },
  act(g, p, now) {
    const i = item(g, p); if (i < 0) return;
    if (i === 0) { if (p.food) { p.hp = Math.min(100, p.hp + p.food * 25); p.food = 0; } }
    else if (now >= (p.wait || 0)) { p.wait = now + 5000; p.food = Math.min(3, p.food + 1); p.score++; }
  },
  tick(g, now, dt) {
    if (now >= g.stormAt + 10000) g.stormAt = now + 30000;
    g.storm = now >= g.stormAt;
    for (const p of alive(g)) p.hp -= dt * (1.6 + (g.storm && !inRoom(p, g.map.rooms[0]) ? 8 : 0));
    kill(g, alive(g).filter(p => p.hp <= 0), 'faim ou tempête');
  } },
 hotel: { rule: 'Un joueur est maudit. S’il l’est encore au bout de 20 s, il disparaît. Maudit : E près d’un autre pour transmettre. Les indices (E) comptent au classement.',
  curse(g, now) { const a = alive(g); g.cursed = a[pick(g, a.length)].id; g.next = now + 20000; g.from = null; },
  start(g, now) { g.seen = {}; this.curse(g, now); },
  act(g, p, now) {
    if (p.id === g.cursed) { const t = alive(g).find(q => q !== p && q.id !== g.from && near(p, q.x, q.y, 70)); if (t) { g.from = p.id; g.cursed = t.id; return; } }
    const i = item(g, p); if (i >= 0 && !g.seen[p.id + i]) { g.seen[p.id + i] = 1; p.score++; }
  },
  tick(g, now) { const c = alive(g).find(p => p.id === g.cursed); if (!c) return this.curse(g, now); if (now >= g.next) { kill(g, [c], 'emporté par la malédiction'); this.curse(g, now); } } },
 apocalypse: { rule: 'La zone sûre rétrécit. Ramassez des munitions (E). Près d’un survivant, E l’attaque avec une munition.',
  start(g) { g.used = {}; for (const p of g.players) p.ammo = 1; g.zone = { x: 1200, y: 800, r: 1500 }; },
  act(g, p, now) {
    const i = item(g, p);
    if (i >= 0) { if (now >= (g.used[i] || 0)) { g.used[i] = now + 15000; p.ammo += 2; } return; }
    const t = alive(g).find(q => q !== p && near(p, q.x, q.y, 110));
    if (t && p.ammo && now >= (p.wait || 0)) { p.wait = now + 1000; p.ammo--; t.hp -= 34; if (t.hp <= 0) { kill(g, [t], `abattu par ${p.pseudo}`); p.score++; } }
  },
  tick(g, now, dt) { g.zone.r = Math.max(120, g.zone.r - dt * 9); for (const p of alive(g)) if (!near(p, g.zone.x, g.zone.y, g.zone.r)) p.hp -= dt * 7; kill(g, alive(g).filter(p => p.hp <= 0), 'hors de la zone'); } },
 station: { rule: 'Des météorites visent des salles (en rouge). Quittez-les avant l’impact. 3 impacts et vous êtes éliminé. Réparez (E) pour monter au classement.',
  start(g, now) { g.danger = []; g.hitAt = now + 8000; g.wave = 0; g.used = {}; for (const p of g.players) p.hp = 100; },
  act(g, p, now) { const i = item(g, p); if (i >= 0 && now >= (g.used[i] || 0)) { g.used[i] = now + 10000; p.score++; } },
  tick(g, now) {
    if (now < g.hitAt) return;
    for (const p of alive(g)) if (g.danger.some(i => inRoom(p, g.map.rooms[i]))) p.hp -= 34;
    kill(g, alive(g).filter(p => p.hp <= 0), 'module détruit');
    const n = g.map.rooms.length, first = pick(g, n);
    g.danger = Array.from({ length: Math.min(n - 1, 1 + Math.floor(g.wave++ / 3)) }, (_, k) => (first + k) % n); g.hitAt = now + 8000;
  } }
};

globalThis.GAMES = {
  RULES: Object.fromEntries(Object.entries(MODES).map(([k, m]) => [k, m.rule])),
  create(mode, map, entries, now, rng = Math.random) {
    const g = { mode, map, rng, started: now, last: now, out: [], log: [], targets: [], winner: null };
    g.players = entries.map(([id, p]) => Object.assign(p, { id, alive: true, score: 0, hp: 100, luck: rng() }));
    g.logic = Object.create(MODES[mode]); g.logic.start(g, now);
    return g;
  },
  act(g, id, now) { const p = g.players.find(q => q.id === id); if (p?.alive && !g.winner) { g.logic.act(g, p, now); this.check(g); } },
  leave(g, id) { const p = g.players.find(q => q.id === id); if (p?.alive && !g.winner) { p.quit = true; p.alive = false; g.out.push(p); g.log.push(`${p.pseudo} a abandonné`); this.check(g); } },
  step(g, now) {
    if (g.winner) return;
    const dt = Math.min(1, (now - g.last) / 1000); g.last = now;
    g.logic.tick(g, now, dt);
    // Mort subite : garantit que la partie finit toujours.
    if (now - g.started > LIMIT && every(g, 'suddenAt', SUDDEN, now)) kill(g, worst(alive(g)).slice(0, 1), 'mort subite');
    this.check(g);
  },
  check(g) { const a = alive(g); if (!g.winner && a.length === 1) g.winner = a[0]; },
  ranking: g => [g.winner, ...[...g.out].reverse()].map((p, i) => ({ rank: i + 1, id: p.id, pseudo: p.pseudo, score: p.score })),
  view(g, now) {
    return { targets: g.targets, danger: g.danger || [], zone: g.zone, cursed: g.cursed, storm: g.storm, elapsed: now - g.started,
      next: Math.max(0, Math.ceil(((g.next || g.hitAt || now) - now) / 1000)),
      players: g.players.map(p => ({ id: p.id, pseudo: p.pseudo, alive: p.alive, score: p.score, hp: Math.max(0, Math.round(p.hp)), ammo: p.ammo, food: p.food })), log: g.log.slice(-3) };
  }
};
})();
