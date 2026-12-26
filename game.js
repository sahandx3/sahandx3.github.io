// Dota 2D Wars - Radiant vs Dire creeps.
// The view is always 540 tall; its width follows the screen shape so there are no empty bars.
const H = 540, GROUND = 430;
const viewW = () => {
  const a = Math.max(innerWidth, innerHeight) / Math.max(1, Math.min(innerWidth, innerHeight)); // landscape shape
  return Math.round(Phaser.Math.Clamp(H * a, 720, 1300));
};
let W = viewW();
// ---- Game numbers ----
// All tunable numbers live in config.js and can be changed in Developer Mode (developer.html).
// applyConfig() turns them into the values the game uses below.
const ANC_FRONT = 75;        // ancient hit radius
const TOWER_FRONT = 30;      // tower hit radius
let GOLD_PER_SEC, START_GOLD, SPAWN_BEHIND, WORLD, P_X, E_X, TOWER_GAP, AGGRO, AGGRO_NEAR, KNOCK, WAVE_SPEEDUP,
    ANCIENT_HP, ANCIENT_ARMOR, TOWER, TYPES, NOVA, SLOW, SHATTER, SIEGE_MAGIC, RULES, LEVELS, DAZZLE, KEZ, ARMOR_K = 0.06,
    UPG, TCACHE = {}, FORT;
// Armor (Dota formula): damage multiplier = 1 - (0.06*armor) / (1 + 0.06*armor)
const armorMult = a => 1 - (ARMOR_K * a) / (1 + ARMOR_K * a);

function applyConfig(C) {
  const g = C.game, pos = v => Math.max(0, v);
  GOLD_PER_SEC = pos(g.goldPerSec); START_GOLD = pos(g.startGold); SPAWN_BEHIND = g.spawnBehind;
  WORLD = Math.max(1400, g.worldWidth); P_X = 120; E_X = WORLD - 120;
  TOWER_GAP = Math.min(g.towerGap, WORLD / 2 - 200);
  KNOCK = { chance: Phaser.Math.Clamp(g.knockChance / 100, 0, 1), cc: pos(g.knockCreep), hc: pos(g.knockHeroCreep), hh: pos(g.knockHeroHero) };
  FORT = { dur: pos(g.fortifyDuration) * 1000, cd: pos(g.fortifyCooldown) * 1000 }; WAVE_SPEEDUP = pos(g.waveSpeedup) * 1000;
  ANCIENT_HP = Math.max(1, C.ancient.hp); ANCIENT_ARMOR = C.ancient.armor;
  const dmg = u => [pos(u.dmgMin), Math.max(pos(u.dmgMin), u.dmgMax)];
  const t = C.tower;
  TOWER = { hp: Math.max(1, t.hp), armor: t.armor, dmg: dmg(t), bat: Math.max(0.1, t.attackTime), range: pos(t.range),
            proj: Math.max(10, t.projSpeed), bounty: pos(t.bounty) };
  const unit = (u, extra) => ({ hp: Math.max(1, u.hp), armor: u.armor, dmg: dmg(u), bat: Math.max(0.1, u.attackTime),
    range: pos(u.range), speed: pos(u.speed), proj: Math.max(10, u.projSpeed || 0), cost: pos(u.cost), bounty: pos(u.bounty),
    cd: pos(u.cooldown) * 1000, ...extra });
  TYPES = {
    melee:  unit(C.melee,  { name: 'Melee Creep', short: 'Melee', key: 'ONE' }),
    ranged: unit(C.ranged, { name: 'Ranged Creep', short: 'Ranged', key: 'TWO', piercing: true }),
    siege:  unit(C.siege,  { name: 'Siege Creep', short: 'Siege', key: 'THREE', siege: true }),
    cm:     unit(C.cm,     { name: 'Crystal Maiden', short: 'Crystal M.', key: 'FOUR', hero: true }),
    dazzle: unit(C.dazzle, { name: 'Dazzle', short: 'Dazzle', key: 'FIVE', hero: true }),
    kez:    unit(C.kez,    { name: 'Kez', short: 'Kez', key: 'SIX', hero: true }),
  };
  for (const id in TYPES) TYPES[id].id = id;
  // in-game upgrades
  const u = C.upgrades, grow = 1 + pos(u.costGrowth) / 100, n = v => Math.max(0, Math.round(v));
  const price = (base, l) => Math.round(base * Math.pow(grow, l) / 5) * 5;
  UPG = {
    unlock: pos(u.unlockTime) * 1000,
    income: { max: n(u.incomeMax), step: pos(u.incomeStep), cost: l => price(u.incomeCost, l) },
    cap: { max: n(u.capMax), start: Math.max(10, u.capStart), step: pos(u.capStep), cost: l => price(u.capCost, l) },
    cd: { max: n(u.cdMax), step: Phaser.Math.Clamp(u.cdStep / 100, 0, 0.18), cost: l => price(u.cdCost, l) },
    tower: { max: n(u.towerMax), step: pos(u.towerStep) / 100, cost: l => price(u.towerCost, l) },
    tier: [null, { hp: pos(u.superHp) / 100, dmg: pos(u.superDmg) / 100, armor: u.superArmor, sz: 1.12, tag: 'Super' },
                 { hp: pos(u.megaHp) / 100, dmg: pos(u.megaDmg) / 100, armor: u.megaArmor, sz: 1.25, tag: 'Mega' }],
    tierCost: { melee: pos(u.meleeTierCost), ranged: pos(u.rangedTierCost), siege: pos(u.siegeTierCost) },
    tierPrice: pos(u.tierPrice) / 100,
    hero: { max: n(u.heroMax), cost: l => Math.round(u.heroCost * Math.pow(1.6, l) / 5) * 5 },
    per: Object.fromEntries(['cm', 'dazzle', 'kez'].map(id => { const h = C['up_' + id]; return [id, { hp: pos(h.hp) / 100, dmg: pos(h.dmg) / 100, pow: pos(h.power) / 100,
           cd: pos(h.cooldown) * 1000, bat: pos(h.attackTime), speed: h.speed, extra: h.novaRadius ?? h.waveTargets ?? h.slashLength ?? 0 }]; })),
  };
  TCACHE = {};
  const d = C.dazzle, k = C.kez;
  DAZZLE = { targets: Math.round(pos(d.waveTargets)), heal: pos(d.waveHeal) / 100, radius: pos(d.waveRadius),
             waveCd: Math.max(0.5, d.waveCooldown) * 1000,
             dmg: pos(d.waveDamage), dmgRadius: pos(d.waveDamageRadius), graveDur: pos(d.graveDuration) * 1000, graveCd: pos(d.graveCooldown) * 1000 };
  KEZ = { cd: Math.max(0.5, k.slashCooldown) * 1000, dash: pos(k.dashDistance), length: pos(k.slashLength), pct: pos(k.slashDamage) / 100,
          delay: pos(k.slashDelay) * 1000, slow: Phaser.Math.Clamp(1 - k.slashSlow / 100, 0, 1), slowDur: pos(k.slashSlowDuration) * 1000,
          deathDmg: pos(k.deathDamage), deathR: pos(k.deathRadius), deathKnock: pos(k.deathKnock), gather: Math.max(0.1, k.deathGather) * 1000 };
  const c = C.cm;
  NOVA = { cast: pos(c.novaRange), radius: pos(c.novaRadius), dmg: pos(c.novaDamage), cd: Math.max(0.5, c.novaCooldown) * 1000,
           slow: pos(c.slowDuration) * 1000, fx: Math.max(0.1, c.novaEffect) * 1000 };
  SLOW = Phaser.Math.Clamp(1 - c.slowPercent / 100, 0.05, 1);
  SHATTER = { radius: pos(c.freezeRadius), root: pos(c.freezeDuration) * 1000 };
  const r = C.rules;
  RULES = { pierceUnits: r.piercingVsCreeps / 100, pierceBld: r.piercingVsBuildings / 100, normalBld: r.normalVsBuildings / 100,
            siegeBld: r.siegeVsBuildings / 100, heroBld: r.heroVsBuildings / 100 };
  SIEGE_MAGIC = Phaser.Math.Clamp(1 - r.siegeMagicResist / 100, 0, 1);
  ARMOR_K = pos(r.armorFactor) / 100;
  const info = ['Melee only', 'Melee + ranged', 'Siege joins', 'Heroes may appear', 'More heroes', 'Faster waves', 'Enemy upgrades', 'Faster upgrades', 'Many heroes', 'Upgraded from start', 'Stronger start', 'Hardest'];
  const kinds = ['melee', 'ranged', 'siege', 'cm', 'dazzle', 'kez'];
  LEVELS = info.map((txt, i) => {
    const L = C['level' + (i + 1)], tot = kinds.reduce((a, id) => a + pos(L[id]), 0) || 1;
    return { name: 'Level ' + (i + 1), info: txt,
             mix: Object.fromEntries(kinds.map(id => [id, pos(L[id]) / tot])),
             first: pos(L.firstWave) * 1000, delay: Math.max(0.3, L.startDelay) * 1000, min: Math.max(0.3, L.fastestDelay) * 1000,
             upEvery: L.upgradeEvery > 0 ? Math.max(5, L.upgradeEvery) * 1000 : 0, up0: Math.round(pos(L.startUpgrades)) };
  });
}
// A unit's stats at an upgrade level: creeps 0 normal, 1 Super, 2 Mega; heroes 0 = level 1, up to level 4
function typeOf(id, lvl) {
  lvl = lvl || 0;
  const key = id + lvl, base = TYPES[id];
  if (!lvl) return base;
  if (TCACHE[key]) return TCACHE[key];
  let t;
  if (base.hero) {
    const H = UPG.per[id];
    t = { ...base, hp: Math.round(base.hp * (1 + H.hp * lvl)), dmg: base.dmg.map(d => Math.round(d * (1 + H.dmg * lvl))),
          bat: Math.max(0.2, base.bat - H.bat * lvl), speed: Math.max(10, base.speed + H.speed * lvl),
          cdCut: H.cd * lvl, extra: H.extra * lvl, pow: 1 + H.pow * lvl, sz: 1 + 0.04 * lvl, name: base.name + ' Lv' + (lvl + 1), short: base.short + ' Lv' + (lvl + 1) };
  } else {
    const T = UPG.tier[Math.min(2, lvl)];
    t = { ...base, hp: Math.round(base.hp * T.hp), dmg: base.dmg.map(d => Math.round(d * T.dmg)), armor: base.armor + T.armor,
          cost: Math.round(base.cost * (1 + UPG.tierPrice * lvl)), bounty: Math.round(base.bounty * (1 + 0.5 * lvl)),
          sz: T.sz, name: T.tag + ' ' + base.name.replace(' Creep', ''), short: T.tag + ' ' + base.short };
  }
  t.lvl = lvl;
  return TCACHE[key] = t;
}
// The upgrade panel's cards, in order
const UPG_KEYS = ['income', 'cap', 'cd', 'melee', 'ranged', 'siege', 'cm', 'dazzle', 'kez', 'tower'];
function upgMax(key) { return key === 'income' || key === 'cap' || key === 'cd' || key === 'tower' ? UPG[key].max : TYPES[key].hero ? UPG.hero.max : 2; }
function upgCost(key, l) {
  if (key === 'income' || key === 'cap' || key === 'cd' || key === 'tower') return UPG[key].cost(l);
  if (TYPES[key].hero) return UPG.hero.cost(l);
  return Math.round(UPG.tierCost[key] * (l ? 2.2 : 1) / 5) * 5;
}
const newUpg = () => Object.fromEntries(UPG_KEYS.map(k => [k, 0]));
function pickMix(mix) {
  let r = Math.random();
  for (const [id, p] of Object.entries(mix)) { if (p > 0 && (r -= p) <= 0) return id; }
  return 'melee';
}

const TEAM = {
  1:    { accent: 0x3cb043 }, // Radiant
  '-1': { accent: 0xe03020 }, // Dire
};

// Attack poses (k=1 at moment of hit, eases back to rest)
const MELEE_POSES = [
  { ang: -1.0, sa: -0.7, lunge: 0 },  // overhead chop
  { ang: 0,    sa: 0.05, lunge: 6 },  // forward thrust
  { ang: 1.2,  sa: 1.9,  lunge: 2 },  // rising uppercut
];
const KEZ_POSES = [
  { ang: 1.1,  hx: 6,  hy: -60 },   // katana raised high
  { ang: 0.05, hx: 20, hy: -48 },   // straight thrust
  { ang: -0.9, hx: 16, hy: -40 },   // low cut
];
const AIMS = [0, 0.3, -0.12];   // archer aim angles (straight, lobbed, low)

// Art palette (inspired by Dota lane creeps)
const S = 1.35, OUT = 0x1b1b1f;
const PAL = {
  1:    { armor: 0x9bbb24, shade: 0x627d12, cloth: 0x86ad1e, clothShade: 0x557516, leather: 0x6a4a32, dark: 0x3e2c20,
          bone: 0xece6d6, mark: 0xc8642c, metal: 0xd6dadf, metalShade: 0x9aa0a6, wood: 0x8a5a2e, pad: 0x6b5a3a },
  '-1': { armor: 0xc8482c, shade: 0x86301c, cloth: 0xba4128, clothShade: 0x7a2618, leather: 0x5e4030, dark: 0x3a281c,
          bone: 0xe6d8bd, mark: 0x8a2a1a, metal: 0xb0b0b0, metalShade: 0x707070, wood: 0x7a4e2a, pad: 0x4d4442 },
};
// creep colours change with upgrades: Super gets gold metal trim, Mega gets golden armour
const PAL_UP = {
  1: { 1: { metal: 0xf2c14e, metalShade: 0xb08a2a, mark: 0xf2c14e }, '-1': { metal: 0xf2c14e, metalShade: 0xb08a2a, mark: 0xf2c14e } },
  2: { 1: { armor: 0xd8c040, shade: 0x9a8418, cloth: 0x4fbf3a, clothShade: 0x2f8a22, metal: 0xfff0a0, metalShade: 0xd0a030, mark: 0x3cb043 },
       '-1': { armor: 0xe09a2c, shade: 0xa05a14, cloth: 0x9a1a10, clothShade: 0x6a1008, metal: 0xfff0a0, metalShade: 0xd0a030, mark: 0xe03020 } },
};
const palOf = u => { const l = Math.min(2, u.lvl || 0); return l && !TYPES[u.id].hero ? { ...PAL[u.dir], ...PAL_UP[l][u.dir] } : PAL[u.dir]; };
const star = (x, y, r) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; return { x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr }; });
const rot = (dx, dy, a) => [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)];
const lerp = (a, b, k) => a + (b - a) * k;

// Simple clickable button: returns [rect, text]
// Rounded, shiny button: returns [hit area, text, graphics]
const lighten = (c, k) => { const f = v => Math.min(255, Math.round(v + (255 - v) * k)); return (f(c >> 16 & 255) << 16) | (f(c >> 8 & 255) << 8) | f(c & 255); };
function roundBox(g, w, h, fill, opt = {}) {
  const r = opt.r || Math.min(14, h / 2.4), dy = opt.down ? 2 : 0, x = (opt.x || 0) - w / 2, y = (opt.y || 0) - h / 2;
  g.fillStyle(0x000000, 0.28).fillRoundedRect(x + 2, y + 4, w, h, r);              // shadow
  g.fillStyle(opt.hover ? lighten(fill, 0.25) : fill).fillRoundedRect(x, y + dy, w, h, r);
  g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 4, y + 3 + dy, w - 8, h * 0.42, r * 0.7);   // shine
  g.lineStyle(opt.line || 2.5, opt.border || 0x1b1b1f).strokeRoundedRect(x, y + dy, w, h, r);
}
function makeButton(scene, x, y, w, h, label, onClick, size = 20, fill = 0xfdf3dc) {
  const g = scene.add.graphics({ x, y });
  const paint = (hover, down) => { g.clear(); roundBox(g, w, h, fill, { hover, down }); };
  paint(false);
  const r = scene.add.rectangle(x, y, w, h).setInteractive({ useHandCursor: true });
  const t = scene.add.text(x, y, label, { fontFamily: 'Arial', fontSize: size + 'px', fontStyle: 'bold', color: '#1b1b1f', align: 'center' }).setOrigin(0.5);
  r.on('pointerdown', (p, lx, ly, e) => { e && e.stopPropagation(); paint(true, true); t.y = y + 2; onClick(); });
  r.on('pointerup', () => { paint(true); t.y = y; });
  r.on('pointerover', () => paint(true)).on('pointerout', () => { paint(false); t.y = y; });
  return [r, t, g];
}

// ---------- Unit portraits: draw each unit once with the game's own art and keep it as a picture ----------
// head: [x, y] of the head (in the unit's drawing units) and box size, used to crop a head portrait
const HEADS = { melee: [12, -58, 72], ranged: [5, -55, 66], siege: [4, -38, 130], cm: [3, -72, 58], dazzle: [3, -72, 64], kez: [4, -74, 64] };
// rounded portrait frame (cream card with a coloured border)
function picFrame(scene, x, y, size, border, g) {
  g = g || scene.add.graphics();
  const h = size / 2 + 3, r = Math.max(4, size * 0.18);
  g.fillStyle(0xf4ecd8).fillRoundedRect(x - h, y - h, h * 2, h * 2, r);
  g.lineStyle(size > 40 ? 3 : 2, border).strokeRoundedRect(x - h, y - h, h * 2, h * 2, r);
  return g;
}
const BTN_COL = { melee: 0xd9873a, ranged: 0x7aa83a, siege: 0x8a7a6a, cm: 0x4aa8e8, dazzle: 0x9a56d8, kez: 0x3a6ad8 };
function makePortraits(scene) {
  if (scene.textures.exists('pic_melee_1')) return;
  const ctx = Object.create(Battle.prototype);
  ctx.g = scene.make.graphics({ x: 0, y: 0 }, false);
  ctx.time = { now: 0 };
  for (const id of Object.keys(HEADS)) for (const dir of [1, -1]) {
    const u = { id, t: TYPES[id], dir, x: 100, hp: TYPES[id].hp, walk: 1.2, attacking: false, swing: 0, anim: 0, cd: 0, cdMax: 1,
                cast: 0, castKind: '', slowT: 0, rootT: 0, dying: 0, mslowT: 0, graveT: 0 };
    ctx.g.clear();
    ({ melee: ctx.drawMelee, ranged: ctx.drawRanged, siege: ctx.drawSiege, cm: ctx.drawCM, dazzle: ctx.drawDazzle, kez: ctx.drawKez })[id].call(ctx, u);
    ctx.g.generateTexture(`pic_${id}_${dir}`, 200, GROUND + 10);
  }
  ctx.g.destroy();
}
// a head portrait of unit `id` for side `dir`, centred at (x, y), `size` pixels across
function unitPic(scene, id, dir, x, y, size) {
  const [hx, hy, box] = HEADS[id], cx = 100 + dir * hx * S, cy = GROUND + hy * S;
  return scene.add.image(x, y, `pic_${id}_${dir}`).setCrop(cx - box / 2, cy - box / 2, box, box)
    .setOrigin(cx / 200, cy / (GROUND + 10)).setScale(size / box);
}

// ---------- Multiplayer connection (to the PC's server, which passes messages between the two devices) ----------
const NET = {
  ws: null, role: null, peers: 0, addrs: [], onmsg: null,
  connect() {
    if (this.ws) return;
    const ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/mp');
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'hello') { this.role = m.role || null; this.addrs = m.addrs || []; }
      if (m.type === 'peers') this.peers = m.n;
      if (this.onmsg) this.onmsg(m);
    };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.peers = 0; this.role = null; if (this.onmsg) this.onmsg({ type: 'closed' }); };
  },
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); },
  want(role) { this.wanted = role; if (this.ws && this.ws.readyState === 1) this.send({ type: 'want', role }); else if (this.ws) this.ws.addEventListener('open', () => this.send({ type: 'want', role }), { once: true }); },
  close() { const ws = this.ws; this.ws = null; this.role = null; this.peers = 0; this.onmsg = null; if (ws) ws.close(); },
};

// ---------- Multiplayer lobby: wait for the second device, host picks a side and starts ----------
class Lobby extends Phaser.Scene {
  constructor() { super('Lobby'); }
  create(data) {
    this.side = (data && data.side) || 1;
    const T = (x, y, s, size, col = '#000', bold = true) => this.add.text(x, y, s, { fontFamily: 'Arial', fontSize: size + 'px', color: col, fontStyle: bold ? 'bold' : '', align: 'center' }).setOrigin(0.5);
    this.add.text(W / 2, 46, 'MULTIPLAYER', { fontFamily: 'Arial Black, Arial', fontSize: '40px', fontStyle: 'bold', color: '#f2c14e',
      stroke: '#1b1b1f', strokeThickness: 8 }).setOrigin(0.5).setShadow(3, 4, '#00000066', 2, true, true);
    this.status = T(W / 2, 105, 'Connecting...', 20, '#333');
    this.help = T(W / 2, 150, '', 15, '#555', false);
    this.g = this.add.graphics();
    makePortraits(this);
    this.cards = [[1, W / 2 - 150, 'RADIANT', 0x3cb043], [-1, W / 2 + 150, 'DIRE', 0xd83a22]].map(([side, x, name, col]) => {
      const r = this.add.rectangle(x, 260, 240, 90).setInteractive({ useHandCursor: true });
      r.on('pointerdown', () => { if (NET.role === 'host') this.side = side; });
      picFrame(this, x - 78, 260, 56, col); unitPic(this, 'melee', side, x - 78, 260, 56);
      T(x + 30, 248, name, 24, side === 1 ? '#2a7a22' : '#a02010');
      const who = T(x + 30, 278, '', 14, '#333', false);
      return { side, x, col, who };
    });
    this.startBtn = makeButton(this, W / 2, 380, 240, 60, 'START', () => this.begin(), 30, 0xffe680);
    this.hostBtn = makeButton(this, W / 2 - 130, 380, 220, 60, 'Host game', () => NET.want('host'), 26, 0xffe680);
    this.joinBtn = makeButton(this, W / 2 + 130, 380, 220, 60, 'Join game', () => NET.want('guest'), 26, 0xc8f0b0);
    makeButton(this, W / 2, 460, 160, 44, 'Back', () => { NET.close(); this.scene.start('Menu', { side: this.side }); }, 18, 0xbfe0ff);
    NET.onmsg = m => this.onNet(m);
    NET.connect();
    this.refresh();
  }
  onNet(m) {
    if (m.type === 'full') this.full = true;
    if (m.type === 'taken') this.taken = m.role;
    if (m.type === 'start' && NET.role === 'guest') this.scene.start('Battle', { mp: 'guest', side: -m.side });
    if (m.type === 'side' && NET.role === 'guest') this.side = -m.side;
    this.refresh();
  }
  begin() {
    if (NET.role !== 'host' || NET.peers < 2) return;
    NET.send({ type: 'start', side: this.side });
    this.scene.start('Battle', { mp: 'host', side: this.side });
  }
  refresh() {
    const host = NET.role === 'host', ready = NET.peers >= 2;
    if (this.full) { this.status.setText('Two devices are already playing. Try again later.'); this.help.setText(''); }
    else if (!NET.ws) { this.status.setText("Can't reach the game server.\nMake sure start.bat is running (close it and open it again if you just updated)."); this.help.setText(''); }
    else if (!NET.role) { this.status.setText(this.taken === 'host' ? 'Someone is already hosting - press Join game.' : this.taken ? 'Someone already joined - press Host game.' : 'One device presses Host game, the other presses Join game.'); this.help.setText('Both devices must be on the same Wi-Fi. The PC makes the best host.'); }
    else if (!ready) {
      this.status.setText(host ? 'Hosting! Waiting for the other player to join...' : 'Joined! Waiting for a host...');
      this.help.setText('On the other device (same Wi-Fi), open one of these and press Multiplayer:\n' + (NET.addrs.join('   ') || location.origin));
    } else {
      this.status.setText(host ? 'Both players connected! Pick your side and press START.' : 'Connected! Waiting for the other player to start...');
      this.help.setText(host ? '' : 'The other player picks the sides.');
    }
    this.startBtn.forEach(o => o.setVisible(host && ready));
    [...this.hostBtn, ...this.joinBtn].forEach(o => o.setVisible(!!NET.ws && !NET.role && !this.full));
  }
  update() {
    const g = this.g, host = NET.role === 'host';
    g.clear();
    for (const c of this.cards) {
      const mine = c.side === this.side;
      roundBox(g, 240, 90, lighten(c.col, mine ? 0.62 : 0.85), { x: c.x, y: 260, r: 18, border: mine ? c.col : 0x1b1b1f, line: mine ? 6 : 2.5 });
      c.who.setText(NET.peers < 2 ? '' : mine ? 'You' : 'Other player');
    }
    if (host && this.sentSide !== this.side && NET.peers >= 2) { this.sentSide = this.side; NET.send({ type: 'side', side: this.side }); }
    if (NET.peers < 2) this.sentSide = null;
  }
}

// ---------- Start menu: pick a side and a level ----------
class Menu extends Phaser.Scene {
  constructor() { super('Menu'); }
  create(data) {
    this.side = (data && data.side) || 1;
    this.level = (data && data.level) || 0;
    const T = (x, y, str, size, col = '#000', bold = true) => this.add.text(x, y, str, { fontFamily: 'Arial', fontSize: size + 'px', color: col, fontStyle: bold ? 'bold' : '', align: 'center' }).setOrigin(0.5);
    makePortraits(this);
    this.add.text(W / 2, 46, 'DOTA 2D WARS', { fontFamily: 'Arial Black, Arial', fontSize: (W < 1000 ? 40 : 50) + 'px', fontStyle: 'bold', color: '#f2c14e',
      stroke: '#1b1b1f', strokeThickness: 8 }).setOrigin(0.5).setShadow(3, 4, '#00000066', 2, true, true);
    // hero portraits beside the title (only when the screen is wide enough)
    if (W >= 1120) ['cm', 'dazzle', 'kez'].forEach((id, i) => {
      for (const side of [-1, 1]) {
        const x = W / 2 + side * (275 + i * 48);
        picFrame(this, x, 46, 38, 0xf2c14e);
        unitPic(this, id, side === -1 ? 1 : -1, x, 46, 38);
      }
    });
    T(W / 2, 92, 'Choose your side', 20, '#444');
    this.g = this.add.graphics();
    this.cards = [[1, W / 2 - 160, 'RADIANT', 0x3cb043], [-1, W / 2 + 160, 'DIRE', 0xd83a22]].map(([side, x, name, col]) => {
      const r = this.add.rectangle(x, 170, 260, 110).setInteractive({ useHandCursor: true });
      r.on('pointerdown', () => this.pickSide(side));
      r.on('pointerover', () => this.hover = 'side' + side).on('pointerout', () => this.hover = null);
      picFrame(this, x - 86, 170, 70, col);
      unitPic(this, 'melee', side, x - 86, 170, 70);
      T(x + 30, 150, name, 30, side === 1 ? '#2a7a22' : '#a02010');
      T(x + 30, 192, side === 1 ? 'Start on the left' : 'Start on the right', 15, '#333', false);
      return { side, x, col };
    });
    T(W / 2, 255, 'Choose a level', 20, '#444');
    // level boxes: 3 per row, each shows portraits of the enemies in that level
    this.lvls = LEVELS.map((L, i) => {
      const bw = Math.min(200, (W - 40) / 4 - 10), x = W / 2 + (i % 4 - 1.5) * (bw + 10), y = 292 + Math.floor(i / 4) * 56;
      const r = this.add.rectangle(x, y, bw, 50).setInteractive({ useHandCursor: true });
      r.on('pointerdown', () => { this.level = i; });
      r.on('pointerover', () => this.hover = 'lvl' + i).on('pointerout', () => this.hover = null);
      T(x, y - 12, L.name, 16);
      const who = Object.keys(L.mix).filter(id => L.mix[id] > 0);
      who.forEach((id, j) => {
        const px = x + (j - (who.length - 1) / 2) * Math.min(25, (bw - 16) / who.length);
        picFrame(this, px, y + 11, 18, TYPES[id].hero ? 0xd9a400 : 0x1b1b1f);
        unitPic(this, id, -this.side, px, y + 11, 18);
      });
      return { x, y, bw };
    });
    makeButton(this, W / 2, 468, 240, 56, 'START', () => this.start(), 32, 0xffe680);
    makeButton(this, W / 2 - 240, 468, 180, 48, 'Multiplayer', () => this.scene.start('Lobby', { side: this.side }), 20, 0xc8f0b0);
    makeButton(this, W / 2 + 240, 468, 180, 48, 'Demo Mode', () => this.scene.start('Battle', { side: this.side, level: this.level, demo: true }), 20, 0xd8ecff);
    T(W / 2, 520, 'Arrows: side  -  1 to 9, 0: level  -  Enter: start  -  F: full screen  -  Demo Mode: free units, no win/lose', 14, '#666', false);
    const [fr] = makeButton(this, W - 72, 30, 124, 36, 'Full screen', () => {}, 16);
    fr.on('pointerup', () => window.toggleFull && window.toggleFull());
    const k = this.input.keyboard;
    k.on('keydown-LEFT', () => this.pickSide(1)); k.on('keydown-RIGHT', () => this.pickSide(-1));
    ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'ZERO'].forEach((key, i) => k.on('keydown-' + key, () => { if (i < LEVELS.length) this.level = i; }));
    k.on('keydown-ENTER', () => this.start()); k.on('keydown-SPACE', () => this.start());
  }
  start() { this.scene.start('Battle', { side: this.side, level: this.level }); }
  layout() { this.scene.restart({ side: this.side, level: this.level }); }
  pickSide(side) { if (side !== this.side) { this.side = side; this.layout(); } }   // redraw: level portraits show the other team
  update() {
    const g = this.g;
    g.clear();
    // rounded side cards (team tint) and level boxes; the chosen one gets a thick coloured border
    for (const c of this.cards) {
      const on = c.side === this.side;
      roundBox(g, 260, 110, lighten(c.col, on ? 0.62 : 0.8), { x: c.x, y: 170, r: 18, hover: this.hover === 'side' + c.side && !on,
        border: on ? c.col : 0x1b1b1f, line: on ? 6 : 2.5 });
    }
    this.lvls.forEach((l, i) => {
      const on = i === this.level;
      roundBox(g, l.bw, 50, on ? 0xfff1c4 : 0xffffff, { x: l.x, y: l.y, r: 14, hover: this.hover === 'lvl' + i && !on,
        border: on ? 0xd9a400 : 0x1b1b1f, line: on ? 5 : 2.5 });
    });
  }
}

class Battle extends Phaser.Scene {
  constructor() { super('Battle'); }

  create(data) {
    this.me = (data && data.side) || 1;   // 1 = Radiant (left), -1 = Dire (right)
    this.lvl = (data && data.level) || 0;
    this.demo = !!(data && data.demo);    // Demo Mode: free units, no cooldowns, nobody wins or loses
    this.spawnSide = this.me;             // in Demo Mode you can also spawn enemy units
    this.waves = !this.demo;              // enemy waves (Demo Mode starts with them off)
    this.L = LEVELS[this.lvl];
    this.units = [];
    this.shots = [];
    this.fx = [];      // visual effects (nova blasts, ice shatter, shadow wave, slashes)
    this.later = [];   // things that happen after a short delay
    this.gold = START_GOLD;
    this.cool = {};
    this.enemyTimer = this.L.first;
    this.enemyDelay = this.L.delay;
    this.over = false;
    this.gameT = 0;                                       // game clock (ms)
    this.upg = { 1: newUpg(), '-1': newUpg() };          // each side's upgrades
    this.upOpen = false;
    this.paused = false;
    this.fort = { 1: { cd: 0, t: 0 }, '-1': { cd: 0, t: 0 } };   // Fortify: cooldown and time left (ms)
    // Multiplayer: 'host' runs the battle (and keeps the other player's gold), 'guest' only sends purchases and shows what the host sends
    this.mp = (data && data.mp) || null;
    this.nextUid = 1;
    if (this.mp) {
      this.waves = false;                        // no computer enemy: the other player is the enemy
      this.gold2 = START_GOLD; this.cool2 = {};  // the guest's gold and cooldowns (host keeps them)
      this.events = []; this.netT = 0; this.lastSnap = 0;
      NET.onmsg = m => this.onNet(m);
    }
    if (this.mp === 'host') {   // keep the battle running for the other player even when this tab is minimized
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'])));
      w.onmessage = () => { if (document.hidden && this.sys.isActive()) this.update(0, 50); };
      this.sys.events.once('shutdown', () => w.terminate());
    }

    // buildings: an ancient and a tower for each side
    const mk = (side, kind) => {
      const tw = kind === 'tower', anc = side === 1 ? P_X : E_X;
      return { building: true, side, kind, x: tw ? anc + side * TOWER_GAP : anc,
               hp: tw ? TOWER.hp : ANCIENT_HP, max: tw ? TOWER.hp : ANCIENT_HP,
               armor: tw ? TOWER.armor : ANCIENT_ARMOR, front: tw ? TOWER_FRONT : ANC_FRONT, cd: 0, target: null };
    };
    this.bld = [mk(1, 'ancient'), mk(1, 'tower'), mk(-1, 'ancient'), mk(-1, 'tower')];

    this.g = this.add.graphics();
    this.ghostG = this.add.graphics();   // see-through layer (Kez's dash ghost)
    this.ui = this.add.graphics().setScrollFactor(0);
    const txt = { fontFamily: 'Arial', fontSize: '20px', color: '#000', align: 'center' };
    this.goldText = this.add.text(20, 14, '', { ...txt, fontSize: '20px' }).setScrollFactor(0);
    this.add.text(20, 42, this.mp ? 'MULTIPLAYER' : this.demo ? 'DEMO MODE' : this.L.name,
      { ...txt, fontSize: '16px', color: this.mp ? '#2a7a22' : this.demo ? '#1a5fb4' : '#555' }).setScrollFactor(0);

    // Spawn buttons + keys: coloured buttons with the unit's head portrait (drawn in draw())
    makePortraits(this);
    this.buttons = [];
    const ids = Object.keys(TYPES), bw = 210, gap = 230;
    ids.forEach((id, i) => {
      const t = TYPES[id];
      this.cool[id] = 0;
      if (this.mp) this.cool2[id] = 0;
      const x = W / 2 + (i - (ids.length - 1) / 2) * gap, y = H - 45;
      const r = this.add.rectangle(x, y, bw, 64).setScrollFactor(0).setInteractive({ useHandCursor: true });
      const pic = unitPic(this, id, this.me, x, y, 46).setScrollFactor(0);
      const label = this.add.text(x, y, '', { ...txt, fontSize: '16px', fontStyle: 'bold', color: '#fff', stroke: '#1b1b1f', strokeThickness: 4 })
        .setOrigin(0.5).setScrollFactor(0);
      const b = { id, t, x, y, w: bw, r, pic, label, n: i + 1, hover: false, flash: 0 };
      r.on('pointerdown', () => this.buy(id));
      r.on('pointerover', () => b.hover = true).on('pointerout', () => b.hover = false);
      this.input.keyboard.on('keydown-' + t.key, () => this.buy(id));
      this.buttons.push(b);
    });
    this.input.keyboard.on('keydown-SPACE', () => { if (this.over && !this.mp) this.restart(); });
    this.input.keyboard.on('keydown-R', () => { if (!this.mp) this.restart(); });
    this.input.keyboard.on('keydown-ESC', () => this.toMenu());
    this.topBtns = [
      [makeButton(this, 0, 28, 74, 36, 'Pause [P]', () => this.togglePause(), 14, 0xd8f0c8), this.mp ? 232 : 332],
      [makeButton(this, 0, 28, 60, 36, 'Full', () => {}, 16), this.mp ? 140 : 240],
      [makeButton(this, 0, 28, 80, 36, 'Menu', () => this.toMenu(), 15, 0xbfe0ff), 50],
    ];
    if (!this.mp) this.topBtns.splice(1, 0, [makeButton(this, 0, 28, 100, 36, 'Restart [R]', () => this.restart(), 15, 0xffc98a), 150]);
    this.topBtns[1][0][0].on('pointerup', () => window.toggleFull && window.toggleFull());
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    if (this.demo) {   // Demo Mode switches: which side the buttons spawn for, and enemy waves on/off
      const sideBtn = makeButton(this, 0, 72, 200, 34, '', () => { this.spawnSide = -this.spawnSide; this.demoLabels(); }, 15, 0xd8ecff);
      const waveBtn = makeButton(this, 0, 110, 200, 34, '', () => { this.waves = !this.waves; this.demoLabels(); }, 15, 0xd8ecff);
      this.topBtns.push([sideBtn, 110], [waveBtn, 110]);
      this.demoText = [sideBtn[1], waveBtn[1]];
      this.demoLabels();
    }
    this.topBtns.forEach(([objs]) => objs.forEach(o => o.setScrollFactor(0)));
    this.endBtns = [];

    // Game clock + Upgrades button and panel (cards for gold income, gold cap, cooldowns, creep tiers, hero levels)
    this.timeText = this.add.text(20, 62, '', { ...txt, fontSize: '16px', color: '#333' }).setScrollFactor(0);
    this.upBtn = makeButton(this, 95, 104, 170, 38, '', () => this.toggleUp(), 15, 0xffe680);
    this.upBtn.forEach(o => o.setScrollFactor(0));
    this.input.keyboard.on('keydown-U', () => this.toggleUp());
    this.input.keyboard.on('keydown-T', () => this.fortify());
    this.add.circle(215, 104, 27).setScrollFactor(0).setInteractive({ useHandCursor: true }).on('pointerdown', (p, x, y, e) => { e && e.stopPropagation && e.stopPropagation(); this.fortify(); });
    this.fortText = this.add.text(215, 140, '', { ...txt, fontSize: '12px', fontStyle: 'bold', color: '#3a3320' }).setOrigin(0.5).setScrollFactor(0);
    this.pauseText = this.add.text(W / 2, 200, 'PAUSED', { ...txt, fontSize: '52px', fontStyle: 'bold', color: '#fff', stroke: '#1b1b1f', strokeThickness: 8 }).setOrigin(0.5).setScrollFactor(0).setDepth(20).setVisible(false);
    this.upG = this.add.graphics().setScrollFactor(0).setDepth(10);
    const cw = Math.min(240, (W - 60) / 3 - 8), ch = 66, top = 82;
    this.upBox = { w: cw * 3 + 16 + 24, h: 36 + 4 * (ch + 8) + 8, top, cw, ch };
    this.upObjs = [this.add.text(W / 2, top + 18, 'UPGRADES', { ...txt, fontSize: '20px', fontStyle: 'bold', color: '#f2c14e', stroke: '#1b1b1f', strokeThickness: 5 }).setOrigin(0.5)];
    const close = this.add.text(W / 2 + this.upBox.w / 2 - 22, top + 18, '✕', { ...txt, fontSize: '22px', fontStyle: 'bold', color: '#fff' }).setOrigin(0.5)
      .setInteractive({ useHandCursor: true }).on('pointerdown', (p, x, y, e) => { e && e.stopPropagation && e.stopPropagation(); this.toggleUp(); });
    this.upObjs.push(close);
    this.upCards = UPG_KEYS.map((key, i) => {
      const cx = i === 9 ? W / 2 : W / 2 + ((i % 3) - 1) * (cw + 8), cy = top + 36 + Math.floor(i / 3) * (ch + 8) + ch / 2;
      const unit = !!TYPES[key];
      const hit = this.add.rectangle(cx, cy, cw, ch).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', (p, x, y, e) => { e && e.stopPropagation && e.stopPropagation(); this.upgrade(key); });
      const label = this.add.text(cx - cw / 2 + 56, cy, '', { ...txt, fontSize: '13px', align: 'left', color: '#1b1b1f', lineSpacing: 1 }).setOrigin(0, 0.5);
      const pic = unit ? unitPic(this, key, this.me, cx - cw / 2 + 26, cy - 7, 34) : null;
      const card = { key, cx, cy, hit, label, pic, unit };
      this.upObjs.push(hit, label, ...(pic ? [pic] : []));
      return card;
    });
    this.upObjs.forEach(o => o.setScrollFactor(0).setDepth(11).setVisible(false));
    this.upCards.forEach(c => c.hit.setDepth(12));

    // camera: drag, wheel, arrow keys / A-D
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD, H);
    if (this.me === -1) cam.scrollX = WORLD - W;
    this.keys = this.input.keyboard.addKeys('LEFT,RIGHT,A,D');
    this.input.on('pointermove', p => { if (p.isDown && p.downY < H - 80) cam.scrollX -= p.x - p.prevPosition.x; });
    this.input.on('wheel', (p, o, dx, dy) => { cam.scrollX += dx + dy; });

    const lbl = { fontFamily: 'Arial', fontSize: '15px', color: '#000' };
    for (const b of this.bld) {
      const name = (b.side === 1 ? 'Radiant ' : 'Dire ') + (b.kind === 'tower' ? 'Tower' : 'Ancient') + (b.side === this.me ? ' (You)' : '');
      this.add.text(b.x, GROUND - (b.kind === 'tower' ? 238 : 202), name, lbl).setOrigin(0.5);
    }
    this.msg = this.add.text(W / 2, 180, '', { ...txt, fontSize: '48px' }).setOrigin(0.5).setScrollFactor(0);
    this.layout();
  }

  // place the on-screen buttons for the current screen width (also called when the screen changes)
  layout() {
    const n = this.buttons.length, gap = Math.min(230, (W - 20) / n), bw = gap - 14;
    this.buttons.forEach((b, i) => {
      b.x = W / 2 + (i - (n - 1) / 2) * gap; b.w = bw;
      b.r.setPosition(b.x, b.y).setSize(bw, 64);
      b.r.input.hitArea.setTo(0, 0, bw, 64);
      b.compact = bw < 150;   // narrow screens: portrait on top, text below
      if (b.compact) {
        b.pic.setPosition(b.x, b.y - 15).setScale(28 / HEADS[b.id][2]);
        b.label.setPosition(b.x, b.y + 15).setFontSize(12).setStroke('#1b1b1f', 3);
      } else {
        b.pic.setPosition(b.x - bw / 2 + 32, b.y).setScale(46 / HEADS[b.id][2]);
        b.label.setPosition(b.x + 30, b.y).setFontSize(bw < 190 ? 14 : 16).setStroke('#1b1b1f', 4);
      }
    });
    this.topBtns.forEach(([objs, fromRight]) => objs.forEach(o => o.setX(W - fromRight)));
    this.msg.setX(W / 2);
    this.endBtns.forEach(([objs, off]) => objs.forEach(o => o.setX(W / 2 + off)));
    const cam = this.cameras.main;
    cam.setSize(W, H);
    cam.scrollX = Phaser.Math.Clamp(cam.scrollX, 0, WORLD - W);
  }

  demoLabels() {
    this.demoText[0].setText('Spawning for: ' + (this.spawnSide === this.me ? 'My side' : 'Enemy side'));
    this.demoText[1].setText('Enemy waves: ' + (this.waves ? 'On' : 'Off'));
  }

  // ---------- Multiplayer ----------
  onNet(m) {
    if (m.type === 'buy' && this.mp === 'host') this.buyFor(m.id);
    else if (m.type === 'upg' && this.mp === 'host') this.upgrade(m.key, -this.me);
    else if (m.type === 'pause' && this.mp === 'host') this.togglePause();
    else if (m.type === 'fort' && this.mp === 'host') this.fortify(-this.me);
    else if (m.type === 'snap' && this.mp === 'guest') this.applySnap(m);
    else if (m.type === 'spawn' && this.mp === 'guest' && !this.units.some(u => u.uid === m.uid)) this.spawn(m.id, m.dir, m);
    else if (m.type === 'over' && this.mp === 'guest') { if (!this.over) this.end(m.win === this.me); }
    else if (m.type === 'start' && this.mp === 'guest') this.scene.start('Battle', { mp: 'guest', side: -m.side });
    else if (m.type === 'left' || m.type === 'closed') this.peerGone();
  }
  // host: the guest asked to buy a unit (the guest's gold and cooldowns are kept here)
  buyFor(id) {
    if (!TYPES[id]) return;
    const side = -this.me, t = typeOf(id, this.upg[side][id]);
    if (this.over || this.gold2 < t.cost || this.cool2[id] > 0) return;
    this.gold2 -= t.cost; this.cool2[id] = t.cd * this.cdMult(side);
    this.spawn(id, side);
  }
  // host -> guest: everything the guest needs to draw the battle (numbers rounded to keep it small)
  sendSnap() {
    // compact correction: [uid, kind, side, tier, x, hp] per unit, plus buildings, the guest's gold/cooldowns/upgrades, clock, pause, fortify
    const ids = Object.keys(TYPES);
    NET.send({ type: 'snap', u: this.units.filter(u => u.hp > 0).map(u => [u.uid, ids.indexOf(u.id), u.dir, u.lvl, Math.round(u.x), Math.round(u.hp)]),
      b: this.bld.map(b => Math.round(b.hp)), g2: Math.floor(this.gold2), c2: this.cool2, up2: this.upg[-this.me], up1: this.upg[this.me],
      gt: Math.round(this.gameT), p: this.paused ? 1 : 0, fo: this.fort, e: this.events });
    this.events = [];
  }
  // host: tell the guest about a new unit right away, with the same id and speed so both screens match
  netSpawn(u) { if (this.mp === 'host') NET.send({ type: 'spawn', id: u.id, dir: u.dir, uid: u.uid, lvl: u.lvl, spd: u.spd }); }
  // guest: blend the host's numbers into the local battle
  applySnap(m) {
    const ids = Object.keys(TYPES), seen = new Set();
    for (const [uid, k, dir, lvl, x, hp] of m.u) {
      seen.add(uid);
      let u = this.units.find(o => o.uid === uid);
      if (!u) { this.spawn(ids[k], dir, { uid, lvl, spd: TYPES[ids[k]].speed }); u = this.units[this.units.length - 1]; u.x = x; }
      if (u.hp > 0 || !u.dying) { u.hp = Math.min(u.t.hp, hp); u.dead = false; }
      const d = x - u.x;
      if (Math.abs(d) > 150) u.x = x; else u.corr = d;
    }
    // units the host no longer has: start their death if they are still standing here
    for (const u of this.units) if (!seen.has(u.uid) && u.hp > 0 && this.gameT - (u.born || 0) > 600) { this.netKill = true; this.hurt(u, 1e9, -u.dir); this.netKill = false; }
    m.b.forEach((hp, i) => this.bld[i].hp = hp);
    this.gold = m.g2; this.cool = m.c2; this.upg[this.me] = m.up2; this.upg[-this.me] = m.up1; this.gameT = m.gt;
    this.paused = !!m.p; this.fort = m.fo;
    for (const e of m.e || []) {
      if (e.k === 'gold') this.reward(e.x, e.y, e.a, true);
      if (e.k === 'shake') this.cameras.main.shake(180, 0.005);
    }
  }  peerGone() {
    if (this.over) return;
    this.end(null);
    this.msg.setText('Other player left').setColor('#555').setFontSize(36);
  }

  // ---------- Pause and Fortify ----------
  togglePause() {
    if (this.over) return;
    if (this.mp === 'guest') return NET.send({ type: 'pause' });
    this.paused = !this.paused;
  }
  // Fortify: this side's tower and Ancient can't be damaged for a few seconds
  fortify(side = this.me) {
    if (this.over || this.paused) return;
    if (this.mp === 'guest' && side === this.me) return NET.send({ type: 'fort' });
    const f = this.fort[side];
    if (f.cd > 0 || f.t > 0) return;
    f.t = FORT.dur; f.cd = FORT.cd;
  }
  enemyFortify() {   // the computer fortifies when its tower or Ancient is low
    const s = -this.me, f = this.fort[s];
    if (f.cd > 0 || f.t > 0) return;
    if (this.bld.some(b => b.side === s && b.hp > 0 && b.hp < b.max * 0.4)) this.fortify(s);
  }
  drawFortify() {
    const g = this.ui, f = this.fort[this.me], x = 215, y = 104, r = 23, ready = f.cd <= 0 && f.t <= 0;
    g.fillStyle(0x000000, 0.3).fillCircle(x + 2, y + 3, r + 3);
    g.fillStyle(0xd8c48a).fillCircle(x, y, r + 3);
    g.fillStyle(0x2c2a22).fillCircle(x, y, r - 2);
    const C = ready ? 0xe2cf92 : 0x8a8064;   // rook
    g.fillStyle(C).fillRect(x - 7, y - 10, 14, 18).fillRect(x - 10, y + 8, 20, 5).fillRect(x - 9, y - 16, 18, 7);
    g.fillStyle(0x2c2a22).fillRect(x - 4, y - 16, 3, 4).fillRect(x + 1, y - 16, 3, 4);
    if (f.t > 0) g.lineStyle(4, 0xffffff, 0.9).strokeCircle(x, y, r + 3);
    else if (!ready) {   // cooldown: dark sweep that shrinks as it comes back
      g.fillStyle(0x000000, 0.55).slice(x, y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (f.cd / FORT.cd), false).fillPath();
    }
    const s = Math.ceil(f.cd / 1000);
    this.fortText.setText(f.t > 0 ? 'ON' : ready ? 'Fortify [T]' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
  }
  // Super / Mega creeps get extra armour and better weapons drawn over them
  drawGear(u) {
    const l = Math.min(2, u.lvl || 0), P = this.tf(u), g = this.g, C = palOf(u), team = TEAM[u.dir].accent, GOLD = 0xf2c14e;
    const ell = (x, y, rx, ry, fill, line = OUT) => { const c = P(x, y); g.fillStyle(fill).fillEllipse(c.x, c.y, rx * 2 * S, ry * 2 * S).lineStyle(2.5, line).strokeEllipse(c.x, c.y, rx * 2 * S, ry * 2 * S); };
    if (u.id === 'melee') {
      // shoulder plate with spikes
      this.shape(P, [[-12, -50], [0, -56], [8, -50], [4, -42], [-10, -42]], C.metal);
      if (l > 1) for (const sx of [-8, -2, 4]) this.shape(P, [[sx - 2, -53], [sx, -63], [sx + 2, -53]], GOLD);
      // shield on the front arm: round buckler (Super), large kite shield with gold rim (Mega)
      if (l > 1) { this.shape(P, [[8, -52], [26, -52], [28, -30], [17, -14], [6, -30]], team); this.shape(P, [[12, -48], [22, -48], [23, -32], [17, -21], [11, -32]], GOLD); }
      else ell(18, -36, 10, 12, team, OUT), ell(18, -36, 4, 4, GOLD);
      if (l > 1) { const a = P(2, -78), b = P(-14, -92); g.lineStyle(5 * S, team).lineBetween(a.x, a.y, b.x, b.y); }   // helmet plume
    } else if (u.id === 'ranged') {
      this.shape(P, [[-10, -50], [2, -55], [8, -48], [0, -42], [-10, -43]], C.metal);   // shoulder guard
      if (l > 1) { for (const sx of [-6, 0, 6]) this.shape(P, [[sx - 2, -70], [sx, -80], [sx + 2, -70]], GOLD);   // golden crown on the hood
        const q = P(-14, -60); g.fillStyle(team, 0.8).fillCircle(q.x, q.y, 4 * S); }   // glowing quiver arrows
    } else if (u.id === 'siege') {
      this.shape(P, [[-26, -30], [10, -30], [12, -18], [-28, -18]], C.metalShade);   // iron plating on the cart
      for (const sx of [-20, -8, 4]) { const c = P(sx, -24); g.fillStyle(GOLD).fillCircle(c.x, c.y, 2 * S); }
      if (l > 1) { for (const sx of [-24, -12, 0]) this.shape(P, [[sx - 3, -30], [sx, -40], [sx + 3, -30]], C.metal);
        const a = P(-30, -30), b = P(-30, -66); g.lineStyle(3 * S, OUT).lineBetween(a.x, a.y, b.x, b.y); this.shape(P, [[-30, -66], [-14, -62], [-30, -56]], GOLD); }
    }
  }
  drawShields() {   // white shield bubble around a fortified side's tower and Ancient
    for (const b of this.bld) {
      const f = this.fort[b.side];
      if (f.t <= 0 || b.hp <= 0) continue;
      const a = Math.min(1, f.t / 400), tw = b.kind === 'tower', w = tw ? 120 : 210, h = tw ? 250 : 220;
      this.g.fillStyle(0xffffff, 0.16 * a).fillEllipse(b.x, GROUND - h / 2 + 10, w, h);
      this.g.lineStyle(4, 0xffffff, 0.85 * a).strokeEllipse(b.x, GROUND - h / 2 + 10, w, h);
      this.g.lineStyle(2, 0xdff2ff, 0.5 * a).strokeEllipse(b.x, GROUND - h / 2 + 10, w - 16, h - 16);
    }
  }

  // ---------- Upgrades ----------
  toggleUp() {
    if (!this.upReady() || this.over) return;
    this.upOpen = !this.upOpen;
    this.upObjs.forEach(o => o.setVisible(this.upOpen));
  }
  drawUpgrades() {
    const g = this.upG, ready = this.upReady(), side = this.demo ? this.spawnSide : this.me, up = this.upg[side];
    const left = Math.max(0, Math.ceil((UPG.unlock - this.gameT) / 1000));
    const canBuy = ready && !this.over && UPG_KEYS.some(k => up[k] < upgMax(k) && this.gold >= upgCost(k, up[k]) && upgCost(k, up[k]) <= this.capOf(this.me));
    this.upBtn[1].setText(ready ? (this.upOpen ? 'Close [U]' : 'Upgrades [U]') : 'Upgrades in 0:' + String(left).padStart(2, '0'))
      .setColor(ready ? (canBuy && !this.upOpen ? '#1a6a10' : '#1b1b1f') : '#777');
    g.clear();
    if (canBuy && !this.upOpen) {   // glow around the button when something can be bought
      const a = 0.45 + Math.sin(this.time.now / 180) * 0.3;
      g.lineStyle(4, 0x7cff5a, a).strokeRoundedRect(95 - 89, 104 - 23, 178, 46, 14);
    }
    if (this.over && this.upOpen) { this.upOpen = false; this.upObjs.forEach(o => o.setVisible(false)); }
    if (!this.upOpen) return;
    const B = this.upBox, x0 = W / 2 - B.w / 2, gold = Math.floor(this.gold), cap = this.capOf(this.me);
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x0 + 4, B.top + 5, B.w, B.h, 18);
    g.fillStyle(0x2a2420, 0.92).fillRoundedRect(x0, B.top, B.w, B.h, 18);
    g.lineStyle(3, 0xf2c14e).strokeRoundedRect(x0, B.top, B.w, B.h, 18);
    if (this.upFlash) this.upFlash.t = Math.max(0, this.upFlash.t - 0.04);
    for (const c of this.upCards) {
      const k = c.key, l = up[k], max = upgMax(k), done = l >= max, cost = this.demo ? 0 : upgCost(k, l);
      const tooBig = !done && cost > cap, short = !done && !tooBig && gold < cost;
      const fill = done ? 0xe8e0c8 : tooBig ? 0xb9b2a8 : short ? 0xf0c4bc : 0xc8f0b0;
      const hover = c.hit.input && c.hit.input.pointerOver ? 0.15 : 0, flash = this.upFlash && this.upFlash.key === k ? this.upFlash.t : 0;
      roundBox(g, B.cw, B.ch, lighten(fill, hover + flash * 0.6), { x: c.cx, y: c.cy, r: 12, border: done ? 0xd9a400 : 0x1b1b1f, line: done ? 3.5 : 2.5 });
      if (!c.unit) {   // little drawn icons: coin (income), coin stack (capacity), clock (cooldowns)
        const ix = c.cx - B.cw / 2 + 26, iy = c.cy - 7;
        if (k === 'income') { g.fillStyle(0xf2c14e).fillCircle(ix, iy, 15).lineStyle(2.5, 0x8a6a10).strokeCircle(ix, iy, 15); g.lineStyle(3, 0x8a6a10).lineBetween(ix - 6, iy, ix + 6, iy).lineBetween(ix, iy - 6, ix, iy + 6); }
        if (k === 'cap') for (let j = 0; j < 4; j++) g.fillStyle(0xf2c14e).fillEllipse(ix, iy + 10 - j * 7, 30, 10).lineStyle(2, 0x8a6a10).strokeEllipse(ix, iy + 10 - j * 7, 30, 10);
        if (k === 'tower') { g.fillStyle(0xe2cf92).fillRect(ix - 7, iy - 8, 14, 16).fillRect(ix - 10, iy + 8, 20, 5).fillRect(ix - 9, iy - 14, 18, 7); g.fillStyle(0x8a6a10).fillRect(ix - 4, iy - 14, 3, 4).fillRect(ix + 1, iy - 14, 3, 4); }
        if (k === 'cd') { g.fillStyle(0xdff2ff).fillCircle(ix, iy, 15).lineStyle(2.5, 0x2a5a8a).strokeCircle(ix, iy, 15); g.lineStyle(3, 0x2a5a8a).lineBetween(ix, iy, ix, iy - 10).lineBetween(ix, iy, ix + 7, iy + 3); }
      } else picFrame(this, c.cx - B.cw / 2 + 26, c.cy - 7, 34, TYPES[k].hero ? 0xf2c14e : 0x1b1b1f, g);
      for (let j = 0; j < max; j++) {   // level pips
        const px = c.cx - B.cw / 2 + 26 + (j - (max - 1) / 2) * 8, py = c.cy + B.ch / 2 - 8;
        g.fillStyle(j < l ? 0xf2c14e : 0xffffff, j < l ? 1 : 0.6).fillCircle(px, py, 3).lineStyle(1.2, 0x1b1b1f).strokeCircle(px, py, 3);
      }
      c.label.setText(this.upText(k, l, done, cost, tooBig, short, gold));
      c.label.setScale(Math.min(1, (B.cw - 62) / Math.max(1, c.label.width)));
    }
  }
  upText(k, l, done, cost, tooBig, short, gold) {
    let title, eff;
    if (k === 'income') { const a = this.incomeOf(this.me); title = 'Gold income'; eff = done ? a + ' gold/s' : `${a} → ${+(a + UPG.income.step).toFixed(1)} gold/s`; }
    else if (k === 'cap') { const a = UPG.cap.start + UPG.cap.step * l; title = 'Gold capacity'; eff = done ? a + ' gold' : `${a} → ${a + UPG.cap.step} gold`; }
    else if (k === 'cd') { const a = Math.round(UPG.cd.step * 100); title = 'Faster cooldowns'; eff = done ? `-${a * l}% spawn time` : `-${a * l}% → -${a * (l + 1)}% spawn time`; }
    else if (k === 'tower') { const a = Math.round(UPG.tower.step * 100); title = 'Tower attack'; eff = done ? `+${a * l}% damage` : `+${a * l}% → +${a * (l + 1)}% damage`; }
    else if (TYPES[k].hero) { title = TYPES[k].name + (done ? ' (max)' : ' → Lv' + (l + 2)); const H = UPG.per[k]; eff = done ? `Level ${l + 1}` : `+${Math.round(H.hp * 100)}% HP, +${Math.round(H.dmg * 100)}% dmg, +${Math.round(H.pow * 100)}% spell`; }
    else { const T = UPG.tier[Math.min(2, l + 1)], nm = TYPES[k].short; title = done ? 'Mega ' + nm + ' (max)' : T.tag + ' ' + nm + ' creeps'; eff = done ? 'Bigger and stronger' : `${Math.round(T.hp * 100)}% HP, ${Math.round(T.dmg * 100)}% dmg, +${T.armor} armor`; }
    const last = done ? 'MAXED' : this.demo ? 'FREE - tap to upgrade' : tooBig ? `${cost} gold - raise cap first` : short ? `${cost} gold (need ${cost - gold})` : `Upgrade: ${cost} gold`;
    return title + '\n' + eff + '\n' + last;
  }
  incomeOf(side) { return GOLD_PER_SEC + UPG.income.step * this.upg[side].income; }
  capOf(side) { return this.demo ? Infinity : UPG.cap.start + UPG.cap.step * this.upg[side].cap; }
  cdMult(side) { return Math.max(0.1, 1 - UPG.cd.step * this.upg[side].cd); }
  upReady() { return this.demo || this.gameT >= UPG.unlock; }
  // buy one upgrade level for a side (the player, or the guest in multiplayer)
  upgrade(key, side = this.me) {
    if (this.over || !this.upReady()) return;
    if (this.demo) side = this.spawnSide;
    const up = this.upg[side], l = up[key];
    if (l >= upgMax(key)) return;
    if (this.mp === 'guest') { if (this.gold >= upgCost(key, l)) NET.send({ type: 'upg', key }); return; }
    const cost = this.demo ? 0 : upgCost(key, l), g2 = this.mp && side !== this.me;
    if ((g2 ? this.gold2 : this.gold) < cost) return;
    if (g2) this.gold2 -= cost; else this.gold -= cost;
    up[key]++;
    if (side === this.me) this.upFlash = { key, t: 1 };
  }
  // the computer enemy upgrades by itself as time passes (faster on higher levels)
  enemyUpgrades() {
    const steps = ['melee', 'ranged', 'hero', 'siege', 'tower', 'melee', 'ranged', 'hero', 'siege', 'hero', 'tower'];
    const n = Math.min(steps.length, this.L.up0 + (this.L.upEvery ? Math.floor(this.gameT / this.L.upEvery) : 0)), up = this.upg[-this.me];
    if (n === this.enemySteps) return;
    this.enemySteps = n;
    for (const k of UPG_KEYS) up[k] = 0;
    for (const s of steps.slice(0, n)) { if (s === 'hero') { up.cm++; up.dazzle++; up.kez++; } else up[s]++; }
    if (n > this.L.up0) this.popText(this.cameras.main.scrollX + W / 2, 120, 'The enemy got stronger!', '#c0392b');
  }

  buy(id) {
    const t = typeOf(id, this.upg[this.me][id]);
    if (this.mp === 'guest') {   // the host decides; flash the button only if it looks affordable
      if (this.over || this.gold < t.cost || this.cool[id] > 0) return;
      const b = this.buttons.find(x => x.id === id); if (b) b.flash = 1;
      return NET.send({ type: 'buy', id });
    }
    if (this.demo) return this.spawn(id, this.spawnSide);   // free, no cooldown
    if (this.over || this.gold < t.cost || this.cool[id] > 0) return;
    const b = this.buttons.find(x => x.id === id); if (b) b.flash = 1;
    this.gold -= t.cost;
    this.cool[id] = t.cd * this.cdMult(this.me);
    this.spawn(id, this.me);
  }

  spawn(id, dir, net) {
    let lvl = net ? net.lvl : this.upg[dir][id];
    // the computer's upgraded creeps come mixed: half of them one tier lower, so its army grows stronger gradually
    if (!this.mp && !this.demo && dir === -this.me && lvl > 0 && !TYPES[id].hero && Math.random() < 0.5) lvl--;
    this.units.push({
      uid: net ? net.uid : this.nextUid++, id, lvl, t: typeOf(id, lvl), dir, x: dir === 1 ? P_X - SPAWN_BEHIND : E_X + SPAWN_BEHIND,
      hp: typeOf(id, lvl).hp, cd: Math.random() * 400, anim: 0,
      spd: net ? net.spd : typeOf(id, lvl).speed * (0.9 + Math.random() * 0.2),
      walk: Math.random() * 6, attacking: false, swing: 0,
      slowT: 0, rootT: 0, novaCd: 1500, cast: 0, castKind: '',
      mslowT: 0, mslowF: 1,                       // movement-only slow (Kez's Echo Slash)
      waveCd: 2000, graveCd: 0, graveT: 0,        // Dazzle
      slashCd: 1500, dash: 0, dying: 0, dieT: 0,  // Kez
      born: this.gameT
    });
    this.netSpawn(this.units[this.units.length - 1]);
  }

  // the building a unit of side `dir` must attack next: the enemy tower, then (once it falls) the ancient
  enemyStructure(dir) {
    const tower = this.bld.find(b => b.side === -dir && b.kind === 'tower');
    return tower.hp > 0 ? tower : this.bld.find(b => b.side === -dir && b.kind === 'ancient');
  }
  hitX(b, dir) { return b.x - dir * b.front; }

  update(time, delta) {
    const dt = delta / 1000;

    const k = this.keys, cam = this.cameras.main;
    if (k.LEFT.isDown || k.A.isDown) cam.scrollX -= 700 * dt;
    if (k.RIGHT.isDown || k.D.isDown) cam.scrollX += 700 * dt;

    if (this.mp === 'guest')   // the guest runs the battle too; the host's corrections are blended in gently
      for (const u of this.units) if (u.corr) { const m = u.corr * Math.min(1, dt * 6); u.x += m; u.corr -= m; }

    this.pauseText.setVisible(this.paused);
    if (this.paused) { if (this.mp === 'host' && (this.netT -= delta) <= 0) { this.netT = 100; this.sendSnap(); } return this.draw(); }
    if (!this.over) {
      this.gameT += delta;
      for (const s of [1, -1]) { const f = this.fort[s]; f.t = Math.max(0, f.t - delta); f.cd = Math.max(0, f.cd - delta); }
      if (!this.mp && !this.demo) this.enemyFortify();
      this.gold = Math.min(this.capOf(this.me), this.gold + this.incomeOf(this.me) * dt);
      if (!this.mp && !this.demo) this.enemyUpgrades();
      for (const id in this.cool) this.cool[id] = Math.max(0, this.cool[id] - delta);
      if (this.mp) {
        this.gold2 = Math.min(this.capOf(-this.me), this.gold2 + this.incomeOf(-this.me) * dt);
        for (const id in this.cool2) this.cool2[id] = Math.max(0, this.cool2[id] - delta);
        if (this.mp === 'host' && (this.netT -= delta) <= 0) { this.netT = 200; this.sendSnap(); }   // small correction 5 times a second
      }
      for (const l of this.later) if ((l.t -= delta) <= 0) l.fn();   // delayed hits (Echo Slash's 2nd wave)
      this.later = this.later.filter(l => l.t > 0);
      if (this.waves) this.enemyTimer -= delta;
      if (this.enemyTimer <= 0) {
        let id = pickMix(this.L.mix);   // enemy heroes are unique: only one of each alive at a time
        // enemy heroes: one of each at a time, and none in the first 90 seconds (the player needs a gold-cap upgrade first too)
        if (TYPES[id].hero && (this.gameT < 90000 || this.units.some(u => u.id === id && u.dir === -this.me && u.hp > 0))) id = 'melee';
        this.spawn(id, -this.me);
        this.enemyDelay = Math.max(this.L.min, this.enemyDelay - WAVE_SPEEDUP);
        this.enemyTimer = this.enemyDelay;
      }

      for (const u of this.units) this.think(u, delta, dt);
      for (const b of this.bld) if (b.kind === 'tower' && b.hp > 0) this.towerThink(b, delta);
      this.moveShots(dt);
      this.units = this.units.filter(u => u.hp > 0 || u.dying > 0);
      for (const f of this.fx) f.t += delta;
      this.fx = this.fx.filter(f => f.t < f.dur);

      if (this.demo || this.mp === 'guest') return this.draw();   // Demo Mode: nobody wins; multiplayer guest: the host decides
      const mine = this.bld.find(b => b.kind === 'ancient' && b.side === this.me);
      const theirs = this.bld.find(b => b.kind === 'ancient' && b.side === -this.me);
      if (theirs.hp <= 0) this.end(true);
      else if (mine.hp <= 0) this.end(false);
    }
    this.draw();
  }

  think(u, delta, dt) {
    const t = u.t;
    // Kez's last move: gather wind, spin the katana (damage), then fall
    if (u.dying > 0) {
      u.dieT += delta; u.dying -= delta;
      if (u.id === 'kez' && !u.dieHit && u.dieT >= KEZ.gather) { u.dieHit = true; this.kezSpin(u); }
      return;
    }
    // slow (Crystal Nova): everything runs at SLOW speed, so the animation visibly slows too
    if (u.slowT > 0) u.slowT -= delta;
    if (u.mslowT > 0) u.mslowT -= delta;
    const f = u.slowT > 0 ? SLOW : 1, mf = u.mslowT > 0 ? u.mslowF : 1;
    u.swing = Math.max(0, u.swing - dt * (u.id === 'siege' ? 2 : 4) * f);
    if (u.cast > 0) u.cast = Math.max(0, u.cast - dt * 1.4);
    if (u.id === 'cm') u.novaCd -= delta;
    if (u.id === 'dazzle') { u.waveCd -= delta; u.graveCd -= delta; if (u.graveT > 0) u.graveT -= delta; }
    if (u.id === 'kez') u.slashCd -= delta;
    // knockback: thrown up and backwards in an arc, tumbles, lands and staggers for a moment
    if (u.kbT !== undefined) {
      u.kbT += delta;
      const dur = 260 + u.kbDist * 2.2, p = Math.min(1, u.kbT / dur);
      if (p < 1) {
        u.x = Phaser.Math.Clamp(u.kbFrom + u.kbDir * u.kbDist * (1 - (1 - p) * (1 - p)), P_X - SPAWN_BEHIND, E_X + SPAWN_BEHIND);
        u.lift = Math.sin(p * Math.PI) * (14 + u.kbDist * 0.5);
      } else u.lift = 0;
      u.attacking = true;
      if (u.kbT < dur + 160) return;
      u.kbT = undefined;
    }
    // rooted (frozen feet): cannot move or attack
    if (u.rootT > 0) { u.rootT -= delta; u.attacking = true; return; }
    if (u.cast > 0.4) { u.attacking = true; return; }   // stands still while casting
    if (u.id === 'dazzle' && u.waveCd <= 0 && this.shadowWave(u)) return;

    let target = null, best = Infinity;
    for (const o of this.units) {
      if (o.dir === u.dir || o.hp <= 0) continue;
      const d = (o.x - u.x) * u.dir;
      if (d >= -5 && d < best) { best = d; target = o; }
    }
    const s = this.enemyStructure(u.dir);
    const sDist = (this.hitX(s, u.dir) - u.x) * u.dir;

    u.cd -= delta * f;
    if (u.id === 'cm' && u.novaCd <= 0 && target && best <= NOVA.cast) { this.castNova(u, target); return; }
    if (u.id === 'kez' && u.slashCd <= 0 && target && best <= KEZ.dash + KEZ.length * 0.5) { this.echoSlash(u); return; }
    let hit = null, chase = false;
    if (u.id === 'siege' && sDist <= t.range) hit = s;
    else if (target && best <= sDist && best <= t.range) hit = target;
    else if (sDist <= t.range) hit = s;

    if (hit && !chase) {
      u.attacking = true;
      if (u.cd <= 0) {
        u.cd = u.cdMax = t.bat * 1000 * (0.85 + Math.random() * 0.3); u.swing = 1; u.anim = Phaser.Math.Between(0, 2);
        if (u.id === 'siege') {
          this.shots.push({ kind: 'ball', x: u.x + u.dir * 36, y: GROUND - 53, vx: u.dir, vy: 0, dir: u.dir, target: hit, t, trail: [] });
        } else if (u.id === 'ranged') {
          this.shots.push({ kind: 'arrow', x: u.x + u.dir * 28, y: GROUND - 62, vx: u.dir, vy: 0, dir: u.dir, target: hit, t });
        } else if (u.id === 'cm') {
          this.shots.push({ kind: 'ice', x: u.x + u.dir * 30, y: GROUND - 95, vx: u.dir, vy: 0, dir: u.dir, target: hit, t, trail: [] });
        } else if (u.id === 'dazzle') {
          this.shots.push({ kind: 'shadow', x: u.x + u.dir * 30, y: GROUND - 90, vx: u.dir, vy: 0, dir: u.dir, target: hit, t, trail: [] });
        } else this.damage(hit, u.dir, t);
      }
    } else {
      u.attacking = false;
      u.x += u.dir * u.spd * f * mf * dt;
      u.walk += dt * 8 * f * mf;
    }
  }

  // Dazzle's Shadow Wave: heals himself plus up to N hurt allies nearby, heroes first
  shadowWave(u) {
    const near = this.units.filter(o => o !== u && o.dir === u.dir && o.hp > 0 && o.hp < o.t.hp && Math.abs(o.x - u.x) <= DAZZLE.radius);
    const foesClose = this.units.some(e => e.dir !== u.dir && e.hp > 0 && Math.abs(e.x - u.x) <= DAZZLE.dmgRadius);
    if (!near.length && u.hp >= u.t.hp && !foesClose) return false;
    Phaser.Utils.Array.Shuffle(near);
    near.sort((a, b) => (b.t.hero ? 1 : 0) - (a.t.hero ? 1 : 0));
    const picks = near.slice(0, DAZZLE.targets + Math.round(u.t.extra || 0));
    u.waveCd = Math.max(500, DAZZLE.waveCd - (u.t.cdCut || 0)); u.cast = 1; u.castKind = 'wave'; u.attacking = true; u.swing = 0;
    const pts = [u, ...picks.sort((a, b) => (a.x - b.x) * u.dir)];
    this.fx.push({ kind: 'wave', pts: pts.map(o => ({ x: o.x, h: o.t.hero ? 60 : 45 })), from: u.x + u.dir * 40, t: 0, dur: 700 });
    const hitOnce = new Set();
    for (const o of pts) {
      const amt = Math.round(o.t.hp * DAZZLE.heal * (u.t.pow || 1));
      o.hp = Math.min(o.t.hp, o.hp + amt);
      this.popText(o.x, GROUND - 105, '+' + amt, '#b04cff');
      // like Dota: the wave also hurts enemies standing next to each healed ally (each enemy once)
      for (const e of this.units) {
        if (e.dir === u.dir || e.hp <= 0 || hitOnce.has(e) || Math.abs(e.x - o.x) > DAZZLE.dmgRadius) continue;
        hitOnce.add(e);
        this.hurt(e, DAZZLE.dmg * (u.t.pow || 1) * (e.id === 'siege' ? SIEGE_MAGIC : 1), u.dir);
      }
    }
    return true;
  }

  // Kez's Echo Slash: Kez stays where he is while a ghost of him dashes forward.
  // The ghost's path and the area in front of it get slashed, then an echo slash hits again.
  echoSlash(u) {
    u.slashCd = Math.max(500, KEZ.cd - (u.t.cdCut || 0)); u.cast = 1; u.castKind = 'slash'; u.attacking = true; u.swing = 0;
    const lim = Math.max(0, (this.hitX(this.enemyStructure(u.dir), u.dir) - u.x) * u.dir - 20);
    const x0 = u.x, gx = u.x + u.dir * Math.min(KEZ.dash, lim), dir = u.dir;
    this.fx.push({ kind: 'ghost', x0, x1: gx, dir, t: 0, dur: 200 + KEZ.delay + 350 });
    const wave = n => () => {
      this.fx.push({ kind: 'slash', x: gx, dir, n, t: 0, dur: 380 });
      for (const o of this.units) {
        const d = (o.x - x0) * dir;
        if (o.dir === dir || o.hp <= 0 || d < -20 || d > (gx - x0) * dir + KEZ.length + (u.t.extra || 0)) continue;
        o.mslowT = KEZ.slowDur; o.mslowF = KEZ.slow;
        this.hurt(o, Phaser.Math.Between(u.t.dmg[0], u.t.dmg[1]) * KEZ.pct * (u.t.pow || 1) * armorMult(o.t.armor), dir);
      }
    };
    this.later.push({ t: 200, fn: wave(1) }, { t: 200 + KEZ.delay, fn: wave(2) });
  }

  // Kez dies: his katana spin hits every enemy around him
  kezSpin(u) {
    this.fx.push({ kind: 'spin', x: u.x, t: 0, dur: 600 });
    this.cameras.main.shake(180, 0.005);
    if (this.mp) this.events.push({ k: 'shake' });
    for (const o of this.units) {
      if (o.dir === u.dir || o.hp <= 0 || Math.abs(o.x - u.x) > KEZ.deathR) continue;
      this.hurt(o, KEZ.deathDmg * (u.t.pow || 1) * armorMult(o.t.armor), u.dir);
      o.mslowT = KEZ.slowDur; o.mslowF = KEZ.slow;                    // also slowed by the wind
      this.knock(o, Math.sign(o.x - u.x) || u.dir, KEZ.deathKnock * (o.t.hero ? 0.5 : 1));   // blown away from Kez
    }
  }

  popText(x, y, s, color) {
    const f = this.add.text(x, y, s, { fontFamily: 'Arial', fontSize: '17px', color, fontStyle: 'bold', stroke: '#fff', strokeThickness: 3 }).setOrigin(0.5);
    this.tweens.add({ targets: f, y: y - 30, alpha: 0, duration: 1000, onComplete: () => f.destroy() });
  }

  // Crystal Nova: blast of ice in front of her, damages and slows every enemy creep in the area
  castNova(u, target) {
    const cx = target.x + u.dir * 30;
    u.novaCd = Math.max(500, NOVA.cd - (u.t.cdCut || 0)); u.cast = 1; u.attacking = true; u.swing = 0;
    const spikes = Array.from({ length: 7 }, () => ({ x: (Math.random() * 2 - 1) * NOVA.radius * 0.9, h: 18 + Math.random() * 30, w: 5 + Math.random() * 6 }));
    this.fx.push({ kind: 'nova', x: cx, fromX: u.x + u.dir * 52, fromY: GROUND - 82, dir: u.dir, t: 0, dur: NOVA.fx, spikes });
    for (const o of this.units) {
      if (o.dir === u.dir || o.hp <= 0 || Math.abs(o.x - cx) > NOVA.radius + (u.t.extra || 0)) continue;
      o.slowT = NOVA.slow;
      this.hurt(o, NOVA.dmg * (u.t.pow || 1) * (o.id === 'siege' ? SIEGE_MAGIC : 1), u.dir);
    }
  }

  // apply final damage to a unit and handle its death
  hurt(hit, amount, dir) {
    if (hit.hp <= 0) return;
    if (this.mp === 'guest' && !this.netKill) { hit.hp = Math.max(1, hit.hp - amount); return; }   // only the host decides who dies
    hit.hp -= amount;
    if (hit.hp > 0) return;
    if (hit.id === 'dazzle') {
      if (hit.graveT > 0) { hit.hp = 1; return; }    // Shallow Grave: cannot die
      if (hit.graveCd <= 0) {                        // about to die: cast Shallow Grave on himself
        hit.hp = 1; hit.graveT = DAZZLE.graveDur; hit.graveCd = DAZZLE.graveCd;
        hit.cast = 1; hit.castKind = 'grave'; hit.swing = 0;
        return;
      }
    }
    if (!hit.dead) {
      hit.dead = true;
      if (dir === this.me) this.reward(hit.x, GROUND - 110, hit.t.bounty);
      else if (this.mp) this.reward2(hit.x, GROUND - 110, hit.t.bounty);
      if (hit.id === 'cm') this.shatter(hit);
      if (hit.id === 'kez') { hit.dying = KEZ.gather + 800; hit.dieT = 0; hit.dieHit = false; hit.dash = 0; }
      if (hit.id === 'dazzle') { hit.dying = 1100; hit.dieT = 0; hit.graveT = 0; }   // falls over
    }
  }

  // Crystal Maiden dies: she breaks into ice and freezes nearby enemies' feet
  shatter(u) {
    const shards = Array.from({ length: 16 }, () => ({ vx: (Math.random() * 2 - 1) * 160, vy: -120 - Math.random() * 200, s: 4 + Math.random() * 6, r: Math.random() * 6 }));
    this.fx.push({ kind: 'shatter', x: u.x, t: 0, dur: 1100, shards });
    for (const o of this.units) {
      if (o.dir === u.dir || o.hp <= 0 || Math.abs(o.x - u.x) > SHATTER.radius) continue;
      o.rootT = SHATTER.root;
    }
  }

  // Towers: single target, keep the same target while it stays in range, else take the closest enemy.
  towerThink(b, delta) {
    b.cd = Math.max(0, b.cd - delta);
    const ok = u => u && u.hp > 0 && u.dir !== b.side && Math.abs(u.x - b.x) <= TOWER.range;
    if (!ok(b.target)) {
      b.target = null;
      let best = Infinity;
      for (const u of this.units) if (ok(u) && Math.abs(u.x - b.x) < best) { best = Math.abs(u.x - b.x); b.target = u; }
    }
    if (b.target && b.cd <= 0) {
      b.cd = TOWER.bat * 1000;
      const tl = this.upg[b.side].tower, tt = tl ? { ...TOWER, dmg: TOWER.dmg.map(d => d * (1 + UPG.tower.step * tl)) } : TOWER;
      this.shots.push({ kind: 'tower', x: b.x, y: GROUND - 172, vx: b.side, vy: 0, dir: b.side, target: b.target, t: tt, trail: [] });
    }
  }

  // Dota-style damage: roll in range, apply armor, then attack-class factors.
  // vs creeps: Piercing (ranged) x1.5.
  // vs buildings (Reinforced): normal x0.7, Piercing x0.35, Siege x2.5, heroes x0.5.
  damage(hit, dir, t) {
    if (hit.hp <= 0) return;
    const raw = Phaser.Math.Between(t.dmg[0], t.dmg[1]);
    if (hit.building) {
      if (this.fort[hit.side].t > 0) return;   // fortified: no damage
      if (hit.kind === 'ancient' && this.bld.some(b => b.side === hit.side && b.kind === 'tower' && b.hp > 0)) return;   // the tower protects its Ancient
      hit.hp -= raw * armorMult(hit.armor) * (t.siege ? RULES.siegeBld : t.piercing ? RULES.pierceBld : t.hero ? RULES.heroBld : RULES.normalBld);
      if (this.demo) hit.hp = Math.max(1, hit.hp);   // Demo Mode: buildings never fall
      if (hit.hp <= 0) {
        hit.hp = 0;
        if (hit.kind === 'tower') this.fort[hit.side].cd = 0;   // losing the tower refreshes Fortify
        if (hit.kind === 'tower' && dir === this.me) this.reward(hit.x, GROUND - 200, TOWER.bounty);
        else if (hit.kind === 'tower' && this.mp) this.reward2(hit.x, GROUND - 200, TOWER.bounty);
      }
      return;
    }
    this.hurt(hit, raw * armorMult(hit.t.armor) * (t.piercing ? RULES.pierceUnits : 1), dir);
    // melee creeps and heroes can throw their target back; heroes do it twice as often against creeps
    if ((t.id === 'melee' || t.hero) && Math.random() < KNOCK.chance * (t.hero && !hit.t.hero ? 2 : 1))
      this.knock(hit, dir, t.hero ? (hit.t.hero ? KNOCK.hh : KNOCK.hc) : (hit.t.hero ? 20 : KNOCK.cc));
  }

  // throw a unit back (away from the attacker's side); frozen feet and siege carts stay put
  knock(u, dir, dist) {
    if (u.hp <= 0 || u.id === 'siege' || u.rootT > 0 || u.kbT !== undefined) return;
    u.kbT = 0; u.kbFrom = u.x; u.kbDir = dir; u.kbDist = dist;
  }

  // host: gold for the other player (shown on their screen)
  reward2(x, y, amount) { this.gold2 = Math.min(this.capOf(-this.me), this.gold2 + amount); this.events.push({ k: 'gold', x, y, a: amount }); }
  reward(x, y, amount, showOnly) {
    if (this.mp === 'guest' && !showOnly) return;   // the host sends the guest's gold
    if (!showOnly) this.gold = Math.min(this.capOf(this.me), this.gold + amount);
    const f = this.add.text(x, y, '+' + amount, { fontFamily: 'Arial', fontSize: amount >= 100 ? '28px' : '18px', color: '#c8a000', fontStyle: 'bold' }).setOrigin(0.5);
    this.tweens.add({ targets: f, y: y - 30, alpha: 0, duration: 1000, onComplete: () => f.destroy() });
  }

  moveShots(dt) {
    for (const s of this.shots) {
      if (s.target.hp <= 0) { s.done = true; continue; }
      const tx = s.target.building ? this.hitX(s.target, s.dir) + s.dir * 12 : s.target.x;
      const ty = s.target.building ? GROUND - 60 : GROUND - 45;
      if (s.trail) { s.trail.unshift({ x: s.x, y: s.y - (s.arc || 0) }); if (s.trail.length > 8) s.trail.pop(); }
      const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy), step = s.t.proj * dt;
      if (s.kind === 'ball') {   // cannonball flies in an arc
        if (s.d0 === undefined) s.d0 = d;
        s.arc = Math.sin(Phaser.Math.Clamp(1 - d / s.d0, 0, 1) * Math.PI) * Math.min(70, s.d0 * 0.3);
      }
      s.sp = s.t.proj;
      if (d <= step) { this.damage(s.target, s.dir, s.t); s.done = true; }
      else { s.vx = dx / d; s.vy = dy / d; s.x += s.vx * step; s.y += s.vy * step; }
    }
    this.shots = this.shots.filter(s => !s.done);
  }

  restart() { this.scene.restart({ side: this.me, level: this.lvl, demo: this.demo }); }
  toMenu() { if (this.mp) NET.close(); this.scene.start('Menu', { side: this.me, level: this.lvl }); }

  end(won) {
    this.over = true;
    if (this.mp === 'host' && won !== null) { this.sendSnap(); NET.send({ type: 'over', win: won ? this.me : -this.me }); }
    this.msg.setText(won ? 'VICTORY' : 'DEFEAT').setFontStyle('bold').setColor(won ? '#f2c14e' : '#e0503a')
      .setStroke('#1b1b1f', 8).setShadow(3, 4, '#00000066', 2, true, true);
    const btns = this.mp
      ? [...(won !== null ? [['Play again', () => this.scene.start('Lobby', { side: this.me })]] : []), ['Menu', () => this.toMenu()]]
      : [['Restart', () => this.restart()], ['Menu', () => this.toMenu()]];
    if (won && !this.mp && this.lvl < LEVELS.length - 1) btns.push(['Next Level', () => this.scene.restart({ side: this.me, level: this.lvl + 1 })]);
    btns.forEach(([label, fn], i) => {
      const off = (i - (btns.length - 1) / 2) * 180;
      const objs = makeButton(this, W / 2 + off, 270, 160, 54, label, fn, 22, { 'Next Level': 0xffe680, 'Play again': 0xffe680, Restart: 0xffc98a, Menu: 0xbfe0ff }[label]);
      objs.forEach(o => o.setScrollFactor(0));
      this.endBtns.push([objs, off]);
    });
  }

  draw() {
    const g = this.g;
    g.clear();
    this.ghostG.clear();
    g.lineStyle(3, 0x000000).lineBetween(0, GROUND, WORLD, GROUND);
    for (const b of this.bld) b.kind === 'ancient' ? this.drawAncient(b) : this.drawTower(b);
    this.drawShields();
    for (const u of this.units) {
      const lift = u.lift || 0, sz = u.t.sz || 1, tilt = 0, lv = u.t.lvl || 0;
      if (lift) g.fillStyle(0x000000, 0.18).fillEllipse(u.x, GROUND - 2, 40 - lift * 0.3, 8);   // shadow while thrown
      if (lv && !u.t.hero) {   // Super / Mega creeps: glowing ring on the ground
        const col = TEAM[u.dir].accent, a = 0.35 + Math.sin(this.time.now / 250 + u.uid) * 0.12;
        g.fillStyle(lv > 1 ? 0xf2c14e : col, a).fillEllipse(u.x, GROUND - 2, 58 * sz, 12);
        if (lv > 1) g.fillStyle(0xf2c14e, 0.1).fillEllipse(u.x, GROUND - 45, 60, 100);
      }
      const tf = lift || sz !== 1 || tilt;
      if (tf) { g.save(); g.translateCanvas(u.x, GROUND - lift); if (tilt) g.rotateCanvas(tilt * u.dir); g.scaleCanvas(sz, sz); g.translateCanvas(-u.x, -GROUND); }
      if (u.id === 'ranged') this.drawRanged(u);
      else if (u.id === 'siege') this.drawSiege(u);
      else if (u.id === 'cm') this.drawCM(u);
      else if (u.id === 'dazzle') this.drawDazzle(u);
      else if (u.id === 'kez') this.drawKez(u);
      else this.drawMelee(u);
      if (lv && !u.t.hero) this.drawGear(u);
      this.drawStatus(u);
      if (lv && u.hp > 0) {   // upgrade badge above the head: stars for hero levels, chevrons for Super/Mega
        const by = GROUND - (u.id === 'siege' ? 100 : u.t.hero ? 150 : 112);
        for (let j = 0; j < lv; j++) {
          const bx = u.x + (j - (lv - 1) / 2) * 11;
          if (u.t.hero) g.fillStyle(0xf2c14e).lineStyle(1.5, 0x1b1b1f).fillPoints(star(bx, by, 5.5), true).strokePoints(star(bx, by, 5.5), true);
          else g.lineStyle(3.5, 0x1b1b1f).strokePoints([{ x: bx - 5, y: by + 3 }, { x: bx, y: by - 2 }, { x: bx + 5, y: by + 3 }]).lineStyle(2, 0xf2c14e).strokePoints([{ x: bx - 5, y: by + 3 }, { x: bx, y: by - 2 }, { x: bx + 5, y: by + 3 }]);
        }
      }
      if (tf) g.restore();
    }
    for (const s of this.shots) this.drawShot(s);
    for (const f of this.fx) {
      if (f.kind === 'nova') this.drawNova(f);
      else if (f.kind === 'shatter') this.drawShatter(f);
      else if (f.kind === 'wave') this.drawWave(f);
      else if (f.kind === 'slash') this.drawSlash(f);
      else if (f.kind === 'spin') this.drawSpin(f);
      else if (f.kind === 'ghost') this.drawGhost(f);
    }

    // buttons: grey background, white fill grows left->right during cooldown
    const gold = Math.floor(this.gold);
    this.goldText.setText(this.demo ? 'Gold: free' : 'Gold: ' + gold + ' / ' + this.capOf(this.me));
    const sec = Math.floor(this.gameT / 1000);
    this.timeText.setText('Time ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'));
    const mySide = this.demo ? this.spawnSide : this.me, cap = this.capOf(this.me);
    const ui = this.ui;
    ui.clear();
    // minimap
    const mw = Math.min(360, W - 640), mx = W / 2 - mw / 2 - 80, my = 14, sc = mw / WORLD;
    ui.fillStyle(0x000000, 0.55).fillRect(mx, my, mw, 16);
    for (const b of this.bld) {
      if (b.hp <= 0) continue;
      const s = b.kind === 'tower' ? 3 : 4;
      ui.fillStyle(b.side === 1 ? 0x44cc33 : 0xdd3333).fillRect(mx + b.x * sc - s, my + 8 - s * 1.5, s * 2, s * 3);
    }
    for (const u of this.units) {
      if (u.t.hero) ui.fillStyle({ cm: 0x7fd0ff, dazzle: 0xc77dff, kez: 0x3f7fff }[u.id]).fillCircle(mx + u.x * sc, my + 8, 4);
      else ui.fillStyle(u.dir === 1 ? 0x9bff70 : 0xff7a6a).fillRect(mx + u.x * sc - 1, my + 5, 3, 6);
    }
    ui.lineStyle(2, 0xffffff).strokeRect(mx + this.cameras.main.scrollX * sc, my, W * sc, 16);
    // spawn buttons: coloured rounded buttons; during cooldown the colour fills in from left to right over grey
    for (const b of this.buttons) {
      b.t = typeOf(b.id, this.upg[mySide][b.id]);
      const capLow = !this.demo && b.t.cost > cap, alive = capLow, p = this.demo ? 1 : 1 - this.cool[b.id] / (b.t.cd * this.cdMult(this.me));
      const need = this.demo ? 0 : b.t.cost - gold, hw = b.w / 2, x0 = b.x - hw, y0 = b.y - 32, h = 64, rad = 12;
      const col = alive ? 0x7a7a7a : need > 0 ? 0xc0504a : BTN_COL[b.id];
      b.flash = Math.max(0, b.flash - 0.06);
      ui.fillStyle(0x000000, 0.3).fillRoundedRect(x0 + 3, y0 + 4, b.w, h, rad);          // shadow
      ui.fillStyle(0x5a5a5e).fillRoundedRect(x0, y0, b.w, h, rad);                        // grey (not ready yet)
      const fw = b.w * p;
      if (fw > 1) ui.fillStyle(col).fillRoundedRect(x0, y0, Math.max(fw, rad * 2), h, { tl: rad, bl: rad, tr: fw > b.w - rad ? rad : 2, br: fw > b.w - rad ? rad : 2 });
      ui.fillStyle(0xffffff, 0.22 + (b.hover ? 0.12 : 0) + b.flash * 0.5).fillRoundedRect(x0 + 4, y0 + 3, b.w - 8, h * 0.42, 9);   // shine
      ui.lineStyle(3, b.t.hero ? 0xf2c14e : 0x1b1b1f).strokeRoundedRect(x0, y0, b.w, h, rad);
      // portrait medallion
      if (b.compact) picFrame(this, b.x, b.y - 15, 28, b.t.hero ? 0xf2c14e : 0x1b1b1f, ui);
      else picFrame(this, x0 + 32, b.y, 46, b.t.hero ? 0xf2c14e : 0x1b1b1f, ui);
      b.pic.setAlpha(alive ? 0.45 : 1);
      const name = b.compact || b.w < 190 ? b.t.short : b.t.name;
      const line2 = this.demo ? 'FREE' : capLow ? 'Raise gold cap' : need > 0 ? `Need ${need}` : `${b.t.cost} gold`;
      b.label.setText(b.compact ? `${name}\n${line2}` : `${name} [${b.n}]\n${line2}`);
      b.label.setColor(need > 0 && !alive ? '#ffd0c8' : '#ffffff');
      const room = b.compact ? b.w - 8 : b.w - 66;
      b.label.setScale(Math.min(1, room / Math.max(1, b.label.width)));
    }
    this.drawFortify();
    this.drawUpgrades();
  }


  drawShot(s) {
    const g = this.g, y = s.y - (s.arc || 0);
    if (s.kind === 'ice') {   // Crystal Maiden's attack: small ice shard
      s.trail.forEach((p, i) => g.fillStyle(0xbfe9ff, 0.5 - i * 0.06).fillCircle(p.x, p.y, 3 - i * 0.3));
      const px = -s.vy, py = s.vx;
      g.fillStyle(0xdff6ff).lineStyle(1.5, 0x3f8fd8);
      const pts = [{ x: s.x + s.vx * 8, y: s.y + s.vy * 8 }, { x: s.x + px * 3.5, y: s.y + py * 3.5 }, { x: s.x - s.vx * 7, y: s.y - s.vy * 7 }, { x: s.x - px * 3.5, y: s.y - py * 3.5 }];
      g.fillPoints(pts, true).strokePoints(pts, true);
    } else if (s.kind === 'arrow') {
      const bx = s.x - s.vx * 16, by = s.y - s.vy * 16;
      g.lineStyle(2, 0x7a4e2a).lineBetween(bx, by, s.x, s.y);
      g.lineStyle(3, TEAM[s.dir].accent).lineBetween(bx, by, bx + s.vx * 4, by + s.vy * 4);
      g.fillStyle(0xcfcfcf).fillTriangle(s.x + s.vx * 5, s.y + s.vy * 5, s.x - s.vy * 3, s.y + s.vx * 3, s.x + s.vy * 3, s.y - s.vx * 3);
    } else if (s.kind === 'shadow') {   // Dazzle's attack: dark purple bolt
      s.trail.forEach((p, i) => g.fillStyle(i % 2 ? 0x6a2fb0 : 0xc77dff, 0.55 - i * 0.06).fillCircle(p.x, p.y, 5 - i * 0.5));
      g.fillStyle(0xb04cff, 0.35).fillCircle(s.x, s.y, 9);
      g.fillStyle(0x3a1460).fillCircle(s.x, s.y, 5);
      g.fillStyle(0xe8c8ff).fillCircle(s.x, s.y, 2.2);
    } else if (s.kind === 'ball') {
      s.trail.forEach((p, i) => g.fillStyle(0x888888, 0.35 - i * 0.04).fillCircle(p.x, p.y, 4 - i * 0.3));
      g.fillStyle(OUT).fillCircle(s.x, y, 6.5);
      g.fillStyle(0x3a3a3a).fillCircle(s.x, y, 5);
      g.fillStyle(0x8a8a8a).fillCircle(s.x - 1.5, y - 1.5, 1.6);
    } else {   // tower shot: blue orb (Radiant) or fireball (Dire)
      const radiant = s.dir === 1;
      const trail = radiant ? [0x2f8fe0, 0x6fd3ff] : [0xc8301a, 0xff7a1a];
      s.trail.forEach((p, i) => {
        const r = 7 - i * 0.7;
        g.fillStyle(trail[i % 2], 0.55 - i * 0.06).fillCircle(p.x + Math.sin(i * 2.1 + s.x * 0.05) * 2, p.y + Math.cos(i * 1.7 + s.x * 0.05) * 2, r);
      });
      g.fillStyle(radiant ? 0x6fd3ff : 0xff5a1a, 0.3).fillCircle(s.x, y, 13);
      g.fillStyle(radiant ? 0x4fb8ea : 0xff8a1a).fillCircle(s.x, y, 7.5);
      g.fillStyle(radiant ? 0xe8faff : 0xffe070).fillCircle(s.x, y, 4.5);
    }
  }

  // ---------- ancients ----------
  // A(x, pts, fill, mirror) draws an outlined polygon relative to (x, GROUND)
  A(x, pts, fill, m = 1, outline = true) {
    const w = pts.map(([px, py]) => ({ x: x + px * m, y: GROUND + py }));
    this.g.fillStyle(fill).fillPoints(w, true);
    if (outline) this.g.lineStyle(2.5, OUT).strokePoints(w, true);
  }

  bar(b, y, w) {
    const g = this.g, p = Math.max(0, b.hp) / b.max;
    g.fillStyle(OUT).fillRect(b.x - w / 2 - 2, GROUND - y - 2, w + 4, 12);
    g.fillStyle(0x444444).fillRect(b.x - w / 2, GROUND - y, w, 8);
    g.fillStyle(b.side === 1 ? 0x44cc33 : 0xdd3333).fillRect(b.x - w / 2, GROUND - y, w * p, 8);
  }

  drawAncient(b) {
    const t = this.time.now;
    b.side === 1 ? this.drawRadiantAncient(b.x, t) : this.drawDireAncient(b.x, t);
    this.bar(b, 188, 120);
  }

  drawRadiantAncient(x, t) {
    const g = this.g, STONE = 0xb8b6ae, PILLAR = 0xd8d5cb, PSHADE = 0xa9a69c, MOSS = 0x6aa83a;
    // crystal glow
    g.fillStyle(0x6fd3ff, 0.14 + 0.05 * Math.sin(t * 0.003)).fillCircle(x, GROUND - 100, 70);
    this.A(x, [[-92, 0], [-82, -24], [-60, -32], [-30, -28], [0, -36], [30, -28], [62, -34], [86, -22], [94, 0]], 0x9a9890);
    // horns behind pillars
    for (const m of [1, -1]) this.A(x, [[-40, -110], [-38, -140], [-26, -162], [-28, -140], [-28, -112]], PILLAR, m);
    // crystal cluster
    this.A(x, [[-14, -50], [-32, -112], [-22, -122], [-4, -60]], 0x4fb8ea);
    this.A(x, [[6, -55], [22, -126], [33, -112], [16, -50]], 0x4fb8ea);
    this.A(x, [[-9, -40], [-14, -122], [0, -154], [11, -120], [9, -40]], 0x6fd0f8);
    this.A(x, [[-3, -60], [-6, -110], [1, -138], [4, -66]], 0xbdf0ff, 1, false);
    // rune pillars
    for (const m of [1, -1]) {
      this.A(x, [[-60, -26], [-64, -112], [-46, -126], [-26, -114], [-28, -30]], PILLAR, m);
      this.A(x, [[-34, -30], [-30, -116], [-26, -114], [-28, -30]], PSHADE, m);
      g.lineStyle(3, 0x3fb0e0).strokeCircle(x + -45 * m, GROUND - 82, 7);
      g.lineBetween(x + -45 * m, GROUND - 96, x + -45 * m, GROUND - 89);
      g.fillStyle(MOSS).fillEllipse(x - 52 * m, GROUND - 34, 22, 8);
    }
    // twisted cherry trees
    for (const m of [1, -1]) {
      this.chainW(x, [[-70, -14], [-76, -48], [-62, -80], [-76, -112]], 10, 0x5a3a24, m);
      this.chainW(x, [[-66, -72], [-94, -92]], 5, 0x5a3a24, m);
    }
    this.chainW(x, [[16, -40], [20, -70]], 5, 0x5a3a24, 1);
    const crowns = [];
    for (const m of [1, -1]) crowns.push([-80 * m, -120, 19], [-98 * m, -104, 16], [-62 * m, -128, 15], [-104 * m, -90, 12], [-84 * m, -98, 15], [-70 * m, -108, 13]);
    crowns.push([20, -76, 12], [32, -84, 10]);
    for (const [cx, cy, r] of crowns) g.fillStyle(OUT).fillCircle(x + cx, GROUND + cy, r + 2.5);
    for (const [cx, cy, r] of crowns) g.fillStyle(0xe97bb4).fillCircle(x + cx, GROUND + cy, r);
    for (const [cx, cy, r] of crowns) g.fillStyle(0xffb3d9).fillCircle(x + cx - r * 0.3, GROUND + cy - r * 0.35, r * 0.45);
    // front boulders + steps
    this.A(x, [[-94, 0], [-88, -16], [-72, -22], [-62, 0]], STONE);
    this.A(x, [[-62, 0], [-52, -24], [-32, -20], [-24, 0]], STONE);
    this.A(x, [[22, 0], [28, -16], [46, -20], [54, 0]], STONE);
    this.A(x, [[56, 0], [66, -22], [86, -16], [96, 0]], STONE);
    this.A(x, [[-20, 0], [-20, -8], [20, -8], [20, 0]], 0xcac8c0);
    this.A(x, [[-15, -8], [-15, -16], [15, -16], [15, -8]], 0xd6d4cc);
    g.fillStyle(MOSS).fillEllipse(x - 44, GROUND - 21, 18, 6).fillEllipse(x + 74, GROUND - 19, 16, 6);
    // drifting petals
    g.fillStyle(0xf59ac6);
    for (let i = 0; i < 7; i++) {
      const px = ((t * 0.02 + i * 37) % 200) - 100, py = ((t * 0.025 + i * 29) % 110) - 130;
      g.fillCircle(x + px, GROUND + py, 2.2);
    }
  }

  drawDireAncient(x, t) {
    const g = this.g, ROCK = 0x4a4044, RSHADE = 0x332c30, HORN = 0x5c5256;
    // fire glow
    g.fillStyle(0xff4010, 0.16 + 0.05 * Math.sin(t * 0.01)).fillCircle(x, GROUND - 60, 78);
    g.fillStyle(0xff5a1a, 0.4).fillEllipse(x, GROUND - 4, 170, 16);
    // back spikes
    this.A(x, [[-64, -20], [-50, -118], [-36, -30]], ROCK);
    this.A(x, [[32, -26], [48, -116], [58, -20]], ROCK);
    this.A(x, [[-24, -30], [-12, -96], [-2, -30]], RSHADE);
    this.A(x, [[6, -30], [18, -100], [28, -30]], RSHADE);
    // great horns
    for (const m of [1, -1]) {
      this.A(x, [[-46, -24], [-70, -100], [-62, -162], [-56, -150], [-46, -104], [-26, -36]], HORN, m);
      this.A(x, [[-60, -140], [-56, -150], [-48, -108], [-52, -106]], 0x8a7f84, m, false);
    }
    // animated fire
    const f = k => Math.sin(t * 0.012 + k) * 8;
    const flame = (s, col) => this.A(x, [[-36 * s, -18], [-42 * s, -62 * s - 10], [-22 * s, (-92 + f(1)) * s], [-10 * s, -72 * s],
      [0, (-132 + f(2)) * s], [12 * s, -82 * s], [24 * s, (-102 + f(3)) * s], [40 * s, -56 * s], [32 * s, -18]], col, 1, false);
    flame(1, 0xc8301a); flame(0.72, 0xff7a1a); flame(0.42, 0xffd04a);
    // embers
    g.fillStyle(0xffa040);
    for (let i = 0; i < 6; i++) {
      const ey = (t * 0.04 + i * 27) % 150, ex = Math.sin(t * 0.003 + i * 2) * 30 + (i - 3) * 8;
      g.fillCircle(x + ex, GROUND - 30 - ey, 1.8);
    }
    // front spike ring
    const H = [42, 70, 56, 84, 60, 88, 52, 66, 46], L = [-4, 6, -6, 4, 0, -4, 6, -6, 4];
    for (let i = 0; i < 9; i++) {
      const x0 = (i - 4) * 21;
      this.A(x, [[x0 - 15, 0], [x0 + L[i], -H[i]], [x0 + 13, 0]], i % 2 ? ROCK : 0x564b50);
      this.A(x, [[x0 + L[i], -H[i]], [x0 + 13, 0], [x0 + 3, 0]], RSHADE, 1, false);
    }
    // tattered banners
    for (const m of [1, -1]) {
      g.lineStyle(5, OUT).lineBetween(x - 96 * m, GROUND, x - 78 * m, GROUND - 140);
      g.lineStyle(3, 0x6a4428).lineBetween(x - 96 * m, GROUND, x - 78 * m, GROUND - 140);
      g.lineStyle(4, 0x6a4428).lineBetween(x - 92 * m, GROUND - 128, x - 56 * m, GROUND - 122);
      const sw = Math.sin(t * 0.004 + m) * 3;
      this.A(x, [[-90, -126], [-60, -121], [-62 + sw, -82], [-67 + sw, -94], [-71 + sw, -70], [-77 + sw, -90], [-83 + sw, -74], [-87, -96]], 0xb02a1a, m);
    }
  }

  chainW(x, pts, w, col, m) {
    const g = this.g, q = pts.map(([px, py]) => ({ x: x + px * m, y: GROUND + py }));
    for (const [c, ww] of [[OUT, w + 3.5], [col, w]]) {
      g.lineStyle(ww, c).fillStyle(c);
      for (let i = 0; i < q.length - 1; i++) g.lineBetween(q[i].x, q[i].y, q[i + 1].x, q[i + 1].y);
      for (const p of q) g.fillCircle(p.x, p.y, ww / 2);
    }
  }

  // ---------- creep drawing (chunky outlined style) ----------
  // P maps local coords (x forward, y up = negative, origin at feet) to screen
  tf(u, ox = 0, oy = 0) {
    const d = u.dir, bx = u.x;
    return (lx, ly) => ({ x: bx + d * (lx + ox) * S, y: GROUND + (ly + oy) * S });
  }

  shape(P, pts, fill) {
    const w = pts.map(p => P(p[0], p[1]));
    this.g.fillStyle(fill).fillPoints(w, true);
    this.g.lineStyle(2.5, OUT).strokePoints(w, true);
  }

  // thick outlined limb through joints
  chain(P, pts, w, fill) {
    const g = this.g, q = pts.map(p => P(p[0], p[1]));
    w *= S;
    for (const [col, ww] of [[OUT, w + 3.5], [fill, w]]) {
      g.lineStyle(ww, col).fillStyle(col);
      for (let i = 0; i < q.length - 1; i++) g.lineBetween(q[i].x, q[i].y, q[i + 1].x, q[i + 1].y);
      for (const p of q) g.fillCircle(p.x, p.y, ww / 2);
    }
  }

  legs(P, u, hipY, spread, w, C) {
    const s = u.attacking ? 0 : Math.sin(u.walk) * 7;
    for (const [side, sw] of [[-1, -s], [1, s]]) {
      const fx = side * spread + sw;
      const kx = side * spread * 0.5 + sw * 0.5 + 5;
      this.chain(P, [[side * 2, hipY], [kx, hipY * 0.5], [fx, -4]], w, side < 0 ? C.dark : C.leather);
      this.shape(P, [[fx - 4, -7], [fx + 6, -7], [fx + 9, 0], [fx - 5, 0]], C.dark);
    }
  }

  hpBar(u, P, ly) {
    if (u.hp >= u.t.hp) return;
    const g = this.g, c = P(4, ly);
    g.fillStyle(OUT).fillRect(c.x - 13, c.y - 1, 26, 5);
    g.fillStyle(u.dir === 1 ? 0x44cc33 : 0xdd3333).fillRect(c.x - 12, c.y, 24 * u.hp / u.t.hp, 3);
  }

  drawMelee(u) {
    const C = palOf(u), dire = u.dir === -1, M = MELEE_POSES[u.anim], k = u.swing;
    const bob = u.attacking ? 0 : Math.abs(Math.sin(u.walk)) * 1.5;
    const Q = this.tf(u, M.lunge * k, -bob);

    // back arm
    this.chain(Q, [[-3, -46], [-5, -36], [1, -30]], 6, C.dark);
    this.legs(Q, u, -26, 9, 7, C);

    // hunched torso + belt
    this.shape(Q, [[-11, -28], [-13, -44], [-4, -55], [10, -52], [14, -40], [10, -28], [2, -23]], C.armor);
    this.shape(Q, [[-12, -42], [-4, -52], [4, -50], [-6, -40]], C.shade);
    this.shape(Q, [[-11, -31], [11, -31], [10, -26], [2, -22], [-10, -26]], C.leather);
    if (dire) { // spiked dark pauldron
      this.shape(Q, [[-9, -50], [-12, -64], [-4, -54]], C.bone);
      this.shape(Q, [[-2, -54], [0, -66], [4, -53]], C.bone);
      this.shape(Q, [[-15, -46], [-9, -57], [4, -54], [1, -45]], C.pad);
    } else {
      this.shape(Q, [[-13, -45], [-8, -55], [2, -53], [0, -45]], C.armor);
    }

    // bone mask
    if (dire) {
      this.shape(Q, [[9, -64], [3, -73], [13, -68]], C.bone);
      this.shape(Q, [[6, -60], [10, -68], [16, -70], [22, -64], [30, -53], [24, -50], [16, -48], [8, -53]], C.bone);
      this.shape(Q, [[15, -61], [20, -60], [17, -57]], OUT);
      this.g.lineStyle(2, C.mark).lineBetween(Q(22, -63).x, Q(22, -63).y, Q(26, -55).x, Q(26, -55).y);
    } else {
      this.shape(Q, [[8, -60], [12, -68], [19, -67], [22, -60], [28, -52], [22, -50], [15, -48], [9, -52]], C.bone);
      this.shape(Q, [[15, -61], [20, -60], [17, -57]], OUT);
      this.g.lineStyle(2, C.mark).lineBetween(Q(17, -66).x, Q(17, -66).y, Q(19, -58).x, Q(19, -58).y);
    }

    // weapon arm: blend rest -> attack pose
    const sh = [6, -47], ang = lerp(-0.2, M.ang, k), sa = lerp(0.35, M.sa, k);
    const e = rot(9, 0, ang - 0.9), el = [sh[0] + e[0], sh[1] + e[1]];
    const h = rot(10, 0, ang), hand = [el[0] + h[0], el[1] + h[1]];
    const Wp = pts => pts.map(([px, py]) => { const r = rot(px, py, sa); return [hand[0] + r[0], hand[1] + r[1]]; });
    if (dire) { // axe
      this.chain(Q, Wp([[-8, 0], [24, 0]]), 3.5, C.wood);
      this.shape(Q, Wp([[17, -3], [22, -3], [31, -11], [32, 9], [22, 4], [17, 4]]), C.metal);
    } else {    // broad sword
      this.shape(Q, Wp([[2, -3.5], [26, -3], [33, 0], [26, 3], [2, 3.5]]), C.metal);
      this.shape(Q, Wp([[4, 0.5], [26, 0.5], [31, 0], [26, 2.5], [4, 2.5]]), C.metalShade);
      this.shape(Q, Wp([[-1, -6], [2, -6], [2, 6], [-1, 6]]), C.wood);
    }
    this.chain(Q, [sh, el, hand], 6.5, C.leather);
    this.shape(Q, [[1, -53], [11, -52], [12, -44], [3, -42]], dire ? C.pad : C.armor);
    const hp = Q(hand[0], hand[1]);
    this.g.fillStyle(C.dark).fillCircle(hp.x, hp.y, 4).lineStyle(2, OUT).strokeCircle(hp.x, hp.y, 4);

    this.hpBar(u, Q, -80);
  }

  drawRanged(u) {
    const C = palOf(u), dire = u.dir === -1, k = u.swing;
    const aim = AIMS[u.anim];
    const bob = u.attacking ? 0 : Math.abs(Math.sin(u.walk)) * 1.5;
    const Q = this.tf(u, 0, -bob);
    // bow draw: pulls back while waiting for next shot
    const pull = u.attacking && k < 0.5 ? Phaser.Math.Clamp(1 - u.cd / (u.cdMax || 1000), 0, 1) : 0;

    // cloak tail + quiver (behind)
    this.shape(Q, [[-4, -46], [-14, -30], [-18, -12], [-12, -17], [-11, -6], [-4, -16], [2, -26]], C.clothShade);
    if (!dire) {
      this.shape(Q, [[-11, -52], [-6, -55], [-1, -34], [-6, -32]], C.wood);
      this.g.lineStyle(2, C.bone);
      for (const o of [0, 3]) { const a = Q(-9 + o, -54 + o * 0.3), b = Q(-11 + o, -60 + o * 0.3); this.g.lineBetween(a.x, a.y, b.x, b.y); }
    }

    // drawing arm (rear)
    const sh = [3, -45];
    const B = (px, py) => { const r = rot(px, py, aim); const bh = rot(17, 0, aim); return [sh[0] + bh[0] + r[0], sh[1] + bh[1] + r[1]]; };
    const pp = B(-3 - pull * 14, 0);

    this.legs(Q, u, -24, 8, 5.5, C);
    this.shape(Q, [[-7, -26], [-8, -44], [0, -50], [8, -46], [8, -30], [2, -24]], C.leather);
    // tattered front cloak
    this.shape(Q, [[-9, -46], [0, -51], [8, -47], [10, -32], [7, -20], [3, -27], [-1, -17], [-5, -26], [-10, -21]], C.cloth);

    // arms
    this.chain(Q, [sh, [sh[0] + rot(8, 3, aim)[0], sh[1] + rot(8, 3, aim)[1]], B(0, 0)], 5, C.leather);
    const el2 = [(sh[0] + pp[0]) / 2 - 3, (sh[1] + pp[1]) / 2 - 4];
    this.chain(Q, [[0, -46], el2, pp], 5, C.dark);

    // hood + mask
    this.shape(Q, [[-12, -47], [-6, -58], [5, -67], [15, -59], [14, -49], [4, -45]], C.cloth);
    this.shape(Q, [[7, -59], [13, -58], [18, -51], [13, -47], [7, -50]], C.bone);
    this.shape(Q, [[11, -56], [15, -55], [13, -53]], OUT);

    // bow
    const tips = [[-3, -18], [1, -13], [4, 0], [1, 13], [-3, 18]].map(p => B(...p));
    const wp = tips.map(p => Q(...p));
    this.g.lineStyle(5.5, OUT).strokePoints(wp, false);
    this.g.lineStyle(3, C.wood).strokePoints(wp, false);
    const s1 = Q(...tips[0]), s2 = Q(...tips[4]), sp = Q(...pp);
    this.g.lineStyle(1.2, 0xeeeeee).lineBetween(s1.x, s1.y, sp.x, sp.y).lineBetween(sp.x, sp.y, s2.x, s2.y);
    // nocked arrow
    if (u.attacking && k < 0.5) {
      const tip = B(15, 0), a = Q(...pp), b = Q(...tip);
      this.g.lineStyle(2, C.wood).lineBetween(a.x, a.y, b.x, b.y);
      this.shape(Q, [B(15, -2.5), B(20, 0), B(15, 2.5)], C.metal);
    }
    this.hpBar(u, Q, -76);
  }

  // ---------- towers ----------
  drawTower(b) {
    const g = this.g, x = b.x, m = b.side, t = this.time.now;
    if (b.hp <= 0) {   // rubble
      if (m === 1) {
        this.A(x, [[-50, 0], [-44, -18], [-26, -26], [-6, -22], [14, -30], [34, -20], [50, 0]], 0x9a9890, m);
        this.A(x, [[-22, -20], [-20, -52], [-8, -44], [4, -60], [14, -40], [22, -20]], 0xd8d5cb, m);
      } else {
        this.A(x, [[-52, 0], [-40, -24], [-30, -10], [-20, -34], [0, -20], [18, -36], [30, -12], [42, -26], [52, 0]], 0x4a4044, m);
        this.A(x, [[-22, -20], [-24, -46], [-6, -38], [6, -56], [22, -20]], 0x3e3438, m);
      }
      g.fillStyle(0x777777, 0.25).fillCircle(x + Math.sin(t * 0.002) * 6, GROUND - 70 - (t * 0.02) % 30, 12);
      return;
    }
    m === 1 ? this.drawRadiantTower(x, m, t) : this.drawDireTower(x, m, t);
    this.bar(b, 222, 90);
  }

  drawRadiantTower(x, m, t) {
    const g = this.g, PILLAR = 0xd8d5cb, PSHADE = 0xa9a69c, MOSS = 0x5f9e36, CRY = 0x6fd0f8;
    g.fillStyle(0x6fd3ff, 0.16 + 0.06 * Math.sin(t * 0.004)).fillCircle(x, GROUND - 170, 34);
    // horns
    this.A(x, [[-6, -146], [-24, -158], [-30, -184], [-18, -168], [-4, -156]], PILLAR, m);
    this.A(x, [[6, -148], [24, -166], [22, -196], [32, -176], [14, -150]], PILLAR, m);
    // twisted stone pillar
    this.A(x, [[-22, -20], [-20, -70], [-12, -110], [-18, -140], [-4, -152], [12, -140], [14, -100], [18, -60], [22, -20]], PILLAR, m);
    this.A(x, [[8, -22], [12, -60], [8, -100], [6, -138], [12, -140], [14, -100], [18, -60], [22, -20]], PSHADE, m, false);
    this.A(x, [[-20, -70], [17, -86], [16, -74], [-21, -58]], 0xbab7ad, m);
    this.A(x, [[-14, -118], [14, -128], [13, -118], [-14, -108]], 0xbab7ad, m);
    // crystals
    this.A(x, [[0, -150], [-10, -168], [0, -190], [10, -168]], CRY, m);
    this.A(x, [[-1, -156], [-4, -170], [0, -183], [2, -168]], 0xd8f6ff, m, false);
    this.A(x, [[12, -152], [6, -162], [13, -174], [19, -162]], 0x4fb8ea, m);
    this.A(x, [[16, -94], [10, -104], [17, -116], [23, -104]], 0x4fb8ea, m);
    // blue banner (behind side)
    g.lineStyle(5, OUT).lineBetween(x - 34 * m, GROUND - 122, x - 6 * m, GROUND - 126);
    g.lineStyle(3, 0x8a5a2e).lineBetween(x - 34 * m, GROUND - 122, x - 6 * m, GROUND - 126);
    const sw = Math.sin(t * 0.004) * 2;
    this.A(x, [[-31, -121], [-12, -124], [-12 + sw, -84], [-17 + sw, -92], [-22 + sw, -78], [-27 + sw, -90], [-31, -86]], 0x3a7fd0, m);
    g.lineStyle(2, 0xbfe4ff).strokeCircle(x - 21 * m, GROUND - 106, 5);
    // rocky base
    this.A(x, [[-50, 0], [-44, -18], [-26, -26], [-10, -14], [6, -22], [22, -12], [36, -20], [50, 0]], 0x9a9890, m);
    this.A(x, [[-40, 0], [-30, -14], [-14, -10], [-8, 0]], 0xbab7ad, m);
    this.A(x, [[12, 0], [22, -12], [38, -8], [44, 0]], 0xbab7ad, m);
    g.fillStyle(MOSS).fillEllipse(x - 30 * m, GROUND - 20, 22, 8).fillEllipse(x + 26 * m, GROUND - 14, 18, 6).fillEllipse(x - 20 * m, GROUND - 60, 10, 5);
  }

  drawDireTower(x, m, t) {
    const g = this.g, ROCK = 0x4a4044, DARK = 0x3a3034, LAVA = 0xff5a1a;
    g.fillStyle(0xff4010, 0.15 + 0.06 * Math.sin(t * 0.01)).fillCircle(x, GROUND - 168, 36);
    // horns
    for (const s of [1, -1]) this.A(x, [[-12, -154], [-30, -170], [-28, -200], [-20, -176], [-4, -162]], 0x5c5256, m * s);
    // stacked armour plates with lava cracks
    for (let i = 0; i < 4; i++) {
      const y0 = -20 - i * 30, w0 = 24 - i * 1.5;
      this.A(x, [[-w0, y0], [-w0 - 2, y0 - 26], [0, y0 - 36], [w0 + 2, y0 - 26], [w0, y0], [0, y0 - 8]], i % 2 ? ROCK : DARK, m);
      g.lineStyle(3, LAVA, 0.85 + 0.15 * Math.sin(t * 0.008 + i)).lineBetween(x, GROUND + y0 - 10, x, GROUND + y0 - 30);
      g.lineStyle(2, LAVA, 0.7).lineBetween(x + 10 * m, GROUND + y0 - 6, x + 14 * m, GROUND + y0 - 22);
    }
    // head + flame
    this.A(x, [[-18, -138], [-22, -158], [0, -170], [22, -158], [18, -138], [0, -146]], DARK, m);
    const f = k => Math.sin(t * 0.014 + k) * 4;
    this.A(x, [[-10, -160], [-12, -176 + f(1)], [-4, -172], [0, -194 + f(2)], [5, -174], [12, -180 + f(3)], [10, -160]], 0xd8301a, m, false);
    this.A(x, [[-5, -160], [-6, -172 + f(2)], [0, -184 + f(1)], [6, -170 + f(3)], [5, -160]], 0xffa020, m, false);
    g.fillStyle(0xffe070).fillCircle(x, GROUND - 164, 3);
    // tattered red banner (behind side)
    g.lineStyle(5, OUT).lineBetween(x - 38 * m, GROUND - 114, x - 8 * m, GROUND - 120);
    g.lineStyle(3, 0x6a4428).lineBetween(x - 38 * m, GROUND - 114, x - 8 * m, GROUND - 120);
    const sw = Math.sin(t * 0.004 + 1) * 2;
    this.A(x, [[-35, -113], [-14, -118], [-15 + sw, -80], [-20 + sw, -90], [-24 + sw, -70], [-28 + sw, -88], [-33, -78]], 0xb02a1a, m);
    // spiky rock base
    this.A(x, [[-52, 0], [-40, -24], [-30, -10], [-20, -34], [0, -18], [18, -36], [30, -12], [42, -26], [52, 0]], ROCK, m);
    this.A(x, [[-30, -10], [-20, -34], [-14, -10]], DARK, m, false);
    g.fillStyle(LAVA, 0.6).fillEllipse(x, GROUND - 3, 80, 6);
  }

  // ---------- Crystal Maiden ----------
  drawCM(u) {
    const g = this.g, k = u.swing, c = Math.min(1, u.cast * 1.6);   // c: cast pose 0..1
    const bob = u.attacking ? 0 : Math.abs(Math.sin(u.walk)) * 1.5;
    const Q = this.tf(u, 0, -bob);
    const BLUE = 0x2f62d0, BLUE_D = 0x1f3f9a, FUR = 0xf0f4ff, SKIN = 0xf3d2b5, HAIR = 0xe9c46a,
          GOLD = 0xd9b04a, GEM = 0x4fb8ff, BOOT = 0xdfe4f7, L = (a, b) => [lerp(a[0], b[0], c), lerp(a[1], b[1], c)];
    const sway = Math.sin(u.walk * 0.5) * 3 - (u.attacking ? 0 : 3) - c * 8;

    // flowing cape with fur trim and a snowflake
    this.shape(Q, [[-3, -64], [-12, -54], [-24 + sway, -28], [-30 + sway, -6], [-12 + sway * 0.5, -9], [1, -42]], BLUE_D);
    this.shape(Q, [[-30 + sway, -6], [-12 + sway * 0.5, -9], [-12 + sway * 0.5, -4], [-31 + sway, -1]], FUR);
    const sf = Q(-17 + sway * 0.7, -26);
    g.lineStyle(1.5, 0x8fb8ff);
    for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.lineBetween(sf.x - Math.cos(a) * 5, sf.y - Math.sin(a) * 5, sf.x + Math.cos(a) * 5, sf.y + Math.sin(a) * 5); }

    // back arm (swings back when casting)
    const bs = [-3, -57], be = L([-5, -48], [-14, -56]), bh = L([-4, -40], [-25, -53]);
    this.chain(Q, [bs, be, bh], 3.5, SKIN);
    this.chain(Q, [be, [lerp(be[0], bh[0], 0.7), lerp(be[1], bh[1], 0.7)]], 3.8, BLUE);
    const bc = Q(...be); g.fillStyle(FUR).fillCircle(bc.x, bc.y, 3).lineStyle(1.5, OUT).strokeCircle(bc.x, bc.y, 3);

    // legs with white fur-topped boots
    const s = u.attacking ? c * 6 : Math.sin(u.walk) * 7;
    for (const [side, sw] of [[-1, -s], [1, s]]) {
      const fx = side * 5 + sw, kx = side * 3 + sw * 0.5 + 3;
      this.chain(Q, [[0, -34], [kx, -19]], 4.5, SKIN);
      this.chain(Q, [[kx, -19], [fx, -4]], 5.5, BOOT);
      this.shape(Q, [[kx - 4.5, -23], [kx + 4.5, -23], [kx + 4.5, -18], [kx - 4.5, -18]], FUR);
      this.shape(Q, [[fx - 3, -6], [fx + 6, -6], [fx + 8, 0], [fx - 4, 0]], BOOT);
    }

    // dress (split skirt with fur hem), bodice, belt with gold buckle
    this.shape(Q, [[-8, -42], [8, -42], [13, -18], [5, -21], [2, -32], [-2, -20], [-13, -16]], BLUE);
    g.lineStyle(3, FUR);
    let a1 = Q(-13, -16), a2 = Q(-2, -20); g.lineBetween(a1.x, a1.y, a2.x, a2.y);
    a1 = Q(5, -21); a2 = Q(13, -18); g.lineBetween(a1.x, a1.y, a2.x, a2.y);
    this.shape(Q, [[-7, -41], [-8, -58], [-2, -63], [7, -60], [8, -50], [7, -41]], BLUE);
    this.shape(Q, [[0, -60], [6, -58], [5, -49], [0, -51]], BLUE_D);
    this.shape(Q, [[-8, -43], [8, -43], [8, -38], [-8, -38]], 0x5a3a24);
    const bk = Q(4, -40.5); g.fillStyle(GOLD).fillCircle(bk.x, bk.y, 3.5).fillStyle(GEM).fillCircle(bk.x, bk.y, 1.8);

    // fur collar + gem brooch
    this.shape(Q, [[-10, -57], [-5, -65], [8, -62], [10, -56], [0, -54]], FUR);
    const br = Q(6, -59); g.fillStyle(GOLD).fillCircle(br.x, br.y, 3).fillStyle(GEM).fillCircle(br.x, br.y, 1.6);

    // head: hair, face, blue hood with fur edge
    this.shape(Q, [[-7, -62], [-9, -75], [0, -81], [6, -77], [3, -63], [-1, -58]], HAIR);
    const fc = Q(4, -71); g.fillStyle(SKIN).fillCircle(fc.x, fc.y, 6 * S).lineStyle(2, OUT).strokeCircle(fc.x, fc.y, 6 * S);
    this.shape(Q, [[1, -75], [9, -75], [8, -70], [3, -69]], HAIR);
    const ey = Q(7.5, -71.5); g.fillStyle(0x1b4fa0).fillCircle(ey.x, ey.y, 1.5);
    this.shape(Q, [[-9, -66], [-9, -80], [1, -87], [10, -81], [11, -74], [6, -79], [-1, -78], [-3, -66]], BLUE);
    a1 = Q(-1, -78); a2 = Q(6, -79); g.lineStyle(2.5, FUR).lineBetween(a1.x, a1.y, a2.x, a2.y);

    // staff arm + Aghanim's-style staff (rest: upright, attack: flick, cast: thrust forward)
    const sa = lerp(1.45 - k * 0.6, 0.3, c);
    const hand = L([12 + k * 3, -47], [25, -58]), el = L([8, -50], [15, -59]);
    const B = (px, py) => { const r = rot(px, py, sa); return [hand[0] + r[0], hand[1] + r[1]]; };
    this.chain(Q, [B(-15, 0), B(28, 0)], 2.5, 0xd8dde8);
    for (const p of [-4, 10]) this.chain(Q, [B(p, 0), B(p + 2, 0)], 3, GOLD);
    this.shape(Q, [B(-15, -2), B(-20, 0), B(-15, 2), B(-12, 0)], GEM);
    this.shape(Q, [B(27, -1), B(33, -8), B(41, -8), B(35, -3)], GOLD);
    this.shape(Q, [B(27, 1), B(33, 8), B(41, 8), B(35, 3)], GOLD);
    this.shape(Q, [B(39, -9), B(45, -14), B(42, -6)], GOLD);
    const orb = Q(...B(35, 0));
    g.fillStyle(0x9fdcff, 0.25 + c * 0.35).fillCircle(orb.x, orb.y, 7 + c * 9);
    g.fillStyle(GEM).fillCircle(orb.x, orb.y, 4.5).lineStyle(1.5, OUT).strokeCircle(orb.x, orb.y, 4.5);
    g.fillStyle(0xe8faff).fillCircle(orb.x - 1.2, orb.y - 1.2, 1.6);
    this.chain(Q, [[3, -57], el, hand], 3.5, SKIN);
    this.chain(Q, [el, [lerp(el[0], hand[0], 0.75), lerp(el[1], hand[1], 0.75)]], 3.8, BLUE);
    const hc = Q(...el); g.fillStyle(FUR).fillCircle(hc.x, hc.y, 3).lineStyle(1.5, OUT).strokeCircle(hc.x, hc.y, 3);

    // name tag colour ring so you can spot your hero
    this.hpBar(u, Q, -94);
  }

  // slowed: frosty glow + circling ice bits; rooted: ice block over the feet
  drawStatus(u) {
    const g = this.g, t = this.time.now;
    if (u.slowT > 0) {
      g.fillStyle(0x9fd8ff, 0.2).fillEllipse(u.x, GROUND - 40, 50, 86);
      g.fillStyle(0xbfe9ff, 0.7).fillEllipse(u.x, GROUND - 2, 46, 8);
      for (let i = 0; i < 3; i++) {
        const a = t * 0.004 + i * 2.1, x = u.x + Math.cos(a) * 22, y = GROUND - 45 + Math.sin(a) * 26;
        g.fillStyle(0xdff6ff).lineStyle(1, 0x3f8fd8);
        const pts = [{ x, y: y - 4 }, { x: x + 2.5, y }, { x, y: y + 4 }, { x: x - 2.5, y }];
        g.fillPoints(pts, true).strokePoints(pts, true);
      }
    }
    if (u.mslowT > 0) {   // Echo Slash slow: blue wind cuts around the legs
      g.lineStyle(2, 0x6fa8ff, 0.8);
      for (let i = 0; i < 3; i++) { const y = GROUND - 6 - i * 7, o = ((t * 0.08 + i * 9) % 26); g.lineBetween(u.x - 18 + o, y, u.x - 8 + o, y - 2); }
    }
    if (u.id === 'dazzle' && u.graveT > 0) this.drawGrave(u);
    if (u.rootT > 0) {
      const pts = [[-20, 0], [-16, -16], [-9, -8], [-3, -26], [3, -10], [9, -22], [14, -9], [20, 0]].map(([x, y]) => ({ x: u.x + x, y: GROUND + y }));
      g.fillStyle(0xbfe9ff, 0.85).fillPoints(pts, true);
      g.lineStyle(2, 0x3f8fd8).strokePoints(pts, true);
      g.lineStyle(2, 0xffffff, 0.8).lineBetween(u.x - 5, GROUND - 4, u.x - 2, GROUND - 18).lineBetween(u.x + 7, GROUND - 4, u.x + 9, GROUND - 14);
    }
  }

  drawNova(f) {
    const g = this.g, p = f.t / f.dur, R = NOVA.radius, cx = f.x, fade = 1 - p;
    // frost stream from the staff to the blast
    if (p < 0.4) {
      for (let i = 0; i < 12; i++) {
        const q = ((i / 12) + p * 2.5) % 1, x = lerp(f.fromX, cx, q), y = lerp(f.fromY, GROUND - 30, q) + Math.sin(i * 7.3) * 10 * q;
        g.fillStyle(i % 2 ? 0xdff6ff : 0x7fc8ff, 0.9 * (1 - p / 0.4)).fillCircle(x, y, 2 + q * 3);
      }
    }
    // ground burst
    const r = R * Math.min(1, p * 4);
    g.fillStyle(0x9fdcff, 0.18 * fade).fillCircle(cx, GROUND - 40, r * 0.55);
    g.fillStyle(0xbfe9ff, 0.45 * fade).fillEllipse(cx, GROUND - 3, r * 2, r * 0.3);
    g.lineStyle(3, 0x5ab4f0, fade).strokeEllipse(cx, GROUND - 3, r * 2, r * 0.3);
    // ice spikes erupting from the ground
    const grow = Math.min(1, p * 6) * (p > 0.7 ? (1 - p) / 0.3 : 1);
    for (const sp of f.spikes) {
      const x = cx + sp.x * Math.min(1, p * 4), hh = sp.h * grow;
      if (hh < 1) continue;
      const pts = [{ x: x - sp.w, y: GROUND }, { x: x - sp.w * 0.2, y: GROUND - hh }, { x: x + sp.w * 0.3, y: GROUND - hh * 0.9 }, { x: x + sp.w, y: GROUND }];
      g.fillStyle(0xa8dcff, 0.9).fillPoints(pts, true);
      g.lineStyle(1.5, 0x3f8fd8).strokePoints(pts, true);
      g.lineStyle(1.5, 0xffffff, 0.8).lineBetween(x - sp.w * 0.3, GROUND - 2, x - sp.w * 0.1, GROUND - hh * 0.8);
    }
    // drifting snow
    for (let i = 0; i < 10; i++) {
      const x = cx + Math.sin(i * 12.9) * R * 0.8, y = GROUND - 10 - p * 70 - (i * 13) % 50;
      g.fillStyle(0xffffff, 0.8 * fade).fillCircle(x, y, 2);
    }
  }

  drawShatter(f) {
    const g = this.g, p = f.t / f.dur, tt = f.t / 1000, fade = 1 - p;
    g.fillStyle(0xbfe9ff, 0.5 * fade).fillCircle(f.x, GROUND - 45, 30 * (1 - p * 0.5));
    g.lineStyle(3, 0x5ab4f0, fade).strokeEllipse(f.x, GROUND - 3, SHATTER.radius * 2 * Math.min(1, p * 3), 24);
    for (const s of f.shards) {
      const x = f.x + s.vx * tt, y = Math.min(GROUND - 2, GROUND - 50 + s.vy * tt + 450 * tt * tt), a = s.r + tt * 8;
      const pts = [0, 1.6, Math.PI, 4.7].map((o, i) => { const rr = i % 2 ? s.s * 0.45 : s.s; return { x: x + Math.cos(a + o) * rr, y: y + Math.sin(a + o) * rr }; });
      g.fillStyle(0xdff6ff, fade + 0.2).fillPoints(pts, true);
      g.lineStyle(1.2, 0x3f8fd8, fade + 0.2).strokePoints(pts, true);
    }
  }

  // ---------- Dazzle: purple shadow priest with a bone-hook staff ----------
  drawDazzle(u) {
    const g = this.g, k = u.swing, c = Math.min(1, u.cast * 1.6);
    const wv = u.castKind === 'wave' ? c : 0, gr = u.castKind === 'grave' ? c : 0;
    const bob = u.attacking || u.dying ? 0 : Math.abs(Math.sin(u.walk)) * 1.5;
    // death: knees buckle, then he topples backwards and lies on the ground
    const fall = u.dying > 0 ? Phaser.Math.Easing.Quadratic.In(Math.min(1, u.dieT / 650)) : 0;
    const Q = u.dying > 0 ? this.tfR(u, 0, Math.min(1, u.dieT / 200) * 4 * (1 - fall) + fall * 6, fall * 1.5) : this.tf(u, wv * 3, -bob);
    const SKIN = 0x9466d6, SKIN_D = 0x63409e, ROBE = 0x45286f, PINK = 0xd23ca0, FEATH = 0x7a3fd2, FEATH_L = 0xa06af0,
          MOHAWK = 0xe33db6, BONE = 0xeae2cc, WOOD = 0x5a3a2a, L = (a, b, m) => [lerp(a[0], b[0], m), lerp(a[1], b[1], m)];
    const sway = Math.sin(u.walk * 0.5) * 3 - (u.attacking ? 0 : 3) - wv * 6;

    // ragged feather cape
    this.shape(Q, [[-3, -64], [-15, -58], [-25 + sway, -36], [-21 + sway, -32], [-30 + sway, -16], [-19 + sway, -19], [-22 + sway, -5], [-7, -20], [1, -44]], FEATH);
    this.shape(Q, [[-6, -60], [-14, -55], [-20 + sway, -38], [-12, -40]], FEATH_L);

    // free arm: hangs at rest, reaches forward with clawed fingers for Shadow Wave
    const bs = [-2, -58], be = L([-6, -47], [10, -60], wv), bh = L([-3, -38], [27, -62], wv);
    this.chain(Q, [bs, be, bh], 3.5, SKIN);
    this.chain(Q, [L([-5, -50], [4, -59], wv), L([-5, -44], [14, -61], wv)], 4.2, SKIN_D);   // wrist wrap
    if (wv > 0.3) for (const [fx, fy] of [[7, -5], [8, 0], [6, 4]]) this.chain(Q, [bh, [bh[0] + fx, bh[1] + fy]], 1.6, SKIN);

    // skinny wrapped legs with claw feet
    const s = u.attacking ? wv * 7 : Math.sin(u.walk) * 7;
    for (const [side, sw] of [[-1, -s], [1, s]]) {
      const fx = side * 6 + sw, kx = side * 3 + sw * 0.5 + 4;
      this.chain(Q, [[0, -34], [kx, -18], [fx, -4]], 4, side < 0 ? SKIN_D : SKIN);
      for (const q of [0.35, 0.65]) { const a = Q(lerp(kx, fx, q) - 3, lerp(-18, -4, q)), b = Q(lerp(kx, fx, q) + 3, lerp(-18, -4, q) - 1.5); g.lineStyle(1.5, 0x3a2a55).lineBetween(a.x, a.y, b.x, b.y); }
      this.shape(Q, [[fx - 4, -5], [fx + 5, -5], [fx + 11, 0], [fx + 5, -1.5], [fx + 2, 0], [fx - 5, 0]], SKIN_D);
    }

    // tattered robe, pink sash, torso
    this.shape(Q, [[-9, -40], [9, -40], [12, -22], [9, -13], [6, -20], [3, -9], [-1, -18], [-5, -8], [-8, -17], [-13, -11]], ROBE);
    this.shape(Q, [[-8, -40], [-10, -56], [-3, -64], [7, -60], [9, -48], [8, -40]], SKIN);
    this.shape(Q, [[0, -60], [7, -58], [7, -48], [1, -50]], SKIN_D);
    this.shape(Q, [[-9, -43], [9, -43], [9, -38], [-9, -38]], 0x6a4a32);
    this.shape(Q, [[3, -42], [9, -42], [8, -17], [3, -13], [4, -26]], PINK);
    const pouch = Q(-7, -36); g.fillStyle(0x8a6a4a).fillCircle(pouch.x, pouch.y, 3.5).lineStyle(1.5, OUT).strokeCircle(pouch.x, pouch.y, 3.5);

    // feathered shoulder + skull-bead necklace
    this.shape(Q, [[-13, -55], [-17, -61], [-9, -60], [-10, -67], [-2, -63], [1, -68], [6, -59], [-2, -53]], FEATH);
    for (const [bx, by] of [[-4, -61], [1, -60], [5, -57], [8, -53]]) {
      const b = Q(bx, by); g.fillStyle(BONE).fillCircle(b.x, b.y, 2.8 * S).lineStyle(1.5, OUT).strokeCircle(b.x, b.y, 2.8 * S);
      g.fillStyle(OUT).fillCircle(b.x - 1.2, b.y - 0.5, 0.9).fillCircle(b.x + 1.2, b.y - 0.5, 0.9);
    }

    // head: magenta mohawk, pointed ear, grinning skull mask
    for (const [a, len] of [[2.0, 16], [2.3, 19], [2.6, 18], [2.9, 15], [3.2, 12]]) {
      const base = [1, -80], tip = [base[0] + Math.cos(a) * len, base[1] - Math.sin(a) * len - 4];
      this.shape(Q, [[base[0] - 2, base[1]], tip, [base[0] + 3, base[1] + 1]], MOHAWK);
    }
    this.shape(Q, [[-3, -66], [-4, -78], [2, -84], [9, -81], [13, -72], [11, -65], [4, -63]], SKIN);
    this.shape(Q, [[-1, -73], [-13, -79], [-3, -69]], SKIN);
    this.shape(Q, [[5, -81], [12, -78], [15, -70], [12, -64], [6, -65], [4, -73]], BONE);
    this.shape(Q, [[8, -78], [12, -77], [11.5, -73.5], [8, -74.5]], OUT);
    const eye = Q(10, -76); g.fillStyle(0xffffff).fillCircle(eye.x, eye.y, 1.2);
    g.lineStyle(1.5, OUT);
    for (let i = 0; i < 4; i++) { const a = Q(7 + i * 2, -68), b = Q(7 + i * 2, -65.5); g.lineBetween(a.x, a.y, b.x, b.y); }

    // staff arm + bone-hook staff with bells (rest: upright, attack: flick, grave: raised high)
    const sa = lerp(lerp(1.45 - k * 0.55, 1.75, wv), 1.57, gr);
    const hand = L(L([11 + k * 3, -46], [2, -46], wv), [7, -88], gr), el = L(L([7, -50], [1, -50], wv), [10, -70], gr);
    const B = (px, py) => { const r = rot(px, py, sa); return [hand[0] + r[0], hand[1] + r[1]]; };
    this.chain(Q, [B(-24, 0), B(30, 0)], 2.8, WOOD);
    this.chain(Q, [B(29, 0), B(36, -2), B(40, -8), B(37, -13), B(32, -13)], 3, BONE);
    const sk = Q(...B(32, -15)); g.fillStyle(BONE).fillCircle(sk.x, sk.y, 4).lineStyle(1.5, OUT).strokeCircle(sk.x, sk.y, 4);
    g.fillStyle(OUT).fillCircle(sk.x - 1.3, sk.y, 1).fillCircle(sk.x + 1.3, sk.y, 1);
    const hb = Q(...B(38, -9));
    for (const [ox, oy] of [[0, 9], [-4, 12]]) {
      g.lineStyle(1, 0x2a2a2a).lineBetween(hb.x, hb.y, hb.x + ox, hb.y + oy - 2);
      g.fillStyle(0xc9a640).fillCircle(hb.x + ox, hb.y + oy, 2.6).lineStyle(1.2, OUT).strokeCircle(hb.x + ox, hb.y + oy, 2.6);
    }
    if (gr > 0) { const top = Q(...B(36, -6)); g.fillStyle(0xffffff, 0.5 * gr).fillCircle(top.x, top.y, 10 + gr * 8); }
    this.chain(Q, [[3, -57], el, hand], 3.5, SKIN);
    this.chain(Q, [el, L(el, hand, 0.7)], 4.2, SKIN_D);

    if (!u.dying) this.hpBar(u, Q, -96);
    else if (u.dieT > 500) {   // dust puff when he hits the ground
      const p = Math.min(1, (u.dieT - 500) / 500);
      for (let i = 0; i < 6; i++) this.g.fillStyle(0xb8a58a, 0.6 * (1 - p)).fillCircle(u.x - u.dir * (20 + i * 14) + Math.sin(i * 3) * 6, GROUND - 4 - p * 14 - (i % 2) * 5, 4 + p * 5);
    }
  }

  // Shallow Grave: a white light around Dazzle that goes all the way up to the sky
  drawGrave(u) {
    const g = this.g, t = this.time.now, fl = 0.75 + Math.sin(t * 0.03) * 0.25;
    const fadeIn = Math.min(1, (DAZZLE.graveDur - u.graveT) / 150), a = fadeIn * fl;
    g.fillStyle(0xffffff, 0.12 * a).fillRect(u.x - 24, 0, 48, GROUND);
    g.fillStyle(0xffffff, 0.18 * a).fillRect(u.x - 12, 0, 24, GROUND);
    g.lineStyle(2.5, 0xffffff, 0.95 * a).lineBetween(u.x - 24, GROUND, u.x - 24, 0).lineBetween(u.x + 24, GROUND, u.x + 24, 0);
    g.lineStyle(3, 0xffffff, 0.9 * a).strokeEllipse(u.x, GROUND - 2, 64, 14);
    g.lineStyle(2, 0xffffff, 0.7 * a).strokeEllipse(u.x, GROUND - 52, 52, 116);
    for (let i = 0; i < 6; i++) {   // light motes drifting up
      const y = GROUND - ((t * 0.12 + i * 70) % GROUND), x = u.x + Math.sin(i * 3.7 + t * 0.003) * 16;
      g.fillStyle(0xffffff, 0.8 * a).fillCircle(x, y, 2);
    }
  }

  // Shadow Wave: a purple wave that jumps from Dazzle to each healed ally
  drawWave(f) {
    const g = this.g, p = f.t / f.dur, fade = 1 - p, pts = [{ x: f.from, h: 70 }, ...f.pts.slice(1)];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], line = [];
      for (let j = 0; j <= 12; j++) {
        const q = j / 12, x = lerp(a.x, b.x, q), y = lerp(GROUND - a.h, GROUND - b.h, q) - Math.sin(q * Math.PI) * 22 + Math.sin(q * 12 + f.t * 0.03) * 4;
        line.push({ x, y });
      }
      g.lineStyle(9, 0x5a1f9a, 0.45 * fade).strokePoints(line, false);
      g.lineStyle(4, 0xc77dff, 0.9 * fade).strokePoints(line, false);
    }
    for (const o of f.pts) {   // healing burst on each target
      const r = 10 + p * 26;
      g.fillStyle(0xb04cff, 0.25 * fade).fillCircle(o.x, GROUND - o.h, r);
      g.lineStyle(2.5, 0xe0b8ff, fade).strokeCircle(o.x, GROUND - o.h, r);
      for (let i = 0; i < 4; i++) { const y = GROUND - o.h - p * 40 - i * 9, x = o.x + Math.sin(i * 2.4) * 12; g.fillStyle(0xe8c8ff, fade).fillCircle(x, y, 2.2); }
    }
  }

  // ---------- Kez: blue bird swordsman with a katana ----------
  // like tf(), but can lean/fall back (ang) and squash sideways (sx) for the spin
  tfR(u, ox, oy, ang, sx = 1) {
    return (lx, ly) => { const r = rot(lx + ox, ly + oy, ang); return { x: u.x + u.dir * r[0] * S * sx, y: GROUND + r[1] * S }; };
  }

  drawKez(u) {
    const g = this.g, k = u.swing, c = u.castKind === 'slash' ? Math.min(1, u.cast * 1.6) : 0;
    const BLUE = 0x2f5fd8, BLUE_D = 0x1f3c96, BLUE_L = 0x6f9cff, WHITE = 0xf2f4fa, BEAK = 0xf0b83a, SCARF = 0xe08a3a,
          VEST = 0x7a5232, PANTS = 0x2e2a5a, WRAP = 0x9a8a78, L = (a, b, m) => [lerp(a[0], b[0], m), lerp(a[1], b[1], m)];
    // dying: gather (crouch, katana close) -> spin -> fall
    let gath = 0, spin = -1, fall = 0;
    if (u.dying > 0) {
      gath = Math.min(1, u.dieT / 250);
      if (u.dieT > KEZ.gather) spin = Math.min(1, (u.dieT - KEZ.gather) / 350);
      if (u.dieT > KEZ.gather + 350) fall = Math.min(1, (u.dieT - KEZ.gather - 350) / 400);
    }
    const bob = u.attacking || u.dying ? 0 : Math.abs(Math.sin(u.walk)) * 1.5;
    const sx = spin >= 0 && spin < 1 ? Math.cos(spin * Math.PI * 4) : 1;
    const lean = c * 0.25 - fall * 1.45;
    const Q = this.tfR(u, c * 5, -bob + gath * (1 - fall) * 5, lean, Math.abs(sx) < 0.25 ? 0.25 * Math.sign(sx || 1) : sx);

    if (u.dying > 0 && spin < 0) {   // dust and air pulled in around him
      const t = u.dieT, R = 70 * (1 - t / KEZ.gather) + 18;
      for (let i = 0; i < 12; i++) {
        const a = i * 0.52 + t * 0.008, x = u.x + Math.cos(a) * R * 1.3, y = GROUND - 40 + Math.sin(a) * R * 0.6;
        g.fillStyle(i % 3 ? 0xb8a58a : 0xdfe6f5, 0.75).fillCircle(x, y, 2.5 + (i % 3));
      }
      g.lineStyle(2, 0xdfe6f5, 0.6);
      for (let i = 0; i < 3; i++) g.beginPath().arc(u.x, GROUND - 40, R * (0.8 + i * 0.2), t * 0.01 + i * 2, t * 0.01 + i * 2 + 1.4).strokePath();
    }

    // tail feathers
    const tw = Math.sin(u.walk * 0.7) * 2 - c * 6;
    this.shape(Q, [[-6, -40], [-28 + tw, -38], [-36 + tw, -30], [-22 + tw, -30], [-32 + tw, -22], [-16, -28], [-5, -32]], BLUE);
    this.shape(Q, [[-8, -37], [-26 + tw, -34], [-18 + tw, -31], [-6, -34]], BLUE_L);

    // back arm: hangs at rest, flung back during Echo Slash
    const ba = L(L([-3, -56], [-8, -55], c), [2, -55], gath), be = L(L([-6, -46], [-16, -54], c), [6, -48], gath), bh = L(L([-4, -38], [-27, -57], c), [8, -54], gath);
    this.chain(Q, [ba, be, bh], 4, BLUE_D);
    this.chain(Q, [be, bh], 4.5, 0x3a3048);

    // legs: baggy pants, wrapped shins, talons (wide stance when lunging or crouched)
    const s = u.attacking || u.dying ? 0 : Math.sin(u.walk) * 7, wide = Math.max(c, gath);
    for (const [side, sw] of [[-1, -s], [1, s]]) {
      const fx = side * (6 + wide * 11) + sw, kx = side * (3 + wide * 6) + sw * 0.5 + 4;
      this.chain(Q, [[side * 2, -36], [kx, -20]], 8, PANTS);
      this.chain(Q, [[kx, -20], [fx, -5]], 4.5, WRAP);
      this.shape(Q, [[fx - 4, -6], [fx + 4, -6], [fx + 10, 0], [fx + 5, -1], [fx + 2, 1], [fx - 2, -1], [fx - 6, 0]], 0x4a3a5a);
    }

    // torso: blue shirt, brown vest, belt with gold medallion, front flap
    this.shape(Q, [[-9, -38], [-10, -56], [-3, -63], [7, -60], [10, -48], [9, -38]], BLUE);
    this.shape(Q, [[-9, -38], [-9, -55], [-4, -58], [-2, -40]], VEST);
    this.shape(Q, [[4, -58], [8, -56], [10, -46], [9, -38], [5, -38]], VEST);
    this.shape(Q, [[-10, -41], [10, -41], [10, -36], [-10, -36]], 0x5a3a24);
    this.shape(Q, [[1, -37], [9, -37], [11, -20], [3, -23]], 0xc8b48c);
    this.shape(Q, [[-9, -37], [-1, -37], [-5, -22], [-13, -24]], VEST);
    const md = Q(4, -38.5); g.fillStyle(0xd9b04a).fillCircle(md.x, md.y, 3.2).lineStyle(1.5, OUT).strokeCircle(md.x, md.y, 3.2);

    // orange scarf with trailing end
    const st = Math.sin(u.walk * 0.9) * 2 - c * 8 - (u.attacking ? 0 : 3);
    this.shape(Q, [[-2, -60], [-14 + st, -62], [-24 + st, -56], [-12 + st, -55], [-4, -55]], SCARF);
    this.shape(Q, [[-6, -63], [8, -63], [10, -57], [-6, -56]], SCARF);

    // head: blue feather crest, white face, yellow beak
    this.shape(Q, [[-4, -64], [-15, -78], [-6, -76], [-12, -88], [-1, -80], [-2, -92], [5, -82], [9, -80]], BLUE_D);
    this.shape(Q, [[-4, -64], [-6, -76], [0, -83], [8, -82], [12, -74], [9, -64]], BLUE);
    this.shape(Q, [[2, -76], [9, -79], [13, -72], [10, -64], [3, -63], [0, -69]], WHITE);
    this.shape(Q, [[11, -76], [20, -72], [12, -69]], BEAK);
    const ey = Q(7.5, -75.5); g.fillStyle(0xf0c040).fillCircle(ey.x, ey.y, 1.8).fillStyle(OUT).fillCircle(ey.x + u.dir * 0.4, ey.y, 0.9);
    const br = [Q(4, -78.5), Q(10, -77.5)]; g.lineStyle(2, OUT).lineBetween(br[0].x, br[0].y, br[1].x, br[1].y);

    // sword arm + katana
    const P = KEZ_POSES[u.anim] || KEZ_POSES[0];
    let hand = L([8, -38], [P.hx, P.hy], k), ang = lerp(-0.55, P.ang, k);
    hand = L(hand, [24, -48], c); ang = lerp(ang, 0.08, c);
    hand = L(hand, [7, -48], gath); ang = lerp(ang, 1.45, gath);
    if (spin >= 0) { ang += spin * Math.PI * 4; hand = L(hand, [10, -50], 1); }
    if (fall > 0) { hand = L(hand, [14, -30], fall); ang = lerp(ang, -1.2, fall); }
    const el = L(L([6, -46], [P.hx * 0.5 + 2, P.hy * 0.5 - 22], k), [14, -54], c);
    const K = (px, py) => { const r = rot(px, py, ang); return [hand[0] + r[0], hand[1] + r[1]]; };
    this.chain(Q, [K(-10, 0), K(0, 0)], 2.8, 0x2a2035);
    this.shape(Q, [K(0, -4), K(2, -4), K(2, 4), K(0, 4)], 0xc9a640);
    this.shape(Q, [K(2, -1.5), K(28, -2.2), K(44, -1.2), K(50, 1.2), K(30, 1.3), K(2, 1.5)], 0xe8eef5);
    if (k > 0.45 && !u.dying) {   // sword smear
      const arc = [];
      for (let i = 0; i <= 8; i++) { const a = lerp(ang + 1.2, ang, i / 8), r = rot(46, 0, a); arc.push(Q(hand[0] + r[0], hand[1] + r[1])); }
      g.lineStyle(4, 0x9fc0ff, (k - 0.45) * 1.6).strokePoints(arc, false);
    }
    this.chain(Q, [[4, -57], el, hand], 4, BLUE_D);
    this.chain(Q, [el, L(el, hand, 0.75)], 4.5, 0x3a3048);

    if (!u.dying) this.hpBar(u, Q, -98);
  }

  // Echo Slash ghost: a see-through blue copy of Kez that dashes forward, then fades
  drawGhost(f) {
    const p = Math.min(1, f.t / 200), fade = f.t > f.dur - 300 ? (f.dur - f.t) / 300 : 1;
    const x = lerp(f.x0, f.x1, 1 - (1 - p) * (1 - p));
    const gg = this.ghostG, g = this.g;
    gg.setAlpha(0.5 * fade);
    for (let i = 1; i <= 3 && p < 1; i++) {   // afterimage streaks while dashing
      const tx = lerp(f.x0, x, 1 - i * 0.25);
      g.lineStyle(3, 0x6f9cff, 0.4 * fade).lineBetween(tx - f.dir * 30, GROUND - 50 - i * 8, tx, GROUND - 50 - i * 8);
    }
    this.g = gg;
    this.drawKez({ id: 'kez', t: TYPES.kez, dir: f.dir, x, hp: TYPES.kez.hp, walk: 0, attacking: true, swing: 0, anim: 0,
                   cast: 0.9, castKind: 'slash', dying: 0, mslowT: 0, graveT: 0 });
    this.g = g;
  }

  // Echo Slash: a blue crescent wave in front of Kez (the 2nd one sits lower)
  drawSlash(f) {
    const g = this.g, p = f.t / f.dur, fade = 1 - p, Lg = KEZ.length;
    const grow = 0.6 + 0.4 * Math.min(1, p * 4), cx = f.x + f.dir * Lg * 0.3, cy = GROUND - (f.n === 1 ? 50 : 24);
    const rx = Lg * 0.65 * grow, ry = f.n === 1 ? 36 : 28, outer = [], inner = [];
    for (let i = 0; i <= 18; i++) { const a = -1.45 + 2.9 * i / 18; outer.push({ x: cx + f.dir * Math.cos(a) * rx, y: cy + Math.sin(a) * ry }); }
    for (let i = 18; i >= 0; i--) { const a = -1.45 + 2.9 * i / 18, m = 1 - 0.3 * Math.cos(a); inner.push({ x: cx + f.dir * Math.cos(a) * rx * m, y: cy + Math.sin(a) * ry * m }); }
    g.fillStyle(0x2f5fe0, 0.6 * fade).fillPoints(outer.concat(inner), true);
    g.lineStyle(3, 0xe6efff, 0.95 * fade).strokePoints(outer, false);
    g.lineStyle(1.5, 0x9fc0ff, 0.8 * fade).strokePoints(inner, false);
    for (let i = 0; i < 4; i++) {   // wind streaks
      const y = cy - 14 + i * 9, x0 = f.x + f.dir * (20 + p * 40 + i * 6);
      g.lineStyle(2, 0xbfd4ff, 0.7 * fade).lineBetween(x0, y, x0 + f.dir * 30, y);
    }
  }

  // Kez's death spin: a ring of katana cuts around him
  drawSpin(f) {
    const g = this.g, p = f.t / f.dur, fade = 1 - p, R = KEZ.deathR, cx = f.x, cy = GROUND - 40;
    g.fillStyle(0xc8b89a, 0.25 * fade).fillEllipse(cx, GROUND - 4, R * 2 * Math.min(1, p * 3), 22);
    g.fillStyle(0xdfe9ff, 0.35 * fade).fillEllipse(cx, cy, R * 2 * Math.min(1, p * 4), 90 * Math.min(1, p * 4));   // wind burst
    g.lineStyle(3, 0xffffff, 0.8 * fade).strokeEllipse(cx, GROUND - 4, R * 2 * Math.min(1, p * 2.5), 26);         // shock ring
    for (let i = 0; i < 5; i++) {
      const a0 = p * 11 + i * 1.26, rr = R * (0.45 + i * 0.14) * Math.min(1, 0.4 + p * 2);
      g.lineStyle(5 - i * 0.7, i % 2 ? 0xffffff : 0x6f9cff, fade);
      const arc = [];
      for (let j = 0; j <= 10; j++) { const a = a0 + j * 0.2; arc.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.45 }); }
      g.strokePoints(arc, false);
    }
    for (let i = 0; i < 10; i++) {
      const a = i * 0.63 + p * 3, rr = R * (0.3 + p * 0.8);
      g.fillStyle(0xb8a58a, 0.7 * fade).fillCircle(cx + Math.cos(a) * rr, GROUND - 8 - Math.abs(Math.sin(a)) * 30 * p, 2.5);
    }
  }

  // ---------- siege creep: cannon cart pulled by a beast ----------
  wheel(Q, cx, cy, r, ang, wood, band) {
    const g = this.g, c = Q(cx, cy), R = r * S;
    g.fillStyle(OUT).fillCircle(c.x, c.y, R + 2);
    g.fillStyle(wood).fillCircle(c.x, c.y, R);
    g.lineStyle(2.5, band).strokeCircle(c.x, c.y, R - 2);
    g.lineStyle(2, OUT);
    for (let i = 0; i < 4; i++) {
      const a = ang + i * Math.PI / 4, ca = Math.cos(a) * (R - 2), sa = Math.sin(a) * (R - 2);
      g.lineBetween(c.x - ca, c.y - sa, c.x + ca, c.y + sa);
    }
    g.fillStyle(band).fillCircle(c.x, c.y, 3).lineStyle(1.5, OUT).strokeCircle(c.x, c.y, 3);
  }

  drawSiege(u) {
    const C = palOf(u), dire = u.dir === -1, k = u.swing, g = this.g;
    const Q = this.tf(u, -k * 3, 0);   // recoil when firing
    const band = dire ? 0x2e2a2c : 0xd6dadf, barrel = dire ? 0x4a4446 : 0x9a6a3a;
    const fur = dire ? 0x4d4442 : 0x6f7a58, furS = dire ? 0x332c30 : 0x4e5a3c;

    // banner pole at the back
    this.chain(Q, [[-25, -16], [-27, -72]], 2.5, C.wood);
    const sw = Math.sin(this.time.now * 0.005 + u.x * 0.01) * 2;
    this.shape(Q, [[-27, -72], [-9 + sw, -68], [-13 + sw, -60], [-9 + sw, -52], [-26, -54]], dire ? 0xb02a1a : C.armor);

    // beast pulling the cart (far legs, body, near legs)
    const st = u.attacking ? 0 : Math.sin(u.walk) * 5;
    this.chain(Q, [[30, -12], [30 + st * 0.5, -6], [30 + st, -1]], 3.5, furS);
    this.chain(Q, [[44, -12], [44 - st * 0.5, -6], [44 - st, -1]], 3.5, furS);
    g.lineStyle(2.5, C.dark); const h1 = Q(16, -17), h2 = Q(27, -17); g.lineBetween(h1.x, h1.y, h2.x, h2.y);
    this.shape(Q, [[24, -10], [27, -22], [40, -25], [48, -18], [46, -9], [30, -7]], fur);
    if (dire) { this.shape(Q, [[29, -22], [31, -31], [35, -23]], C.bone); this.shape(Q, [[37, -24], [40, -33], [42, -23]], C.bone); }
    this.shape(Q, [[44, -22], [52, -26], [60, -20], [58, -13], [48, -14]], fur);
    this.shape(Q, [[50, -25], [47, -33], [54, -26]], C.bone);
    const eye = Q(55, -21); g.fillStyle(0xffe040).fillCircle(eye.x, eye.y, 1.8);
    this.chain(Q, [[33, -12], [33 - st * 0.5, -6], [33 - st, -1]], 3.5, fur);
    this.chain(Q, [[47, -12], [47 + st * 0.5, -6], [47 + st, -1]], 3.5, fur);

    // back wheel, cart bed
    this.wheel(Q, -14, -9, 9, u.walk * 0.5, C.wood, band);
    this.shape(Q, [[-26, -14], [20, -14], [22, -22], [-24, -24]], C.wood);

    // cannon barrel
    const a = 0.28;
    const B = (px, py) => { const r = rot(px, py, a); return [-12 + r[0], -28 + r[1]]; };
    this.shape(Q, [B(-8, -7), B(36, -6), B(36, 6), B(-8, 7)], barrel);
    for (const bx of [2, 22]) this.shape(Q, [B(bx, -8), B(bx + 4, -8), B(bx + 4, 8), B(bx, 8)], band);
    this.shape(Q, [B(34, -8), B(40, -8), B(40, 8), B(34, 8)], band);
    const mz = Q(...B(40, 0));
    g.fillStyle(OUT).fillCircle(mz.x, mz.y, 3.5);
    if (k > 0.6) { g.fillStyle(0xffa020, k).fillCircle(mz.x + u.dir * 6, mz.y - 2, 8 * k); g.fillStyle(0xfff0a0, k).fillCircle(mz.x + u.dir * 4, mz.y - 1, 4 * k); }

    // team dressing: green cloth (Radiant) or bone spikes (Dire)
    if (dire) {
      this.shape(Q, [[-24, -20], [-34, -30], [-21, -16]], C.bone);
      this.shape(Q, [[14, -21], [22, -32], [18, -16]], C.bone);
      this.shape(Q, [[-6, -22], [-4, -34], [0, -22]], C.bone);
    } else {
      this.shape(Q, [[-21, -24], [4, -24], [2, -10], [-4, -14], [-10, -8], [-16, -13], [-21, -9]], C.armor);
    }
    this.wheel(Q, 10, -9, 9, u.walk * 0.5 + 0.4, C.wood, band);

    this.hpBar(u, Q, -80);
  }
}

// Started by index.html once the saved settings (settings.json) have loaded.
function startGame(config) {
  applyConfig(config || buildConfig({}));
  window.game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W, height: H,
    backgroundColor: '#f4ecd8',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [Menu, Battle, Lobby]
  });
}

// When the window or phone changes shape (rotate, fullscreen, resize), resize the view to fill it.
let resizeTimer;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const w = viewW();
    if (w === W || !window.game || !game.scene || !document.getElementById('game')) return;
    W = w;
    game.scale.setGameSize(W, H);
    game.scene.getScenes(true).forEach(s => s.layout && s.layout());
  }, 150);
});
