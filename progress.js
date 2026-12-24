// Missions, XP, boutique : tout est calculé et enregistré par le serveur.
import { createClient } from '@supabase/supabase-js';
// id, type, titre, compteur, objectif, XP, pièces
export const MISSIONS = [
  ['d1','Quotidienne','Terminer 1 partie','games',1,50,20], ['d2','Quotidienne','Activer 3 objectifs','items',3,60,25],
  ['w1','Hebdomadaire','Gagner 3 parties','wins',3,200,100], ['w2','Hebdomadaire','Jouer 3 parties à plusieurs','multi',3,200,100],
  ['m1','Principale','Gagner votre première partie','wins',1,100,50], ['m2','Principale','Gagner dans 8 modes différents','modes',8,800,400],
  ['s1','Secondaire','Explorer 25 salles','rooms',25,150,75], ['x1','Défi','Gagner avec 2 min d’avance','fast',1,250,120],
  ['c1','Multijoueur','Gagner à plusieurs','teamwins',1,150,75]
];
// id : [nom, genre, prix, niveau requis, couleur]
export const SHOP = {
  blue: ['Tenue azur','outfit',0,1,'#526BFF'], green: ['Tenue forêt','outfit',80,1,'#2fa866'], violet: ['Tenue nébuleuse','outfit',200,3,'#9b5cff'], gold: ['Tenue dorée','outfit',600,6,'#d9a521'],
  cap: ['Casquette','hat',100,2,'#E63946'], helmet: ['Casque','hat',250,4,'#e8ecf5'], crown: ['Couronne','hat',800,8,'#ffd166']
};
export const level = xp => 1 + Math.floor(Math.sqrt(xp / 100));
const day = t => new Date(t).toISOString().slice(0, 10);
const week = t => Math.floor((t / 864e5 + 3) / 7);
export function refresh(d = {}, now = Date.now()) {
  d = { xp: 0, coins: 0, owned: ['blue'], outfit: 'blue', hat: null, stats: {}, daily: {}, weekly: {}, main: {}, claimed: [], modes: [], history: [], ...d };
  if (d.day !== day(now)) Object.assign(d, { day: day(now), daily: {}, claimed: d.claimed.filter(i => i[0] !== 'd') });
  if (d.week !== week(now)) Object.assign(d, { week: week(now), weekly: {}, claimed: d.claimed.filter(i => i[0] !== 'w') });
  return d;
}
const bucket = (d, id) => id[0] === 'd' ? d.daily : id[0] === 'w' ? d.weekly : d.main;
export function reward(d, r, now = Date.now()) {
  d = refresh(d, now);
  const add = { games: 1, wins: +r.won, items: r.items, rooms: r.rooms, multi: +r.multi, teamwins: +(r.multi && r.won), fast: +(r.won && r.left >= 120) };
  if (r.won && !d.modes.includes(r.mode)) d.modes.push(r.mode);
  for (const k in add) d.stats[k] = (d.stats[k] || 0) + add[k];
  let xp = 20 + r.items * 10 + (r.won ? 80 : 0), coins = 10 + (r.won ? 30 : 0);
  const done = [];
  for (const [id, , title, key, goal, mxp, mc] of MISSIONS) {
    const b = bucket(d, id);
    b[key] = key === 'modes' ? d.modes.length : (b[key + id] = (b[key + id] || 0) + add[key]);
    if (b[key] >= goal && !d.claimed.includes(id)) { d.claimed.push(id); xp += mxp; coins += mc; done.push(title); }
  }
  d.xp += xp; d.coins += coins;
  d.history = [{ date: now, mode: r.mode, won: r.won, rank: r.rank, xp }, ...d.history].slice(0, 15);
  return { data: d, xp, coins, done };
}
export const view = d => ({ ...d, level: level(d.xp), shop: SHOP, missions: MISSIONS.map(([id, type, title, key, goal, xp, coins]) => {
  const b = bucket(d, id), n = Math.min(goal, key === 'modes' ? d.modes.length : b[key + id] || 0);
  return { type, title, goal, n, xp, coins, status: d.claimed.includes(id) ? 'Terminée' : n ? 'En cours' : 'Disponible' };
}) });
export function shop(d, id) {
  const it = Object.hasOwn(SHOP, id) && SHOP[id];
  if (!it) return 'Objet inconnu';
  if (!d.owned.includes(id)) {
    if (level(d.xp) < it[3]) return `Niveau ${it[3]} requis`;
    if (d.coins < it[2]) return 'Pas assez de pièces';
    d.coins -= it[2]; d.owned.push(id);
  } else if (it[1] === 'hat' && d.hat === id) { d.hat = null; return; }
  d[it[1]] = id;
}
const memory = new Map(), queue = new Map();
export function createStore(url, secret) {
  const db = secret && createClient(url, secret, { auth: { persistSession: false } });
  // Les modifications d’un même joueur passent une par une.
  const update = (uid, fn) => {
    const next = (queue.get(uid) || Promise.resolve()).catch(() => {}).then(async () => {
      let data = memory.get(uid);
      if (db) { const res = await db.from('progress').select('data').eq('id', uid).maybeSingle(); if (res.error) throw res.error; data = res.data?.data; }
      data = refresh(data);
      const out = fn(data);
      data = out?.data || data;
      if (db) { const { error } = await db.from('progress').upsert({ id: uid, data }); if (error) throw error; } else memory.set(uid, data);
      return { data, out, saved: !!db };
    });
    queue.set(uid, next); return next;
  };
  return { update };
}
