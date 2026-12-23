// Cartes partagées par le serveur (collisions) et le navigateur (dessin).
(() => {
const W = 2400, H = 1600, R = 18, T = 20, DOOR = 120;
// rooms: nom,x,y,l,h,portes(nsew) | props: type,x,y,l,h | items: nom,x,y | paths: x,y,l,h
const make = (name, ground, floor, wall, dark, spawn, rooms, paths, props, items, scatter) => ({ name, ground, floor, wall, dark, spawn, rooms, paths, props, items, scatter });
const M = {
 'last-games': make('Arène des Derniers Jeux','#2a2430','#4a3f55','#d6b25e',0,[1200,800],
  [['Salle d’attente',100,620,420,360,'e'],['Épreuve de logique',850,100,700,400,'s'],['Épreuve d’équipe',1850,620,450,360,'w'],['Podium',900,1150,600,350,'n']],
  [[520,740,1330,120],[1140,500,120,650]],
  [['pillar',850,650,70,70],['pillar',1480,650,70,70],['pillar',850,900,70,70],['pillar',1480,900,70,70],['table',1000,230,400,60]],
  [['Pupitre des énigmes',1200,380],['Levier d’équipe',2100,800],['Gong du podium',1200,1350]],['crate',30]),
 airship: make('Dirigeable des 100 jours','#6f9fc4','#8a6440','#4b2f1b',0,[1200,800],
  [['Cabines',250,450,450,300,'s'],['Cuisine',750,450,400,300,'s'],['Salle de contrôle',1650,600,450,400,'w'],['Salle des machines',250,900,450,300,'n'],['Salle commune',750,900,600,300,'n'],['Poste d’observation',1500,250,350,280,'s']],
  [[150,750,1500,150],[1600,500,120,300]],
  [['table',950,1030,200,80],['bed',300,500,120,70],['bed',520,500,120,70],['console',2000,700,60,200],['barrel',320,1100,60,60],['barrel',400,1100,60,60]],
  [['Gouvernail',1900,800],['Chaudière',550,1050],['Garde-manger',950,550],['Longue-vue',1680,350]],['crate',15]),
 submarine: make('Sous-marin des abysses','#05141c','#31474f','#9bb3b0',1,[1150,800],
  [['Cockpit',1900,620,400,360,'w'],['Salle de contrôle',1350,620,450,360,'we'],['Dortoir',750,350,450,300,'s'],['Infirmerie',750,950,450,300,'n'],['Salle des machines',100,600,500,400,'e']],
  [[590,740,1320,130],[910,640,130,320]],
  [['console',2200,700,60,200],['bed',800,400,130,70],['bed',1020,400,130,70],['bed',800,1150,130,70],['barrel',180,680,80,80],['barrel',180,850,80,80]],
  [['Sonar',2130,800],['Ballasts',1560,700],['Réacteur',400,800],['Trousse de secours',1100,1150]],['pipe',25]),
 prison: make('Prison 10','#55574f','#7d7f78','#23251f',0,[1200,800],
  [['Cellules A',100,100,300,300,'e'],['Cellules B',100,450,300,300,'e'],['Réfectoire',800,100,700,350,'s'],['Bibliothèque',1900,100,400,350,'w'],['Infirmerie',1900,1100,400,350,'w'],['Bureau',800,1200,400,300,'n'],['Salle commune',150,1100,500,350,'n']],
  [[400,200,500,120],[1100,450,140,750]],
  [['table',950,200,400,50],['table',950,320,400,50],['bed',130,130,110,60],['bed',130,480,110,60],['crate',2150,150,90,200],['bench',650,700,180,50],['bench',1550,900,180,50]],
  [['Panneau des missions',1180,400],['Vieux livre',2050,300],['Registre',1000,1300],['Ballon',1500,750]],['bench',10]),
 island: make('Île perdue','#2f6b45','#9a7b4f','#5a3d22',0,[1200,800],
  [['Camp',900,620,600,380,'nsew'],['Cabane du pêcheur',200,1100,350,280,'e'],['Ruines',1850,200,400,350,'sw']],
  [[350,760,550,90],[1500,760,600,90],[1150,250,90,370],[1150,1000,90,350]],
  [['water',0,0,650,350],['water',1800,1250,600,350],['rock',700,400,140,100],['rock',1600,500,120,120]],
  [['Feu de camp',1200,700],['Filet de pêche',450,1240],['Idole',2050,350],['Source',750,250]],['tree',150]),
 hotel: make('Hôtel abandonné','#1d1418','#5b2f38','#a8895f',1,[1200,800],
  [['Réception',950,1100,500,350,'n'],['Chambre 101',150,150,400,350,'s'],['Chambre 102',650,150,400,350,'s'],['Chambre 103',1350,150,400,350,'s'],['Chambre 104',1850,150,400,350,'s'],['Salle de bal',150,900,600,500,'ne'],['Cuisine',1750,900,500,450,'nw']],
  [[150,620,2100,180],[1140,800,120,300]],
  [['bed',200,200,130,80],['bed',700,200,130,80],['bed',1600,200,130,80],['bed',2100,200,130,80],['table',1100,1280,200,50],['table',350,1100,120,120],['table',1900,1100,220,70]],
  [['Clé rouillée',480,220],['Portrait',850,230],['Journal',1550,220],['Coffre',2000,220],['Piano',300,1300]],['crate',20]),
 apocalypse: make('Ville après la chute','#3b3a37','#5e5148','#a4552f',0,[1200,800],
  [['Hôpital',150,150,600,400,'se'],['Supermarché',1650,150,600,400,'sw'],['Commissariat',150,1100,500,350,'ne'],['École',1700,1100,550,350,'nw'],['Abri',950,200,450,300,'s']],
  [[0,650,2400,300],[800,0,120,1600],[1500,0,120,1600]],
  [['car',400,700,150,70],['car',1000,860,150,70],['car',1900,720,150,70],['car',820,1200,70,150],['rock',1100,1200,200,120],['barrel',1450,600,50,50]],
  [['Pharmacie',300,300],['Réserves',2000,300],['Radio',400,1300],['Tableau noir',2000,1300],['Générateur',1150,300]],['rock',50]),
 station: make('Station orbitale','#070814','#3a4160','#8fa0ff',0,[1200,800],
  [['Module central',900,600,600,400,'nsew'],['Laboratoire',950,100,500,320,'s'],['Propulsion',950,1180,500,320,'n'],['Serre',150,620,450,360,'e'],['Communications',1800,620,450,360,'w']],
  [[1140,410,120,200],[1140,990,120,200],[590,740,320,120],[1490,740,320,120]],
  [['console',1000,150,400,50],['barrel',1000,1400,70,70],['barrel',1320,1400,70,70],['tree',220,680,80,80],['tree',220,840,80,80],['console',2150,700,50,200]],
  [['Analyseur',1200,250],['Moteur',1200,1360],['Plantes',400,800],['Antenne',2050,800]],['crate',12])
};
const hit = (s, x, y, r) => Math.hypot(x - Math.max(s[0], Math.min(x, s[0] + s[2])), y - Math.max(s[1], Math.min(y, s[1] + s[3]))) < r;
for (const m of Object.values(M)) {
  m.walls = [];
  for (const [, x, y, w, h, d] of m.rooms) for (const side of 'nsew') {
    const horiz = side < 't' && (side === 'n' || side === 's'), len = horiz ? w : h;
    const parts = d.includes(side) ? [[0, (len - DOOR) / 2], [(len + DOOR) / 2, (len - DOOR) / 2]] : [[0, len]];
    for (const [a, l] of parts) m.walls.push(horiz ? [x + a, side === 'n' ? y : y + h - T, l, T] : [side === 'w' ? x : x + w - T, y + a, T, l]);
  }
  // Décor dispersé de façon identique partout (tirage à graine), hors salles, chemins, départ et objets.
  let seed = m.name.length * 97;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const [type, count] = m.scatter, keep = [...m.rooms.map(r => r.slice(1, 5)), ...m.paths, [m.spawn[0] - 160, m.spawn[1] - 130, 320, 260], ...m.props.map(p => p.slice(1))];
  for (let i = 0, n = 0; i < 2000 && n < count; i++) {
    const s = [Math.floor(rnd() * (W - 120)) + 30, Math.floor(rnd() * (H - 120)) + 30, 55, 55];
    const cx = s[0] + 27, cy = s[1] + 27;
    if (keep.some(k => hit(k, cx, cy, 90)) || m.items.some(([, x, y]) => Math.hypot(x - cx, y - cy) < 110)) continue;
    m.props.push([type, ...s]); keep.push(s); n++;
  }
  m.solids = [...m.walls, ...m.props.map(p => p.slice(1))];
}
globalThis.MAPS = M;
globalThis.blocked = (m, x, y) => x < R || y < R || x > W - R || y > H - R || m.solids.some(s => hit(s, x, y, R));
globalThis.spawns = m => {
  const out = [];
  for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) { const x = m.spawn[0] + i * 44, y = m.spawn[1] + j * 44; if (!globalThis.blocked(m, x, y)) out.push([x, y]); }
  return out;
};
})();
