(() => {
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const btn = (text, fn, cls) => { const b = el('button', text, cls); b.onclick = fn; return b; };
document.head.append(el('style', `nav{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-bottom:18px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.grid>div,#panel>.card{animation:in .35s ease both}@keyframes in{from{opacity:0;transform:translateY(14px)}}
.grid canvas{aspect-ratio:3/2}.logo{font:800 clamp(44px,11vw,110px) Sora;text-align:center;letter-spacing:6px;background:linear-gradient(90deg,#fff,#526BFF,#E63946);-webkit-background-clip:text;color:transparent}progress{width:100%;accent-color:#526BFF}
#over{position:fixed;inset:0;z-index:6;background:#08090ded;display:grid;place-items:center;text-align:center;padding:20px;overflow:auto}.calm *{animation:none!important;transition:none!important}`));
const panel = el('div'), nav = el('nav'), hud = el('div', null, 'card'), over = el('div'); panel.id = 'panel'; over.id = 'over'; over.hidden = true;
const hub = $('hub'), content = el('div'); content.append(...hub.childNodes); hub.append(nav, panel, content);
$('game').insertBefore(hud, $('cv')); document.body.append(over);
const MODES = { 'last-games': [15,'Moyenne'], airship: [6,'Facile'], submarine: [6,'Difficile'], prison: [10,'Moyenne'], island: [12,'Facile'], hotel: [8,'Difficile'], apocalypse: [20,'Moyenne'], station: [6,'Moyenne'] };
let socket, me, match, page = 'Accueil';
const card = (...kids) => { const d = el('div', null, 'card'); d.append(...kids); return d; };
const grid = list => { const g = el('div', null, 'grid'); g.append(...list); return g; };
const meter = (n, max) => { const p = el('progress'); p.max = max; p.value = n; return p; };
const meta = (ev = 'meta', arg = {}) => socket.emit(ev, arg, r => { if (r.error) return alert(r.error); me = r; render(); });
function thumb(key) {
  const c = el('canvas'), g = c.getContext('2d'), m = MAPS[key]; c.width = 240; c.height = 160; g.scale(.1, .1);
  const fill = (color, list) => { g.fillStyle = color; list.forEach(r => g.fillRect(...r)); };
  fill(m.ground, [[0, 0, 2400, 1600]]); fill('#0004', m.paths); fill(m.floor, m.rooms.map(r => r.slice(1, 5))); fill('#0008', m.props.map(p => p.slice(1))); fill(m.wall, m.walls);
  return c;
}
const items = (kind, mine) => grid(Object.entries(me.shop).filter(([id, s]) => (!kind || s[1] === kind) && (!mine || me.owned.includes(id))).map(([id, [name, k, price, lvl, color]]) => {
  const dot = el('h2', k === 'hat' ? '🎩' : '👕'); dot.style.textShadow = `0 0 30px ${color}`;
  const worn = me.outfit === id || me.hat === id;
  return card(dot, el('h2', name), el('p', me.owned.includes(id) ? (worn ? 'Équipé' : 'Possédé') : `${price} pièces · niveau ${lvl}`),
    btn(me.owned.includes(id) ? (worn && k === 'hat' ? 'Retirer' : 'Équiper') : 'Acheter', () => meta('shop', { id })));
}));
const PAGES = {
  Accueil: () => [el('div', 'LASTWORLD', 'logo'), btn('▶ JOUER', () => go('Jouer'), 'big'), ...(me ? [card(el('h2', `Niveau ${me.level}`), meter(me.xp - (me.level - 1) ** 2 * 100, (me.level ** 2 - (me.level - 1) ** 2) * 100), el('p', `${me.xp} XP · ${me.coins} pièces`))] : [])],
  Jouer: () => [el('h1', 'Choisissez un mode'), grid(Object.entries(MODES).map(([k, [n, diff]]) => card(thumb(k), el('h2', MAPS[k].name), el('p', `${MAPS[k].rooms.map(r => r[0]).join(', ')}.`), el('p', `2 à ${n} joueurs · ${diff}`),
    el('p', GAMES.RULES[k]), el('p', 'Un seul vainqueur.'), btn('Lancer une partie', () => { $('scen').value = k; $('create').click(); }))))],
  Missions: () => [grid((me?.missions || []).map(m => card(el('p', `${m.type} · ${m.status}`), el('h2', m.title), meter(m.n, m.goal), el('p', `${m.n}/${m.goal} · +${m.xp} XP, +${m.coins} pièces`))))],
  Boutique: () => me ? [el('h2', `${me.coins} pièces`), items()] : [],
  Inventaire: () => me ? [items(null, true)] : [],
  Profil: () => me ? [card(el('h2', `${$('me').textContent} · niveau ${me.level}`), el('p', `Parties : ${me.stats.games || 0} · Victoires : ${me.stats.wins || 0} · Objectifs : ${me.stats.items || 0}`), el('h2', 'Succès'), el('p', me.missions.filter(m => m.type === 'Principale' && m.status === 'Terminée').map(m => '🏆 ' + m.title).join(' · ') || 'Aucun pour l’instant'),
    el('h2', 'Historique'), ...me.history.map(h => el('p', `${new Date(h.date).toLocaleDateString('fr')} · ${MAPS[h.mode].name} · ${h.won ? 'Victoire' : h.rank ? h.rank + 'e' : 'Défaite'} · +${h.xp} XP`)))] : [],
  'Paramètres': () => { const c = el('input'); c.type = 'checkbox'; c.checked = document.body.classList.contains('calm'); c.onchange = () => document.body.classList.toggle('calm', c.checked); const l = el('label'); l.append(c, ' Réduire les animations'); return [card(l), card(el('h2', 'Aide'), btn('Revoir le tutoriel', () => tutorial()), btn('Plein écran', fullscreen))]; }
};
function render() {
  panel.replaceChildren(...PAGES[page]());
  if (me && !me.saved) panel.prepend(el('p', '⚠ Sauvegarde non configurée : la progression sera perdue au redémarrage du serveur.'));
}
function go(p) { page = p; content.hidden = p !== 'Jouer'; meta(); render(); }
nav.append(...Object.keys(PAGES).map(p => btn(p, () => go(p))), btn('Quitter', () => $('out').click(), 'alt'));
const close = () => over.hidden = true;
function show(...kids) { over.replaceChildren(card(...kids)); over.hidden = false; }
addEventListener('keydown', e => {
  if (e.code !== 'Escape' || $('game').hidden) return;
  if (!over.hidden) return close();
  show(el('h2', 'Menu pause'), el('p', 'La partie continue pour les autres joueurs.'), btn('Reprendre', close, 'big'), btn('Quitter la partie', () => { close(); $('quit').click(); }, 'alt big'));
});
function drawHud() {
  if (!match) return;
  const g = match.game, names = MAPS[match.mode].items;
  let kids;
  if (match.playing) {
    const my = g.players.find(p => p.id === socket.id) || {};
    kids = [el('h2', `${g.players.filter(p => p.alive).length} en jeu · ${my.alive ? '❤ ' + my.hp : 'Éliminé, vous observez'} · score ${my.score ?? 0}${g.next ? ' · échéance ' + g.next + ' s' : ''}`),
      el('p', GAMES.RULES[match.mode]),
      el('p', [g.targets.length && 'Cibles : ' + g.targets.map(i => names[i][0]).join(', '), g.cursed === socket.id && '👻 VOUS ÊTES MAUDIT', g.storm && '🌩 TEMPÊTE', my.ammo != null && 'Munitions : ' + my.ammo, my.food != null && 'Vivres : ' + my.food, g.elapsed > 240000 && '⚠ MORT SUBITE'].filter(Boolean).join(' · ')),
      el('p', g.log.join(' | '))];
  } else kids = [el('h2', 'Salon d’attente (2 joueurs minimum)'), el('p', GAMES.RULES[match.mode]), el('p', match.players.map(p => `${p.pseudo}${p.host ? ' 👑' : ''} : ${p.ready ? 'Prêt' : 'Pas prêt'}`).join(' · ')), btn('Prêt / Pas prêt', () => socket.emit('ready')),
    ...(match.players.find(p => p.id === socket.id)?.host ? [btn('Lancer la partie', () => socket.emit('start', {}, r => r.error && alert(r.error)))] : [])];
  const key = kids.map(k => k.textContent).join('|');
  if (hud.dataset.key !== key) { hud.dataset.key = key; hud.replaceChildren(...kids); }
}
setInterval(drawHud, 250);
const fullscreen = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
const fsBtn = btn('⛶ Plein écran', fullscreen, 'alt'); $('quit').before(fsBtn);
document.addEventListener('fullscreenchange', () => fsBtn.textContent = document.fullscreenElement ? '⛶ Quitter le plein écran' : '⛶ Plein écran');
const tip = el('div', null, 'card'); tip.id = 'tuto'; tip.hidden = true; document.body.append(tip);
document.head.append(el('style', `#tuto{position:fixed;z-index:7;left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,calc(100% - 24px));max-height:80vh;overflow:auto;text-align:center;border:2px solid #526BFF;margin:0}
@media (min-width:900px){#tuto{left:auto;right:12px;transform:translateY(-50%)}}`));
const seen = () => { try { return localStorage.getItem('lw_tuto'); } catch { return null; } };
let step = -1;
const STEPS = [
  ['Se déplacer', 'Utilisez Z (haut), Q (gauche), S (bas), D (droite) ou les flèches. Sur téléphone, les boutons ▲◀▼▶. Essayez maintenant.', 'move'],
  ['Interagir', 'Approchez-vous d’un point lumineux ou d’un joueur, puis appuyez sur E. Essayez la touche.', 'use'],
  ['Votre objectif', () => (match && GAMES.RULES[match.mode]) || 'Chaque mode a ses règles, affichées en haut à gauche. Il n’y a qu’un seul vainqueur.'],
  ['Lire l’écran', 'En haut à gauche : joueurs en jeu, vie, score et échéance. En bas à droite : la mini-carte.'],
  ['Jouer ensemble', 'Cliquez sur « Prêt ». Le créateur lance la partie dès 2 joueurs prêts. Micro : maintenez V. Échap : pause.']
];
function paint() {
  if (step < 0 || step >= STEPS.length) return stop();
  const [title, text, wait] = STEPS[step];
  tip.replaceChildren(el('p', `Tutoriel ${step + 1}/${STEPS.length}`), el('h2', title), el('p', typeof text === 'function' ? text() : text),
    btn(step === STEPS.length - 1 ? 'Terminer' : wait ? 'Étape suivante' : 'Suivant', () => { step++; paint(); }, 'big'), btn('Passer le tutoriel', stop, 'alt'));
  tip.hidden = false;
}
function stop() { step = -1; tip.hidden = true; try { localStorage.setItem('lw_tuto', '1'); } catch {} document.activeElement.blur(); }
function tutorial() { step = 0; paint(); }
addEventListener('keydown', e => {
  const wait = STEPS[step]?.[2];
  if (!wait || $('game').hidden) return;
  const moved = ['z', 'q', 's', 'd'].includes(e.key?.toLowerCase()) || /^(Arrow|Key[WASD])/.test(e.code);
  if (wait === 'move' ? moved : e.code === 'KeyE') setTimeout(() => { if (STEPS[step]?.[2] === wait) { step++; paint(); } }, 900);
});
new MutationObserver(() => {
  const playing = !$('game').hidden;
  if (playing === document.body.classList.contains('playing')) return;
  document.body.classList.toggle('playing', playing);
  if (playing && !seen()) tutorial();
  if (!playing) { tip.hidden = true; step = -1; }
}).observe($('game'), { attributes: true, attributeFilter: ['hidden'] });
window.onSocket = s => {
  socket = s;
  s.on('connect', () => go('Accueil'));
  s.on('match', m => { if (m.playing && !match?.playing) close(); match = m; window.matchState = m.game; drawHud(); });
  s.on('result', r => { show(el('div', r.won ? 'VICTOIRE' : 'DÉFAITE', 'logo'), el('h2', `Vainqueur : ${r.winner.pseudo}${r.winner.level ? ' · niveau ' + r.winner.level : ''}`),
    ...r.ranking.map(x => el('p', `${x.rank}. ${x.pseudo} · score ${x.score}`)), el('p', `Durée : ${r.seconds} s · +${r.xp ?? 0} XP · +${r.coins ?? 0} pièces`), el('p', (r.done || []).map(d => '✔ ' + d).join(' · ')), el('p', r.saved ? 'Résultat enregistré.' : 'Résultat non enregistré.'), btn('Continuer', close, 'big')); meta(); });
};
})();
