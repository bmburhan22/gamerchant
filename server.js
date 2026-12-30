'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const { Pool } = process.env.DATABASE_URL ? require('pg') : { Pool: null };

const PORT = Number(process.env.PORT || 8080);
const MAX_ROOMS = Number(process.env.MAX_ROOMS || 500);
const BOT_DELAY_MS = Math.max(0, Number(process.env.BOT_DELAY_MS ?? 650));
const ROOT = path.resolve(__dirname, 'public');
const COLORS = ['white', 'blue', 'green', 'red', 'black'];
const TOKENS = [...COLORS, 'gold'];
const COLOR_NAMES = {
  white: 'Diamond',
  blue: 'Sapphire',
  green: 'Emerald',
  red: 'Ruby',
  black: 'Onyx',
  gold: 'Gold',
};

// Official 90-card Splendor Classic deck ordered identically to gemerchant.org (c1..c90).
// Color blocks: black, blue, white, green, red (T1: 8 each, T2: 6 each, T3: 4 each).
// Cost tuple order: [white, blue, green, red, black].
const CARD_ROWS = [
  // Tier 1 — Black (c1..c8)
  [1, 'black', 0, [1, 1, 1, 1, 0]],
  [1, 'black', 0, [1, 2, 1, 1, 0]],
  [1, 'black', 0, [2, 2, 0, 1, 0]],
  [1, 'black', 0, [0, 0, 1, 3, 1]],
  [1, 'black', 0, [0, 0, 2, 1, 0]],
  [1, 'black', 0, [2, 0, 2, 0, 0]],
  [1, 'black', 0, [0, 0, 3, 0, 0]],
  [1, 'black', 1, [0, 4, 0, 0, 0]],
  // Tier 1 — Blue (c9..c16)
  [1, 'blue', 0, [1, 0, 1, 1, 1]],
  [1, 'blue', 0, [1, 0, 1, 2, 1]],
  [1, 'blue', 0, [1, 0, 2, 2, 0]],
  [1, 'blue', 0, [0, 1, 3, 1, 0]],
  [1, 'blue', 0, [1, 0, 0, 0, 2]],
  [1, 'blue', 0, [0, 0, 2, 0, 2]],
  [1, 'blue', 0, [0, 0, 0, 0, 3]],
  [1, 'blue', 1, [0, 0, 0, 4, 0]],
  // Tier 1 — White (c17..c24)
  [1, 'white', 0, [0, 1, 1, 1, 1]],
  [1, 'white', 0, [0, 1, 2, 1, 1]],
  [1, 'white', 0, [0, 2, 2, 0, 1]],
  [1, 'white', 0, [3, 1, 0, 0, 1]],
  [1, 'white', 0, [0, 0, 0, 2, 1]],
  [1, 'white', 0, [0, 2, 0, 0, 2]],
  [1, 'white', 0, [0, 3, 0, 0, 0]],
  [1, 'white', 1, [0, 0, 4, 0, 0]],
  // Tier 1 — Green (c25..c32)
  [1, 'green', 0, [1, 1, 0, 1, 1]],
  [1, 'green', 0, [1, 1, 0, 1, 2]],
  [1, 'green', 0, [0, 1, 0, 2, 2]],
  [1, 'green', 0, [1, 3, 1, 0, 0]],
  [1, 'green', 0, [2, 1, 0, 0, 0]],
  [1, 'green', 0, [0, 2, 0, 2, 0]],
  [1, 'green', 0, [0, 0, 0, 3, 0]],
  [1, 'green', 1, [0, 0, 0, 0, 4]],
  // Tier 1 — Red (c33..c40)
  [1, 'red', 0, [1, 1, 1, 0, 1]],
  [1, 'red', 0, [2, 1, 1, 0, 1]],
  [1, 'red', 0, [2, 0, 1, 0, 2]],
  [1, 'red', 0, [1, 0, 0, 1, 3]],
  [1, 'red', 0, [0, 2, 1, 0, 0]],
  [1, 'red', 0, [2, 0, 0, 2, 0]],
  [1, 'red', 0, [3, 0, 0, 0, 0]],
  [1, 'red', 1, [4, 0, 0, 0, 0]],
  // Tier 2 — Black (c41..c46)
  [2, 'black', 1, [3, 2, 2, 0, 0]],
  [2, 'black', 1, [3, 0, 3, 0, 2]],
  [2, 'black', 2, [0, 1, 4, 2, 0]],
  [2, 'black', 2, [0, 0, 5, 3, 0]],
  [2, 'black', 2, [5, 0, 0, 0, 0]],
  [2, 'black', 3, [0, 0, 0, 0, 6]],
  // Tier 2 — Blue (c47..c52)
  [2, 'blue', 1, [0, 2, 2, 3, 0]],
  [2, 'blue', 1, [0, 2, 3, 0, 3]],
  [2, 'blue', 2, [5, 3, 0, 0, 0]],
  [2, 'blue', 2, [2, 0, 0, 1, 4]],
  [2, 'blue', 2, [0, 5, 0, 0, 0]],
  [2, 'blue', 3, [0, 6, 0, 0, 0]],
  // Tier 2 — White (c53..c58)
  [2, 'white', 1, [0, 0, 3, 2, 2]],
  [2, 'white', 1, [2, 3, 0, 3, 0]],
  [2, 'white', 2, [0, 0, 1, 4, 2]],
  [2, 'white', 2, [0, 0, 0, 5, 3]],
  [2, 'white', 2, [0, 0, 0, 5, 0]],
  [2, 'white', 3, [6, 0, 0, 0, 0]],
  // Tier 2 — Green (c59..c64)
  [2, 'green', 1, [3, 0, 2, 3, 0]],
  [2, 'green', 1, [2, 3, 0, 0, 2]],
  [2, 'green', 2, [4, 2, 0, 0, 1]],
  [2, 'green', 2, [0, 5, 3, 0, 0]],
  [2, 'green', 2, [0, 0, 5, 0, 0]],
  [2, 'green', 3, [0, 0, 6, 0, 0]],
  // Tier 2 — Red (c65..c70)
  [2, 'red', 1, [2, 0, 0, 2, 3]],
  [2, 'red', 1, [0, 3, 0, 2, 3]],
  [2, 'red', 2, [1, 4, 2, 0, 0]],
  [2, 'red', 2, [3, 0, 0, 0, 5]],
  [2, 'red', 2, [0, 0, 0, 0, 5]],
  [2, 'red', 3, [0, 0, 0, 6, 0]],
  // Tier 3 — Black (c71..c74)
  [3, 'black', 3, [3, 3, 5, 3, 0]],
  [3, 'black', 4, [0, 0, 0, 7, 0]],
  [3, 'black', 4, [0, 0, 3, 6, 3]],
  [3, 'black', 5, [0, 0, 0, 7, 3]],
  // Tier 3 — Blue (c75..c78)
  [3, 'blue', 3, [3, 0, 3, 3, 5]],
  [3, 'blue', 4, [7, 0, 0, 0, 0]],
  [3, 'blue', 4, [6, 3, 0, 0, 3]],
  [3, 'blue', 5, [7, 3, 0, 0, 0]],
  // Tier 3 — White (c79..c82)
  [3, 'white', 3, [0, 3, 3, 5, 3]],
  [3, 'white', 4, [0, 0, 0, 0, 7]],
  [3, 'white', 4, [3, 0, 0, 3, 6]],
  [3, 'white', 5, [3, 0, 0, 0, 7]],
  // Tier 3 — Green (c83..c86)
  [3, 'green', 3, [5, 3, 0, 3, 3]],
  [3, 'green', 4, [0, 7, 0, 0, 0]],
  [3, 'green', 4, [3, 6, 3, 0, 0]],
  [3, 'green', 5, [0, 7, 3, 0, 0]],
  // Tier 3 — Red (c87..c90)
  [3, 'red', 3, [3, 5, 3, 0, 3]],
  [3, 'red', 4, [0, 0, 7, 0, 0]],
  [3, 'red', 4, [0, 3, 6, 3, 0]],
  [3, 'red', 5, [0, 0, 7, 3, 0]],
];

function sparseCost(tuple) {
  const cost = {};
  COLORS.forEach((c, i) => {
    if (tuple[i] > 0) cost[c] = tuple[i];
  });
  return cost;
}

const CARD_DATA = CARD_ROWS.map(([tier, color, points, tuple], i) => ({
  id: `c${i + 1}`,
  tier,
  color,
  points,
  cost: sparseCost(tuple),
}));

// Official 10 Splendor Classic nobles (n0..n9), matching noble-atlas.png 5x2 grid.
// Observed directly in HAR: n0={white:4,blue:4}, n1={blue:4,green:4}, n2={green:4,red:4}, n4={black:4,white:4}.
const NOBLE_ROWS = [
  [4, 4, 0, 0, 0], // n0
  [0, 4, 4, 0, 0], // n1
  [0, 0, 4, 4, 0], // n2
  [0, 0, 0, 4, 4], // n3
  [4, 0, 0, 0, 4], // n4
  [3, 3, 3, 0, 0], // n5
  [0, 3, 3, 3, 0], // n6
  [0, 0, 3, 3, 3], // n7
  [3, 0, 0, 3, 3], // n8
  [3, 3, 0, 0, 3], // n9
];

const NOBLES = NOBLE_ROWS.map((tuple, i) => ({
  id: `n${i}`,
  points: 3,
  cost: sparseCost(tuple),
}));

const BOT_NAMES = ['Aurelia', 'Lorenzo', 'Beatrice', 'Cosimo'];
const rooms = new Map();
const sessions = new Map();
const streams = new Map();
const botTimers = new Map();

const STATE_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: 5,
    })
  : null;

async function initializePersistence() {
  if (pool) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS gamerchant_rooms (
        code text PRIMARY KEY,
        data jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS gamerchant_sessions (
        token text PRIMARY KEY,
        room_code text NOT NULL,
        player_id text NOT NULL
      );
    `);
    const [rr, ss] = await Promise.all([
      pool.query('SELECT code, data FROM gamerchant_rooms'),
      pool.query('SELECT token, room_code, player_id FROM gamerchant_sessions'),
    ]);
    for (const row of rr.rows) rooms.set(row.code, row.data);
    for (const row of ss.rows) sessions.set(row.token, { code: row.room_code, playerId: row.player_id });
  } else {
    try {
      const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      for (const r of saved.rooms || []) {
        if (r?.code && r.game ? Array.isArray(r.game.decks) : r?.code) {
          rooms.set(r.code, r);
        }
      }
      for (const [t, v] of saved.sessions || []) {
        if (rooms.has(v?.code)) sessions.set(t, v);
      }
    } catch {
      // Fresh state
    }
  }
}

async function persist(room) {
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO gamerchant_rooms(code, data, updated_at)
         VALUES($1, $2::jsonb, now())
         ON CONFLICT(code) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [room.code, JSON.stringify(room)]
      );
      await client.query('DELETE FROM gamerchant_sessions WHERE room_code = $1', [room.code]);
      for (const [token, s] of sessions) {
        if (s.code === room.code) {
          await client.query(
            'INSERT INTO gamerchant_sessions(token, room_code, player_id) VALUES($1, $2, $3)',
            [token, s.code, s.playerId]
          );
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('PostgreSQL persistence failed:', err.message);
    } finally {
      client.release();
    }
  } else {
    try {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      const tmp = `${STATE_FILE}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify({ rooms: [...rooms.values()], sessions: [...sessions.entries()] })
      );
      fs.renameSync(tmp, STATE_FILE);
    } catch (err) {
      console.error('State persistence failed:', err.message);
    }
  }
}

const rand = (n) => crypto.randomInt(n);
const clone = (x) => JSON.parse(JSON.stringify(x));
const zero = () => Object.fromEntries(TOKENS.map((c) => [c, 0]));
const total = (g) => TOKENS.reduce((sum, c) => sum + (g[c] || 0), 0);

function shuffle(items) {
  const arr = clone(items);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[rand(chars.length)];
  return s;
}

function makePlayerId() {
  return crypto.randomBytes(8).toString('hex');
}

function score(player) {
  return (
    player.cards.reduce((sum, c) => sum + c.points, 0) +
    player.nobles.reduce((sum, n) => sum + n.points, 0)
  );
}

function bonus(player) {
  const out = Object.fromEntries(COLORS.map((c) => [c, 0]));
  for (const card of player.cards) out[card.color]++;
  return out;
}

function optimalPayment(player, card) {
  const disc = bonus(player);
  const pay = zero();
  let shortfall = 0;
  for (const c of COLORS) {
    const need = Math.max(0, (card.cost[c] || 0) - disc[c]);
    pay[c] = Math.min(need, player.gems[c]);
    shortfall += need - pay[c];
  }
  if (shortfall > player.gems.gold) return null;
  pay.gold = shortfall;
  return pay;
}

function validatePayment(player, card, rawPayment) {
  if (!rawPayment || typeof rawPayment !== 'object') return optimalPayment(player, card);
  const disc = bonus(player);
  const pay = zero();
  let shortfall = 0;
  for (const c of COLORS) {
    const raw = rawPayment[c] ?? 0;
    const val = Number(raw);
    if (!Number.isInteger(val) || val < 0) throw new Error('Invalid payment');
    if (val > player.gems[c]) throw new Error('You do not have enough gems');
    const need = Math.max(0, (card.cost[c] || 0) - disc[c]);
    if (val > need) throw new Error('Payment exceeds card cost');
    pay[c] = val;
    shortfall += need - val;
  }
  const rawGold = rawPayment.gold ?? 0;
  const goldVal = Number(rawGold);
  if (!Number.isInteger(goldVal) || goldVal < 0) throw new Error('Invalid gold payment');
  if (goldVal > player.gems.gold) throw new Error('You do not have enough gold');
  if (goldVal !== shortfall) throw new Error('Payment does not match card cost');
  pay.gold = goldVal;
  return pay;
}

function newGamePlayer(p) {
  return {
    id: p.id,
    name: p.name,
    bot: Boolean(p.bot),
    seat: p.seat,
    gems: zero(),
    cards: [],
    reserved: [],
    nobles: [],
  };
}

function gameSetup(room) {
  const ordered = [...room.players].sort((a, b) => a.seat - b.seat);
  const n = ordered.length;
  const gemCount = n === 2 ? 4 : n === 3 ? 5 : 7;
  const decks = [
    shuffle(CARD_DATA.filter((c) => c.tier === 1)),
    shuffle(CARD_DATA.filter((c) => c.tier === 2)),
    shuffle(CARD_DATA.filter((c) => c.tier === 3)),
  ];
  const market = decks.map((deck) => deck.splice(0, 4));
  return {
    players: ordered.map(newGamePlayer),
    decks,
    market,
    nobles: shuffle(NOBLES).slice(0, n + 1),
    bank: {
      white: gemCount,
      blue: gemCount,
      green: gemCount,
      red: gemCount,
      black: gemCount,
      gold: 5,
    },
    turn: 0,
    round: 1,
    moves: 0,
    status: 'playing',
    finalRound: false,
    pending: null,
    winners: [],
    log: [],
  };
}

function publicRoom(room, viewerId) {
  const r = clone(room);
  if (r.game) {
    r.game.decks = r.game.decks.map((d) => d.length);
    for (const p of r.game.players) {
      if (p.id !== viewerId) {
        p.reserved = p.reserved.map((c) => ({ hidden: true, tier: c.tier }));
      }
    }
  }
  return r;
}

function snapshot(room, playerId) {
  return {
    code: room.code,
    playerId,
    room: publicRoom(room, playerId),
  };
}

function addLog(game, text) {
  game.log.unshift({ round: game.round, text });
  if (game.log.length > 60) game.log.length = 60;
}

function formatGems(gems) {
  return TOKENS.filter((c) => (gems[c] || 0) > 0)
    .map((c) => `${COLOR_NAMES[c]} ×${gems[c]}`)
    .join(', ');
}

function activePlayer(game) {
  return game.players[game.turn];
}

function eligibleNobles(game, player) {
  const disc = bonus(player);
  return game.nobles.filter((n) => COLORS.every((c) => disc[c] >= (n.cost[c] || 0)));
}

function claimNoble(game, player, noble) {
  player.nobles.push(noble);
  game.nobles = game.nobles.filter((n) => n.id !== noble.id);
  addLog(game, `${player.name} welcomed a noble, Prestige +3`);
}

function findMarketCard(game, cardId) {
  for (let t = 0; t < game.market.length; t++) {
    for (let i = 0; i < game.market[t].length; i++) {
      const card = game.market[t][i];
      if (card && card.id === cardId) return { card, tierIndex: t, slotIndex: i };
    }
  }
  return null;
}

function finishTurn(game) {
  const p = activePlayer(game);
  const held = total(p.gems);
  if (held > 10) {
    game.pending = { type: 'discard', count: held - 10 };
    return;
  }

  const eligible = eligibleNobles(game, p);
  if (eligible.length === 1) {
    claimNoble(game, p, eligible[0]);
  } else if (eligible.length > 1) {
    game.pending = { type: 'noble', ids: eligible.map((n) => n.id) };
    return;
  }

  if (!game.finalRound && game.players.some((x) => score(x) >= 15)) {
    game.finalRound = true;
    addLog(game, 'Final round begins');
  }

  if (game.finalRound && game.turn === game.players.length - 1) {
    const sorted = [...game.players].sort(
      (a, b) => score(b) - score(a) || a.cards.length - b.cards.length
    );
    const topScore = score(sorted[0]);
    const topCards = sorted[0].cards.length;
    game.winners = sorted
      .filter((x) => score(x) === topScore && x.cards.length === topCards)
      .map((x) => x.id);
    game.status = 'finished';
    addLog(game, 'Game finished');
    return;
  }

  if (game.turn === game.players.length - 1) game.round++;
  game.turn = (game.turn + 1) % game.players.length;
}

function readTokenMap(raw, label) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Invalid ${label}`);
  }
  const map = zero();
  for (const c of TOKENS) {
    const v = raw[c] ?? 0;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid ${label}`);
    map[c] = n;
  }
  return map;
}

function applyAction(game, player, action) {
  if (game.status !== 'playing') throw new Error('The game is over');
  if (!player || player.id !== activePlayer(game).id) throw new Error('It is not your turn');
  if (!action || typeof action !== 'object') throw new Error('Invalid action');

  if (game.pending?.type === 'discard' && action.type !== 'discard') {
    throw new Error('Discard excess tokens first');
  }
  if (game.pending?.type === 'noble' && action.type !== 'noble') {
    throw new Error('Choose a visiting noble first');
  }
  if (!game.pending && (action.type === 'discard' || action.type === 'noble')) {
    throw new Error('That action is not available');
  }

  if (action.type === 'take') {
    const gems = readTokenMap(action.gems, 'gem selection');
    if (gems.gold !== 0) throw new Error('Gold cannot be taken directly');
    const selected = COLORS.filter((c) => gems[c] > 0);
    const sum = selected.reduce((s, c) => s + gems[c], 0);
    const availableColors = COLORS.filter((c) => game.bank[c] > 0).length;
    if (availableColors === 0) throw new Error('No colored gems remain in the bank');

    if (selected.length === 1 && gems[selected[0]] === 2) {
      const c = selected[0];
      if (game.bank[c] < 4) {
        throw new Error('Take two of the same color only when at least 4 remain');
      }
      game.bank[c] -= 2;
      player.gems[c] += 2;
      addLog(game, `${player.name} took ${formatGems(gems)}`);
    } else {
      const required = Math.min(3, availableColors);
      if (sum !== required || selected.some((c) => gems[c] !== 1)) {
        throw new Error(`Take ${required} different gem colors or 2 of one color with 4+ left`);
      }
      for (const c of selected) {
        if (game.bank[c] < 1) throw new Error('That gem pile is empty');
      }
      for (const c of selected) {
        game.bank[c]--;
        player.gems[c]++;
      }
      addLog(game, `${player.name} took ${formatGems(gems)}`);
    }
  } else if (action.type === 'reserve') {
    if (player.reserved.length >= 3) throw new Error('You already have 3 reserved cards');
    let card = null;
    if (action.cardId) {
      const found = findMarketCard(game, String(action.cardId));
      if (!found) throw new Error('That card is unavailable');
      card = found.card;
      game.market[found.tierIndex][found.slotIndex] = game.decks[found.tierIndex].shift() || null;
    } else {
      const tier = Number(action.tier);
      if (![1, 2, 3].includes(tier)) throw new Error('Invalid deck tier');
      card = game.decks[tier - 1].shift() || null;
      if (!card) throw new Error('That deck is empty');
    }
    player.reserved.push(card);
    if (game.bank.gold > 0) {
      game.bank.gold--;
      player.gems.gold++;
    }
    addLog(game, `${player.name} reserved a tier ${card.tier} card`);
  } else if (action.type === 'buy') {
    const cardId = String(action.cardId || '');
    const reservedIndex = player.reserved.findIndex((c) => c.id === cardId);
    let card = null;
    let marketRef = null;
    if (reservedIndex >= 0) {
      card = player.reserved[reservedIndex];
    } else {
      marketRef = findMarketCard(game, cardId);
      card = marketRef?.card || null;
    }
    if (!card) throw new Error('Card unavailable');

    const pay = validatePayment(player, card, action.payment);
    if (!pay) throw new Error('You cannot afford that card');

    for (const t of TOKENS) {
      player.gems[t] -= pay[t];
      game.bank[t] += pay[t];
    }
    if (reservedIndex >= 0) {
      player.reserved.splice(reservedIndex, 1);
    } else {
      game.market[marketRef.tierIndex][marketRef.slotIndex] =
        game.decks[marketRef.tierIndex].shift() || null;
    }
    player.cards.push(card);
    addLog(
      game,
      `${player.name} bought ${COLOR_NAMES[card.color]} card${card.points ? `, Prestige +${card.points}` : ''}`
    );
  } else if (action.type === 'discard') {
    const gems = readTokenMap(action.gems, 'discard selection');
    let sum = 0;
    for (const t of TOKENS) {
      if (gems[t] > player.gems[t]) throw new Error('You cannot discard tokens you do not hold');
      sum += gems[t];
    }
    if (sum !== game.pending.count) {
      throw new Error(`Discard exactly ${game.pending.count} tokens`);
    }
    for (const t of TOKENS) {
      player.gems[t] -= gems[t];
      game.bank[t] += gems[t];
    }
    game.pending = null;
    addLog(game, `${player.name} returned ${formatGems(gems)}`);
  } else if (action.type === 'noble') {
    const nobleId = String(action.nobleId || '');
    const noble = game.nobles.find((n) => n.id === nobleId);
    if (!noble || !game.pending.ids.includes(noble.id)) {
      throw new Error('That noble is not available');
    }
    claimNoble(game, player, noble);
    game.pending = null;
  } else if (action.type === 'pass') {
    addLog(game, `${player.name} passed`);
  } else {
    throw new Error('Unknown action');
  }

  game.moves++;
  finishTurn(game);
}

function chooseBotAction(game, player) {
  if (game.pending?.type === 'discard') {
    let remaining = game.pending.count;
    const gems = zero();
    // Discard non-gold colors with highest count first
    const ordered = [...COLORS].sort((a, b) => player.gems[b] - player.gems[a]).concat('gold');
    for (const t of ordered) {
      const n = Math.min(remaining, player.gems[t]);
      gems[t] = n;
      remaining -= n;
    }
    return { type: 'discard', gems };
  }

  if (game.pending?.type === 'noble') {
    return { type: 'noble', nobleId: game.pending.ids[0] };
  }

  const buyable = [];
  for (const row of game.market) {
    for (const card of row) {
      if (!card) continue;
      const payment = optimalPayment(player, card);
      if (payment) buyable.push({ card, payment });
    }
  }
  for (const card of player.reserved) {
    const payment = optimalPayment(player, card);
    if (payment) buyable.push({ card, payment });
  }
  if (buyable.length > 0) {
    buyable.sort((a, b) => b.card.points - a.card.points || a.card.tier - b.card.tier);
    const pick = buyable[0];
    return { type: 'buy', cardId: pick.card.id, payment: pick.payment };
  }

  const available = COLORS.filter((c) => game.bank[c] > 0);
  if (available.length > 0) {
    const twoColor = COLORS.find((c) => game.bank[c] >= 4 && player.gems[c] < 2 && total(player.gems) <= 8);
    if (twoColor && available.length < 3) {
      const gems = zero();
      gems[twoColor] = 2;
      return { type: 'take', gems };
    }
    const takeCount = Math.min(3, available.length);
    const chosen = available
      .sort((a, b) => game.bank[b] - game.bank[a] || player.gems[a] - player.gems[b])
      .slice(0, takeCount);
    const gems = zero();
    for (const c of chosen) gems[c] = 1;
    return { type: 'take', gems };
  }

  if (player.reserved.length < 3) {
    const topCard = game.market[2].find(Boolean) || game.market[1].find(Boolean) || game.market[0].find(Boolean);
    if (topCard) return { type: 'reserve', cardId: topCard.id };
  }

  return { type: 'pass' };
}

function clearBotTimer(code) {
  const existing = botTimers.get(code);
  if (existing) {
    clearTimeout(existing);
    botTimers.delete(code);
  }
}

function scheduleBotIfNeeded(room) {
  clearBotTimer(room.code);
  const game = room.game;
  if (!game || game.status !== 'playing' || !activePlayer(game)?.bot) return;
  const timer = setTimeout(() => {
    botTimers.delete(room.code);
    const current = rooms.get(room.code);
    if (!current?.game || current.game.status !== 'playing') return;
    const bot = activePlayer(current.game);
    if (!bot?.bot) return;
    try {
      applyAction(current.game, bot, chooseBotAction(current.game, bot));
      current.revision++;
      emit(current);
      scheduleBotIfNeeded(current);
    } catch (err) {
      console.error('Bot turn failed:', err.message);
    }
  }, BOT_DELAY_MS);
  timer.unref();
  botTimers.set(room.code, timer);
}

function emit(room) {
  persist(room).catch((err) => console.error(err));
  const clients = streams.get(room.code);
  if (!clients) return;
  for (const client of clients) {
    const sess = sessions.get(client.token);
    if (!sess) continue;
    try {
      client.res.write(`data: ${JSON.stringify({ room: publicRoom(room, sess.playerId) })}\n\n`);
    } catch {
      clients.delete(client);
    }
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

function fail(res, status, message) {
  sendJson(res, status, { error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) {
        reject(new Error('Request too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getToken(req, u) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7);
  return u.searchParams.get('token') || '';
}

function nextEmptySeat(room) {
  const taken = new Set(room.players.map((p) => p.seat));
  for (let s = 0; s < room.capacity; s++) {
    if (!taken.has(s)) return s;
  }
  return -1;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.bin': 'application/octet-stream',
  '.json': 'application/json; charset=utf-8',
};

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  else if (rel === '/play' || rel === '/play/') rel = '/play/index.html';

  const filePath = path.resolve(ROOT, `.${rel}`);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    return fail(res, 403, 'Forbidden');
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return fail(res, 404, 'Not found');

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isImmutable = pathname.startsWith('/immutable/');
    const headers = {
      'content-type': contentType,
      'cache-control': isImmutable
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
      'accept-ranges': 'bytes',
    };

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
        if (start >= 0 && start <= end && start < stat.size) {
          headers['content-range'] = `bytes ${start}-${end}/${stat.size}`;
          headers['content-length'] = String(end - start + 1);
          res.writeHead(206, headers);
          if (req.method === 'HEAD') return res.end();
          return fs.createReadStream(filePath, { start, end }).pipe(res);
        }
      }
      res.writeHead(416, { 'content-range': `bytes */${stat.size}` });
      return res.end();
    }

    headers['content-length'] = String(stat.size);
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

async function route(req, res) {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const parts = u.pathname.split('/').filter(Boolean);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'Content-Type, Authorization',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    });
    return res.end();
  }

  if (req.method === 'GET' && u.pathname === '/health') {
    return sendJson(res, 200, { ok: true, rooms: rooms.size });
  }

  if (req.method === 'POST' && u.pathname === '/api/rooms') {
    if (rooms.size >= MAX_ROOMS) {
      return fail(res, 503, 'No room capacity available. Please try again later.');
    }
    let body;
    try {
      body = await readBody(req);
    } catch (err) {
      return fail(res, 400, err.message);
    }
    const name = String(body.name || '').trim().slice(0, 16);
    if (!name) return fail(res, 400, 'Enter a player name');
    const variant = String(body.variant || 'classic');
    if (variant !== 'classic') {
      return fail(res, 400, 'Only Splendor Classic is supported');
    }
    const mode = body.mode === 'practice' ? 'practice' : 'friends';
    const capacity = Math.max(2, Math.min(4, Number(body.capacity) || 4));

    let code;
    do {
      code = makeRoomCode();
    } while (rooms.has(code));

    const hostId = makePlayerId();
    const token = crypto.randomBytes(24).toString('hex');
    const room = {
      code,
      capacity,
      mode,
      variant: 'classic',
      options: {},
      hostId,
      revision: 0,
      players: [{ id: hostId, name, bot: false, seat: 0 }],
      game: null,
      createdAt: Date.now(),
    };

    if (mode === 'practice') {
      for (let s = 1; s < capacity; s++) {
        room.players.push({
          id: makePlayerId(),
          name: BOT_NAMES[(s - 1) % BOT_NAMES.length],
          bot: true,
          seat: s,
        });
      }
      room.game = gameSetup(room);
      addLog(room.game, 'The game has started. Good luck!');
    }

    rooms.set(code, room);
    sessions.set(token, { code, playerId: hostId });
    persist(room).catch((err) => console.error(err));
    return sendJson(res, 201, { ...snapshot(room, hostId), token });
  }

  if (parts[0] === 'api' && parts[1] === 'rooms' && parts[2]) {
    const code = parts[2].toUpperCase();
    const room = rooms.get(code);
    if (!room) return fail(res, 404, 'Room not found');
    const action = parts[3];

    if (req.method === 'POST' && action === 'join') {
      let body;
      try {
        body = await readBody(req);
      } catch (err) {
        return fail(res, 400, err.message);
      }
      const name = String(body.name || '').trim().slice(0, 16);
      if (!name) return fail(res, 400, 'Enter a player name');
      if (room.game) return fail(res, 409, 'This game has already started');
      const seat = nextEmptySeat(room);
      if (seat < 0) return fail(res, 409, 'Room is full');

      const playerId = makePlayerId();
      const token = crypto.randomBytes(24).toString('hex');
      room.players.push({ id: playerId, name, bot: false, seat });
      room.players.sort((a, b) => a.seat - b.seat);
      room.revision++;
      sessions.set(token, { code: room.code, playerId });
      emit(room);
      return sendJson(res, 200, { ...snapshot(room, playerId), token });
    }

    const token = getToken(req, u);
    const sess = sessions.get(token);
    if (!sess || sess.code !== room.code || !room.players.some((p) => p.id === sess.playerId)) {
      return fail(res, 401, 'Join this room again');
    }

    if (req.method === 'GET' && !action) {
      return sendJson(res, 200, {
        playerId: sess.playerId,
        room: publicRoom(room, sess.playerId),
      });
    }

    if (req.method === 'GET' && action === 'events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
        'x-content-type-options': 'nosniff',
      });
      res.write(`data: ${JSON.stringify({ room: publicRoom(room, sess.playerId) })}\n\n`);
      const heartbeat = setInterval(() => {
        try {
          res.write(': keepalive\n\n');
        } catch {
          clearInterval(heartbeat);
        }
      }, 25000);
      heartbeat.unref();

      const client = { res, token };
      if (!streams.has(room.code)) streams.set(room.code, new Set());
      streams.get(room.code).add(client);
      req.on('close', () => {
        clearInterval(heartbeat);
        streams.get(room.code)?.delete(client);
      });
      return;
    }

    if (req.method === 'POST' && action) {
      let body;
      try {
        body = await readBody(req);
      } catch (err) {
        return fail(res, 400, err.message);
      }

      try {
        if (action === 'start') {
          if (sess.playerId !== room.hostId) throw new Error('Only the host can start');
          if (room.game) throw new Error('Game already started');
          if (room.players.length < 2) throw new Error('At least two players are required');
          room.game = gameSetup(room);
          addLog(room.game, 'The game has started. Good luck!');
        } else if (action === 'bot') {
          if (sess.playerId !== room.hostId) throw new Error('Only the host can add bots');
          if (room.game) throw new Error('Game already started');
          const requestedSeat =
            body.seat !== undefined && body.seat !== null ? Number(body.seat) : nextEmptySeat(room);
          if (
            !Number.isInteger(requestedSeat) ||
            requestedSeat < 0 ||
            requestedSeat >= room.capacity ||
            room.players.some((p) => p.seat === requestedSeat)
          ) {
            throw new Error('Seat is unavailable');
          }
          room.players.push({
            id: makePlayerId(),
            name: BOT_NAMES[requestedSeat % BOT_NAMES.length],
            bot: true,
            seat: requestedSeat,
          });
          room.players.sort((a, b) => a.seat - b.seat);
        } else if (action === 'remove') {
          if (sess.playerId !== room.hostId) throw new Error('Only the host can remove players');
          if (room.game) throw new Error('Cannot remove players after game starts');
          const targetId = String(body.playerId || '');
          if (targetId === room.hostId) throw new Error('The host cannot be removed');
          const before = room.players.length;
          room.players = room.players.filter((p) => p.id !== targetId);
          if (room.players.length === before) throw new Error('Player not found');
          for (const [t, s] of sessions) {
            if (s.code === room.code && s.playerId === targetId) sessions.delete(t);
          }
        } else if (action === 'options') {
          if (sess.playerId !== room.hostId) throw new Error('Only the host can change settings');
          if (room.game) throw new Error('Game already started');
          room.options = body && typeof body === 'object' ? clone(body) : {};
        } else if (action === 'action') {
          if (!room.game) throw new Error('Game has not started');
          if (Number(body.revision) !== room.revision) {
            return fail(res, 409, 'Board changed. Please try again.');
          }
          const player = room.game.players.find((p) => p.id === sess.playerId);
          applyAction(room.game, player, body.action);
        } else if (action === 'rematch') {
          if (sess.playerId !== room.hostId || room.game?.status !== 'finished') {
            throw new Error('Only the host can start a rematch after the game ends');
          }
          room.game = gameSetup(room);
          addLog(room.game, 'A new game has started. Good luck!');
        } else {
          return fail(res, 404, 'Unknown room action');
        }

        room.revision++;
        emit(room);
        scheduleBotIfNeeded(room);
        return sendJson(res, 200, {
          playerId: sess.playerId,
          room: publicRoom(room, sess.playerId),
        });
      } catch (err) {
        return fail(res, 400, err.message);
      }
    }

    return fail(res, 404, 'Not found');
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    return serveStatic(req, res, u.pathname);
  }

  fail(res, 404, 'Not found');
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    console.error('Unhandled request error:', err);
    if (!res.headersSent) fail(res, 500, 'Internal server error');
    else res.end();
  });
});

initializePersistence()
  .then(() =>
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`Gamerchant Classic listening on ${PORT}`);
    })
  )
  .catch((err) => {
    console.error('Persistence initialization failed:', err);
    process.exit(1);
  });

const cleanupTimer = setInterval(() => {
  for (const [code, room] of rooms) {
    const activeStreams = streams.get(code)?.size || 0;
    if (Date.now() - room.createdAt > 24 * 60 * 60 * 1000 && activeStreams === 0) {
      clearBotTimer(code);
      rooms.delete(code);
      for (const [t, s] of sessions) {
        if (s.code === code) sessions.delete(t);
      }
    }
  }
}, 60000);
cleanupTimer.unref();

process.on('SIGTERM', () => {
  for (const code of botTimers.keys()) clearBotTimer(code);
  server.close(() => process.exit(0));
});
