'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

let proc;
let base;
let tmpDataDir;

function zero() {
  return { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
}

async function req(url, { token, body, headers } = {}) {
  const res = await fetch(base + url, {
    method: body !== undefined ? 'POST' : 'GET',
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, headers: res.headers, data };
}

before(async () => {
  const port = 18000 + Math.floor(Math.random() * 1000);
  base = `http://127.0.0.1:${port}`;
  tmpDataDir = path.join(__dirname, '..', 'data');
  proc = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), BOT_DELAY_MS: '50' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(base + '/health');
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not start');
});

after(() => {
  proc?.kill();
  try {
    fs.rmSync(tmpDataDir, { recursive: true, force: true });
  } catch {}
});

test('serves exact gemerchant landing, play shell, immutable assets, and audio Range 206', async () => {
  const home = await req('/');
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/);
  assert.match(home.data, /id="create-room"/);
  assert.doesNotMatch(home.data, /umami-rho-khaki/);

  const play = await req('/play/?room=ABC234');
  assert.equal(play.status, 200);
  assert.match(play.data, /app-PNHUELO3\.js/);
  assert.match(play.data, /\/play\/enhancements\.css/);
  assert.match(play.data, /\/play\/enhancements\.js/);
  assert.doesNotMatch(play.data, /umami-rho-khaki/);

  for (const enh of ['/play/enhancements.css', '/play/enhancements.js']) {
    const r = await fetch(base + enh);
    assert.equal(r.status, 200, `Expected 200 for ${enh}`);
  }

  for (const asset of [
    '/immutable/css/site-ce11de04e01e2b8e.css',
    '/immutable/css/site-17b4d09569153078.css',
    '/immutable/js/landing-BW2M7CCC.js',
    '/immutable/js/en/app-PNHUELO3.js',
    '/immutable/js/chunks/chunk-J6GH2OAC.js',
    '/immutable/js/chunks/chunk-QDTZXKYG.js',
    '/immutable/js/chunks/chunk-GFNWKQ4F.js',
    '/immutable/js/chunks/chunk-NUFRM6SI.js',
    '/immutable/js/chunks/chunk-VC46IEJQ.js',
    '/immutable/media/art-d8dfdf1e95200618/noble-atlas.png',
    '/immutable/media/audio-bacbe99793b89d2f/effects.bin',
    '/immutable/static/favicon-a6294b21eb56cf8c.svg',
  ]) {
    const r = await fetch(base + asset);
    assert.equal(r.status, 200, `Expected 200 for ${asset}`);
    assert.match(r.headers.get('cache-control'), /immutable/);
  }

  const mp3Range = await fetch(
    base + '/immutable/media/audio-bacbe99793b89d2f/splendor-xavier-thiry.mp3',
    { headers: { range: 'bytes=0-15' } }
  );
  assert.equal(mp3Range.status, 206);
  assert.equal((await mp3Range.arrayBuffer()).byteLength, 16);
});

test('room lifecycle matches exact gemerchant schema and supports bot seats & remove', async () => {
  const badVar = await req('/api/rooms?lang=en', {
    body: { name: 'Alice', capacity: 2, mode: 'friends', variant: 'duel' },
  });
  assert.equal(badVar.status, 400);

  const a = await req('/api/rooms?lang=en', {
    body: { name: 'Alice', capacity: 3, mode: 'friends', variant: 'classic' },
  });
  assert.equal(a.status, 201);
  assert.equal(a.data.code, a.data.room.code);
  assert.equal(a.data.playerId, a.data.room.hostId);
  assert.ok(a.data.token);
  assert.equal(a.data.room.variant, 'classic');
  assert.equal(a.data.room.mode, 'friends');
  assert.deepEqual(a.data.room.options, {});

  const b = await req(`/api/rooms/${a.data.code}/join?lang=en`, { body: { name: 'Bob' } });
  assert.equal(b.status, 200);
  assert.equal(b.data.code, a.data.code);

  const bot = await req(`/api/rooms/${a.data.code}/bot?lang=en`, {
    token: a.data.token,
    body: { seat: 2 },
  });
  assert.equal(bot.status, 200);
  assert.equal(bot.data.room.players.find((p) => p.seat === 2).bot, true);

  const start = await req(`/api/rooms/${a.data.code}/start?lang=en`, {
    token: a.data.token,
    body: {},
  });
  assert.equal(start.status, 200);
  const g = start.data.room.game;
  assert.deepEqual(g.decks, [36, 26, 16]);
  assert.equal(g.market.length, 3);
  for (const row of g.market) assert.equal(row.length, 4);
  assert.equal(g.nobles.length, 4);
  for (const n of g.nobles) {
    assert.match(n.id, /^n[0-9]$/);
    assert.equal(n.points, 3);
    assert.ok(n.cost && typeof n.cost === 'object');
    assert.equal(n.requires, undefined);
  }
  assert.equal(g.bank.white, 5);
  assert.equal(g.bank.gold, 5);

  const allCardIds = g.market.flat().map((c) => c.id);
  for (const id of allCardIds) assert.match(id, /^c([1-9]|[1-8]\d|90)$/);
});

test('take rules, reserve privacy, gold payment override, stale revision, and discard pending', async () => {
  const a = await req('/api/rooms?lang=en', {
    body: { name: 'Host', capacity: 2, mode: 'friends', variant: 'classic' },
  });
  const b = await req(`/api/rooms/${a.data.code}/join?lang=en`, { body: { name: 'Guest' } });
  const started = await req(`/api/rooms/${a.data.code}/start?lang=en`, {
    token: a.data.token,
    body: {},
  });
  let room = started.data.room;

  // Reject stale revision
  const stale = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision - 1, action: { type: 'take', gems: { ...zero(), white: 1, blue: 1, green: 1 } } },
  });
  assert.equal(stale.status, 409);

  // Reject taking gold
  const goldTake = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), gold: 1, white: 1, blue: 1 } } },
  });
  assert.equal(goldTake.status, 400);

  // Reject taking 0 gems
  const zeroTake = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: zero() } },
  });
  assert.equal(zeroTake.status, 400);

  // Reject taking 4 different gems
  const fourTake = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), white: 1, blue: 1, green: 1, red: 1 } } },
  });
  assert.equal(fourTake.status, 400);

  // Reject mixed 2 of one color + 1 of another
  const mixedTake = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), white: 2, blue: 1 } } },
  });
  assert.equal(mixedTake.status, 400);

  // Allow taking 1 gem even when 5 piles are available (flexible rule)
  const oneTake = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), blue: 1 } } },
  });
  assert.equal(oneTake.status, 200);
  room = oneTake.data.room;
  assert.equal(room.game.bank.blue, 3);
  assert.equal(room.game.players[0].gems.blue, 1);

  // Guest can take 2 different gems even though 5 colors remain (4 red + 1 green style flexibility)
  const twoDiff = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: b.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), red: 1, green: 1 } } },
  });
  assert.equal(twoDiff.status, 200);
  room = twoDiff.data.room;
  assert.equal(room.game.players[1].gems.red, 1);
  assert.equal(room.game.players[1].gems.green, 1);

  // Valid take 2 same when bank has 4 (2-player start)
  const take2 = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), white: 2 } } },
  });
  assert.equal(take2.status, 200);
  room = take2.data.room;
  assert.equal(room.game.bank.white, 2);
  assert.equal(room.game.players[0].gems.white, 2);
  assert.match(room.game.log[0].text, /Diamond ×2/);

  // Guest tries take 2 white when bank has 2 -> rejected
  const badTake2 = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: b.data.token,
    body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), white: 2 } } },
  });
  assert.equal(badTake2.status, 400);

  // Guest reserves a face-up card -> gains gold, hidden from Host
  const targetCard = room.game.market[0][0];
  const rsv = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: b.data.token,
    body: { revision: room.revision, action: { type: 'reserve', cardId: targetCard.id } },
  });
  assert.equal(rsv.status, 200);
  room = rsv.data.room;
  assert.equal(room.game.players[1].gems.gold, 1);
  assert.equal(room.game.players[1].reserved[0].id, targetCard.id);

  const hostView = await req(`/api/rooms/${room.code}?lang=en`, { token: a.data.token });
  assert.deepEqual(hostView.data.room.game.players[1].reserved[0], {
    hidden: true,
    tier: targetCard.tier,
  });

  // Host reserves from deck tier 2
  const deckRsv = await req(`/api/rooms/${room.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: room.revision, action: { type: 'reserve', tier: 2 } },
  });
  assert.equal(deckRsv.status, 200);
  room = deckRsv.data.room;
  assert.equal(room.game.decks[1], 25);
  assert.equal(room.game.players[0].gems.gold, 1);

  // Drive turns to trigger discard pending (>10 tokens) and test buy with custom gold payment
  const takeColors = [
    { white: 1, blue: 1, green: 1 },
    { blue: 1, green: 1, red: 1 },
    { red: 1, black: 1, green: 1 },
  ];
  for (let i = 0; i < 3; i++) {
    // Guest takes 3
    let r = await req(`/api/rooms/${room.code}/action?lang=en`, {
      token: b.data.token,
      body: { revision: room.revision, action: { type: 'take', gems: { ...zero(), ...takeColors[i] } } },
    });
    assert.equal(r.status, 200, `Guest take ${i}: ${JSON.stringify(r.data)}`);
    room = r.data.room;
    if (room.game.pending?.type === 'discard') {
      const p = room.game.players[1];
      let left = room.game.pending.count;
      const discard = zero();
      for (const c of ['white', 'blue', 'green', 'red', 'black']) {
        const n = Math.min(left, p.gems[c]);
        discard[c] = n;
        left -= n;
      }
      r = await req(`/api/rooms/${room.code}/action?lang=en`, {
        token: b.data.token,
        body: { revision: room.revision, action: { type: 'discard', gems: discard } },
      });
      assert.equal(r.status, 200);
      room = r.data.room;
    }

    // Host buys first affordable card with custom gold override if possible, else passes
    const host = room.game.players[0];
    const affordable = room.game.market.flat().find((card) => {
      if (!card) return false;
      let miss = 0;
      for (const c of ['white', 'blue', 'green', 'red', 'black']) {
        const disc = host.cards.filter((x) => x.color === c).length;
        miss += Math.max(0, (card.cost[c] || 0) - disc - host.gems[c]);
      }
      return miss <= host.gems.gold;
    });
    if (affordable && i === 2) {
      // Pay using 1 gold substituting a colored gem if available
      const pay = zero();
      let miss = 0;
      for (const c of ['white', 'blue', 'green', 'red', 'black']) {
        const need = Math.max(0, (affordable.cost[c] || 0) - host.cards.filter((x) => x.color === c).length);
        pay[c] = Math.min(need, host.gems[c]);
        miss += need - pay[c];
      }
      pay.gold = miss;
      if (pay.gold === 0 && host.gems.gold > 0) {
        const sub = ['white', 'blue', 'green', 'red', 'black'].find((c) => pay[c] > 0);
        if (sub) {
          pay[sub]--;
          pay.gold++;
        }
      }
      r = await req(`/api/rooms/${room.code}/action?lang=en`, {
        token: a.data.token,
        body: { revision: room.revision, action: { type: 'buy', cardId: affordable.id, payment: pay } },
      });
      assert.equal(r.status, 200, `Host custom buy failed: ${JSON.stringify(r.data)}`);
      room = r.data.room;
    } else {
      r = await req(`/api/rooms/${room.code}/action?lang=en`, {
        token: a.data.token,
        body: { revision: room.revision, action: { type: 'pass' } },
      });
      assert.equal(r.status, 200);
      room = r.data.room;
    }
  }
});

test('SSE stream authenticates via Authorization header and streams live room updates', async () => {
  const a = await req('/api/rooms?lang=en', {
    body: { name: 'Eve', capacity: 2, mode: 'friends', variant: 'classic' },
  });
  const unauth = await fetch(`${base}/api/rooms/${a.data.code}/events?lang=en`);
  assert.equal(unauth.status, 401);

  const sseRes = await fetch(`${base}/api/rooms/${a.data.code}/events?lang=en`, {
    headers: { authorization: `Bearer ${a.data.token}` },
  });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get('content-type'), /text\/event-stream/);
  assert.equal(sseRes.headers.get('x-accel-buffering'), 'no');
  const reader = sseRes.body.getReader();
  const first = await reader.read();
  assert.match(new TextDecoder().decode(first.value), /^data: \{"room":/);

  const joined = await req(`/api/rooms/${a.data.code}/join?lang=en`, { body: { name: 'Frank' } });
  assert.equal(joined.status, 200);

  const second = await reader.read();
  const text = new TextDecoder().decode(second.value);
  assert.match(text, /"Frank"/);
  await reader.cancel();
});

test('practice mode auto-fills bots, starts immediately, and bot advances turn', async () => {
  const a = await req('/api/rooms?lang=en', {
    body: { name: 'Solo', capacity: 2, mode: 'practice', variant: 'classic' },
  });
  assert.equal(a.status, 201);
  assert.equal(a.data.room.players.length, 2);
  assert.equal(a.data.room.players[1].bot, true);
  assert.equal(a.data.room.game.status, 'playing');

  const moved = await req(`/api/rooms/${a.data.code}/action?lang=en`, {
    token: a.data.token,
    body: { revision: a.data.room.revision, action: { type: 'take', gems: { ...zero(), white: 1, blue: 1, green: 1 } } },
  });
  assert.equal(moved.status, 200);

  // Wait for bot turn (BOT_DELAY_MS=50)
  await new Promise((r) => setTimeout(r, 250));
  const after = await req(`/api/rooms/${a.data.code}?lang=en`, { token: a.data.token });
  assert.equal(after.data.room.game.turn, 0);
  assert.equal(after.data.room.game.round, 2);
  assert.equal(after.data.room.revision, moved.data.room.revision + 1);
});
