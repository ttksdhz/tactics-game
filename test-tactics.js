// Headless tests for Emberfall Tactics.
// Loads game/index.html's inline script in a vm with DOM stubs and checks
// the pure rules (movement, combat, abilities, turns, AI, win/lose).
// Run: node test-tactics.js
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, 'game', 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error('FAIL: no inline script found'); process.exit(1); }

// ---- DOM stubs: init() runs, drawBoard runs once, nothing touches a real browser
function ctxStub() {
  return new Proxy({}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return undefined;
      if (typeof k === 'string') return (...a) => undefined;
      return undefined;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
function elStub() {
  const el = {
    style: {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    addEventListener() {},
    getContext: () => ctxStub(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 640 }),
    textContent: '',
    disabled: false,
    onclick: null,
  };
  let _html = '';
  Object.defineProperty(el, 'innerHTML', { get: () => _html, set: (v) => { _html = String(v); } });
  return el;
}
const sandbox = {
  console,
  document: {
    getElementById: () => elStub(),
    addEventListener() {},
  },
  location: { search: '' },
  localStorage: { getItem: () => null, setItem() {} },
  requestAnimationFrame: () => {},
  setTimeout: (fn) => 0,
  URLSearchParams,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(m[1], sandbox);
const T = sandbox.TACTICS;
if (!T) { console.error('FAIL: TACTICS export missing'); process.exit(1); }

let pass = 0, fail = 0;
const results = [];
function check(name, cond, extra) {
  if (cond) { pass++; results.push('PASS ' + name); }
  else { fail++; results.push('FAIL ' + name + (extra ? ' — ' + extra : '')); }
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// ---- setup ---------------------------------------------------------------
const g = T.createGame(0, 42);
const ally = (t) => g.units.find(u => u.type === t && u.side === 'ally');
const foe = (t) => g.units.find(u => u.type === t && u.side === 'foe');

check('createGame: 10 units, 5v5', g.units.length === 10 &&
  T.aliveUnits(g, 'ally').length === 5 && T.aliveUnits(g, 'foe').length === 5);
check('createGame: round 1, ally phase', g.round === 1 && g.phase === 'ally');
check('createGame: no winner yet', g.winner === null);

// ---- terrain & movement ---------------------------------------------------
check('tileAt: rock blocks at (3,2)', T.tileAt(g, 3, 2).blocks === true);
check('tileAt: forest at (1,1)', T.tileChar(g, 1, 1) === 'F');
check('tileAt: high ground at (3,0)', T.tileChar(g, 3, 0) === 'H');
check('tileAt: shrine at (2,7)', T.tileChar(g, 2, 7) === 'S');
check('tileAt: vent at (4,4)', T.tileChar(g, 4, 4) === 'V');

const vg = ally('vanguard'); // (1,7), move 3
const reach = T.reachableTiles(g, vg);
check('reachableTiles: vanguard has moves', reach.length >= 6, 'got ' + reach.length);
check('reachableTiles: cannot enter rock', !reach.some(t => t.x === 3 && t.y === 2));
check('reachableTiles: cannot enter occupied tile', !reach.some(t => t.x === 3 && t.y === 7)); // ranger sits there
check('reachableTiles: forest costs 2 (mystic move 2 cannot reach far forest)',
  (() => {
    const my = ally('mystic'); // (5,7), move 2
    const r = T.reachableTiles(g, my);
    // forest at (5,6)? no — (5,6) is '.', forest at (1,6)? row6 '...##...' no forest.
    // use a constructed case: put mystic next to forest (1,1)
    my.x = 1; my.y = 2;
    const r2 = T.reachableTiles(g, my);
    const forestTile = r2.find(t => t.x === 1 && t.y === 1);
    return forestTile && forestTile.cost === 2;
  })());

// ---- ranges & combat math -------------------------------------------------
const rg = ally('ranger'); // (3,7), range 3
const br = foe('brute');   // (1,0)
check('canAttack: ranger cannot hit brute across the map', T.canAttack(g, rg, br) === false);
check('canAttack: true in range', (() => { rg.x = 1; rg.y = 3; return T.canAttack(g, rg, br); })());
rg.x = 3; rg.y = 7; // restore
check('hitChance: max-range shot −5%', (() => {
  const g2 = T.createGame(0, 7);
  const rg2 = g2.units.find(u => u.type === 'ranger');
  const br2 = g2.units.find(u => u.type === 'brute');
  rg2.x = 1; rg2.y = 4; br2.x = 1; br2.y = 1; // dist 3 = ranger max range, forest though
  br2.x = 4; br2.y = 4; // open plains, dist 3
  const hc = T.hitChance(g2, rg2, br2);
  return hc.chance === 90 && hc.reasons.join().includes('long range');
})());
check('hitChance: base 95 in the open', T.hitChance(g, rg, br).chance === 95);
check('hitChance: forest cover −15%', (() => {
  br.x = 1; br.y = 1; // forest tile
  const hc = T.hitChance(g, rg, br);
  br.x = 1; br.y = 0;
  return hc.chance === 80 && hc.reasons.join().includes('forest');
})());
check('hitChance: high ground attacker +5 (capped 98)', (() => {
  rg.x = 3; rg.y = 0; // high ground
  const hc = T.hitChance(g, rg, br);
  rg.x = 3; rg.y = 7;
  return hc.chance === 98;
})());
check('damageOf: forest defender −2', (() => {
  br.x = 1; br.y = 1;
  const d = T.damageOf(g, rg, br);
  br.x = 1; br.y = 0;
  return d === 2; // ranger dmg 4 − forest 2
})());
check('damageOf: high ground attacker +1', (() => {
  rg.x = 3; rg.y = 0;
  const d = T.damageOf(g, rg, br);
  rg.x = 3; rg.y = 7;
  return d === 5; // 4 + 1
})());
check('damageOf: weakened attacker −2, minimum 1', (() => {
  rg.weakened = true;
  br.x = 1; br.y = 1;
  const d = T.damageOf(g, rg, br);
  rg.weakened = false; br.x = 1; br.y = 0;
  return d === 1; // 4 − 2 weaken − 2 forest, floored at 1
})());
check('previewAttack: lethal flag', (() => {
  br.hp = 3;
  const p = T.previewAttack(g, rg, br);
  br.hp = br.maxHp;
  return p.kill === true && p.dmg === 4;
})());

// ---- attack resolution -----------------------------------------------------
check('resolveAttack: forced hit deals damage and marks acted', (() => {
  const g2 = T.createGame(0, 7);
  const a = g2.units.find(u => u.type === 'ranger');
  const t = g2.units.find(u => u.type === 'brute');
  a.x = 1; a.y = 3; t.x = 1; t.y = 0;
  g2.rng = () => 0.01; // always hit, never crit (ranger crit 0 anyway)
  const ev = T.resolveAttack(g2, a, t);
  return ev.hit === true && ev.dmg === 4 && t.hp === 11 && a.acted === true;
})());
check('resolveAttack: forced miss reports the reason', (() => {
  const g2 = T.createGame(0, 7);
  const a = g2.units.find(u => u.type === 'ranger');
  const t = g2.units.find(u => u.type === 'brute');
  a.x = 1; a.y = 3; t.x = 1; t.y = 1; // forest
  g2.rng = () => 0.99; // always miss
  const ev = T.resolveAttack(g2, a, t);
  return ev.hit === false && t.hp === t.maxHp && /forest/.test(ev.missWhy);
})());
check('resolveAttack: kill marks dead and checkEnd wins', (() => {
  const g2 = T.createGame(0, 7);
  g2.rng = () => 0.01;
  for (const f of T.aliveUnits(g2, 'foe')) {
    const a = T.aliveUnits(g2, 'ally')[0];
    a.acted = false; a.x = f.x; a.y = f.y - 1 >= 0 ? f.y - 1 : f.y + 1;
    f.hp = 1;
    T.resolveAttack(g2, a, f);
  }
  return T.checkEnd(g2) === 'ally' && g2.winner === 'ally';
})());
check('checkEnd: losing when all allies die', (() => {
  const g2 = T.createGame(0, 7);
  for (const a of T.aliveUnits(g2, 'ally')) { a.hp = 0; a.alive = false; }
  return T.checkEnd(g2) === 'foe';
})());

// ---- turns ------------------------------------------------------------------
check('startPhase: foe phase resets acted, ally phase bumps round', (() => {
  const g2 = T.createGame(0, 7);
  const a = T.aliveUnits(g2, 'ally')[0];
  a.acted = true;
  T.startPhase(g2, 'foe');
  const foeActed = T.aliveUnits(g2, 'foe').every(u => u.acted === false);
  T.startPhase(g2, 'ally');
  return foeActed && g2.round === 2 && a.acted === false;
})());
check('sideDone: true when all acted', (() => {
  const g2 = T.createGame(0, 7);
  for (const a of T.aliveUnits(g2, 'ally')) a.acted = true;
  return T.sideDone(g2, 'ally') === true;
})());

// ---- abilities ---------------------------------------------------------------
check('ability mend: heals but caps at max HP', (() => {
  const g2 = T.createGame(0, 7);
  const cl = g2.units.find(u => u.type === 'cleric');
  const vg2 = g2.units.find(u => u.type === 'vanguard');
  vg2.hp = 14; cl.x = 2; cl.y = 6; vg2.x = 1; vg2.y = 7;
  const ev = T.useAbility(g2, cl, vg2);
  return ev && ev.healed === 2 && vg2.hp === 16 && cl.ability.cdLeft === 2;
})());
check('ability burst: hits target and adjacent enemies only', (() => {
  const g2 = T.createGame(0, 7);
  const my = g2.units.find(u => u.type === 'mystic');
  const br2 = g2.units.find(u => u.type === 'brute');
  const sp2 = g2.units.find(u => u.type === 'spitter');
  my.x = 3; my.y = 3; br2.x = 3; br2.y = 2; sp2.x = 4; sp2.y = 2; // adjacent to brute
  const far = g2.units.find(u => u.type === 'hexer');
  const farHp = far.hp;
  const ev = T.useAbility(g2, my, br2);
  return ev && br2.hp === br2.maxHp - 3 && sp2.hp === sp2.maxHp - 3 && far.hp === farHp;
})());
check('ability slam: damage and shove', (() => {
  const g2 = T.createGame(0, 7);
  const vg2 = g2.units.find(u => u.type === 'vanguard');
  const br2 = g2.units.find(u => u.type === 'brute');
  vg2.x = 1; vg2.y = 1; br2.x = 1; br2.y = 0;
  const ev = T.useAbility(g2, vg2, br2);
  // shove blocked: (1,-1) out of bounds, so no push; damage 4 (no cover on (1,0))
  return ev && ev.dmg === 4 && br2.hp === 11 && !ev.pushed;
})());
check('ability pierce: ignores forest cover', (() => {
  const g2 = T.createGame(0, 7);
  const rg2 = g2.units.find(u => u.type === 'ranger');
  const br2 = g2.units.find(u => u.type === 'brute');
  rg2.x = 1; rg2.y = 3; br2.x = 1; br2.y = 1; // forest
  g2.rng = () => 0.01;
  const ev = T.useAbility(g2, rg2, br2);
  return ev && ev.dmg === 6 && br2.hp === 9; // 6, not 6−2
})());
check('ability weaken: hex cuts damage', (() => {
  const g2 = T.createGame(0, 7);
  const hx = g2.units.find(u => u.type === 'hexer');
  const vg2 = g2.units.find(u => u.type === 'vanguard');
  hx.x = 2; hx.y = 6; vg2.x = 1; vg2.y = 7;
  const ev = T.useAbility(g2, hx, vg2);
  const d = T.damageOf(g2, vg2, hx);
  return ev && ev.weakened === true && vg2.weakened === true && d === 4; // 6 − 2
})());
check('shadowstep: tiles within 3, not blocked or occupied', (() => {
  const g2 = T.createGame(0, 7);
  const ro = g2.units.find(u => u.type === 'rogue');
  ro.x = 4; ro.y = 4;
  const tiles = T.shadowstepTiles(g2, ro);
  return tiles.length > 10 &&
    !tiles.some(t => t.x === 3 && t.y === 2) && // rock
    tiles.every(t => T.manhattan(ro.x, ro.y, t.x, t.y) <= 3);
})());

// ---- terrain end-of-activation effects ----------------------------------------
check('finishActivation: ember vent burns 2', (() => {
  const g2 = T.createGame(0, 7);
  const u = T.aliveUnits(g2, 'ally')[0];
  u.x = 4; u.y = 4; // vent
  const hp = u.hp;
  const fx = T.finishActivation(g2, u);
  return fx && fx.terrain === 'vent' && u.hp === hp - 2 && u.acted === true;
})());
check('finishActivation: shrine heals 2', (() => {
  const g2 = T.createGame(0, 7);
  const u = T.aliveUnits(g2, 'ally')[0];
  u.x = 2; u.y = 7; // shrine
  u.hp = u.maxHp - 5;
  const fx = T.finishActivation(g2, u);
  return fx && fx.terrain === 'shrine' && u.hp === u.maxHp - 3;
})());

// ---- AI -----------------------------------------------------------------------
check('aiChooseAction: attacks when a target is in range', (() => {
  const g2 = T.createGame(0, 7);
  const br2 = g2.units.find(u => u.type === 'brute');
  const vg2 = g2.units.find(u => u.type === 'vanguard');
  br2.x = 2; br2.y = 2; vg2.x = 2; vg2.y = 3; // adjacent
  const plan = T.aiChooseAction(g2, br2);
  return plan && plan.target === vg2 && plan.move === null;
})());
check('aiChooseAction: picks the kill when one is available', (() => {
  const g2 = T.createGame(0, 7);
  const br2 = g2.units.find(u => u.type === 'brute');
  const vg2 = g2.units.find(u => u.type === 'vanguard');
  const rg2 = g2.units.find(u => u.type === 'ranger');
  br2.x = 2; br2.y = 2; vg2.x = 2; vg2.y = 3; vg2.hp = 14;
  rg2.x = 3; rg2.y = 2; rg2.hp = 3; // killable (brute dmg 6)
  const plan = T.aiChooseAction(g2, br2);
  return plan && plan.target === rg2;
})());
check('aiChooseAction: closes distance when nothing is in range', (() => {
  const g2 = T.createGame(0, 7);
  const br2 = g2.units.find(u => u.type === 'brute');
  br2.x = 0; br2.y = 0;
  const plan = T.aiChooseAction(g2, br2);
  const nearest = (x, y) => Math.min(...T.aliveUnits(g2, 'ally').map(a => T.manhattan(x, y, a.x, a.y)));
  const d0 = nearest(0, 0);
  const d1 = plan && plan.move ? nearest(plan.move.x, plan.move.y) : 99;
  return plan && plan.move && d1 < d0 && plan.target === null;
})());
check('runAiPhase: every foe ends acted', (() => {
  const g2 = T.createGame(0, 7);
  g2.rng = () => 0.5;
  T.runAiPhase(g2);
  return T.aliveUnits(g2, 'foe').every(u => u.acted === true);
})());
check('runAiPhase: deterministic with the same seed', (() => {
  const mk = () => { const gg = T.createGame(0, 99); T.runAiPhase(gg); return gg.units.map(u => [u.x, u.y, u.hp, u.alive]).join('|'); };
  return mk() === mk();
})());

// ---- scoring --------------------------------------------------------------------
check('starsFor: fast flawless win is 3 stars', (() => {
  const g2 = T.createGame(0, 7);
  g2.round = 5;
  return T.starsFor(g2) === 3;
})());
check('starsFor: slow bloody win is 1 star', (() => {
  const g2 = T.createGame(0, 7);
  g2.round = 12;
  g2.units.filter(u => u.side === 'ally').slice(0, 3).forEach(u => { u.alive = false; });
  return T.starsFor(g2) === 1;
})());

// ---- report -----------------------------------------------------------------------
for (const r of results) console.log(r);
console.log(`\n${pass} passed, ${fail} failed, ${pass + fail} total`);
process.exit(fail ? 1 : 0);
