// MachoCards game rules. Pure logic: no React, no network.
// Only the host's browser runs these functions; everyone else just draws the state it broadcasts.

export const SUITS = [
  { s: '♠', c: 'b', n: 'Spades' },
  { s: '♥', c: 'r', n: 'Hearts' },
  { s: '♦', c: 'r', n: 'Diamonds' },
  { s: '♣', c: 'b', n: 'Clubs' },
];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']; // v = index (A = 12, highest)
export const SL = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']; // range order, left to right
export const CPU_NAMES = ['Kofi', 'Ama', 'Yaw', 'Esi', 'Kwame', 'Abena'];

export const HUMAN_TURN_MS = 40000; // a card is played for a player who waits longer than this
export const OVER_AUTO_MS = 20000; // next round starts by itself after this

export function rnd(n) {
  if (globalThis.crypto && crypto.getRandomValues) {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] % n;
  }
  return Math.floor(Math.random() * n);
}
const pick = (arr) => arr[rnd(arr.length)];

export function defaultSettings() {
  return { aces: true, level: 'medium', peek: true, lo: 0, hi: 12 };
}

export function rangeCount(lo, hi, aces) {
  let c = 0;
  for (let i = lo; i <= hi; i++) {
    if (i === 0 && !aces) continue;
    c++;
  }
  return c;
}

// Makes sure settings are valid and that there are enough cards for everyone.
export function cleanSettings(s, players = 4) {
  const d = defaultSettings();
  const out = {
    aces: s?.aces !== false,
    level: ['easy', 'medium', 'hard'].includes(s?.level) ? s.level : d.level,
    peek: s?.peek !== false,
    lo: Number.isInteger(s?.lo) ? Math.max(0, Math.min(12, s.lo)) : d.lo,
    hi: Number.isInteger(s?.hi) ? Math.max(0, Math.min(12, s.hi)) : d.hi,
  };
  if (out.lo > out.hi) [out.lo, out.hi] = [out.hi, out.lo];
  // 4 suits × ranks must cover 5 cards each
  const need = Math.ceil((Math.max(2, players) * 5) / 4);
  while (rangeCount(out.lo, out.hi, out.aces) < need) {
    if (out.hi < 12) out.hi++;
    else if (out.lo > 0) out.lo--;
    else break;
  }
  return out;
}

export function inPlay(v, settings) {
  const r = RANKS[v];
  const i = SL.indexOf(r);
  if (r === 'A' && !settings.aces) return false;
  return i >= settings.lo && i <= settings.hi;
}

export function buildDeck(settings) {
  const d = [];
  SUITS.forEach((su, si) => {
    RANKS.forEach((r, ri) => {
      if (!inPlay(ri, settings)) return;
      d.push({ id: r + si, r, s: su.s, c: su.c, suit: si, v: ri, peek: false });
    });
  });
  for (let i = d.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function sortHand(h) {
  h.sort((a, b) => a.suit - b.suit || b.v - a.v);
}

export function newRoomState(code, host) {
  return {
    v: 0,
    code,
    hostId: host.id,
    gameId: null,
    seats: [{ id: host.id, name: host.name, cpu: false, bot: false }],
    settings: defaultSettings(),
    phase: 'waiting',
    round: 0,
    dealer: 0,
    leader: 0,
    turn: 0,
    hands: [],
    deck: [],
    dealSteps: [],
    dealIdx: 0,
    trick: [],
    req: null,
    pile: [],
    wins: [],
    win: null,
    seen: [],
    scores: [],
    tricks: [],
    gba: [],
    roundDelta: [],
    roundGba: [],
    lastRound: null,
    note: { t: 'Waiting for players…' },
    ev: { id: 0 },
  };
}

// ---------- messages ----------
// A message is either {t:'plain text'} or {p:seat, me:'text for that player', other:'text with {p} for everyone else'}
function setEv(st, kind, msg) {
  st.ev = { id: (st.ev?.id || 0) + 1, kind, ...msg };
}
const cardTxt = (c) => c.r + c.s;

// ---------- game flow ----------
export function startGame(st) {
  const n = st.seats.length;
  st.settings = cleanSettings(st.settings, n);
  st.gameId = Math.random().toString(36).slice(2, 10);
  st.scores = Array(n).fill(0);
  st.tricks = Array(n).fill(0);
  st.gba = Array(n).fill(0);
  st.round = 0;
  st.dealer = 0;
  st.pile = [];
  st.wins = [];
  st.trick = [];
  st.req = null;
  st.win = null;
  st.deck = [];
  st.lastRound = null;
  return startRound(st);
}

export function startRound(st) {
  const n = st.seats.length;
  st.round++;
  st.phase = 'collect';
  st.win = null;
  st.lastRound = null;
  st.roundDelta = Array(n).fill(0);
  st.roundGba = Array(n).fill(0);
  st.note = { t: 'Collecting the cards…' };
  return st.pile.length ? 700 : 50;
}

export function turnDelay(st) {
  const seat = st.seats[st.turn];
  return seat.cpu ? 800 + rnd(500) : HUMAN_TURN_MS;
}

// Called whenever the host's timer fires. Moves the game one step on.
// Returns how long to wait before the next automatic step (or null to wait for a person).
export function advance(st) {
  const n = st.seats.length;
  switch (st.phase) {
    case 'collect': {
      st.pile = [];
      st.wins = [];
      st.trick = [];
      st.req = null;
      st.seen = [];
      st.hands = st.seats.map(() => []);
      st.leader = (st.dealer + 1) % n;
      st.turn = st.leader;
      st.deck = buildDeck(st.settings);
      st.phase = 'shuffle';
      st.note = { p: st.dealer, me: 'You shuffle the cards…', other: '{p} shuffles the cards…' };
      setEv(st, 'info', { t: 'Round ' + st.round, sfx: 'shuffle' });
      return 2700;
    }
    case 'shuffle': {
      const order = [];
      for (let k = 1; k <= n; k++) order.push((st.dealer + k) % n);
      const steps = [];
      [3, 2].forEach((cnt, pass) => {
        order.forEach((p) => {
          for (let j = 0; j < cnt; j++) {
            steps.push({
              p,
              pass,
              first: j === 0,
              last: j === cnt - 1,
              peek: pass === 1 && j === cnt - 1 && st.settings.peek,
            });
          }
        });
      });
      st.dealSteps = steps;
      st.dealIdx = 0;
      st.phase = 'deal';
      st.note = {
        p: st.dealer,
        me: 'Dealing 3 cards to each player, starting from your right…',
        other: 'Dealing 3 cards to each player, starting from the right of {p}…',
      };
      return 300;
    }
    case 'deal': {
      if (st.dealIdx < st.dealSteps.length) {
        const s = st.dealSteps[st.dealIdx++];
        const order0 = (st.dealer + 1) % n;
        if (s.pass === 1 && s.first && s.p === order0) {
          st.note = { t: 'Now the last 2 cards each' + (st.settings.peek ? ' (one is shown)…' : '…') };
        }
        const card = st.deck.pop();
        card.peek = s.peek;
        st.hands[s.p].push(card);
        const lastOfPass0 = s.pass === 0 && s.p === (st.dealer + n) % n;
        return s.last ? (lastOfPass0 ? 950 : 540) : 300;
      }
      if (st.settings.peek) {
        st.phase = 'peek';
        st.note = { t: 'One card of each player is on the board…' };
        return 2100;
      }
      return pickup(st);
    }
    case 'peek':
      return pickup(st);
    case 'pickup': {
      st.phase = 'aside';
      const k = st.deck.length;
      st.note = { t: k ? `${k} card${k === 1 ? '' : 's'} set aside.` : 'All cards are dealt.' };
      return 1100;
    }
    case 'aside': {
      st.phase = 'play';
      st.note = { t: '' };
      setEv(st, 'info', {
        p: st.leader,
        me: 'You lead · play goes to the right',
        other: '{p} leads · play goes to the right',
        sfx: 'ping',
      });
      return turnDelay(st);
    }
    case 'play': {
      // timer ran out: a computer moves, or a slow player gets a card played for them
      const seat = st.seats[st.turn];
      const ci = seat.cpu ? chooseCard(st, st.turn) : autoCard(st, st.turn);
      if (!seat.cpu) {
        setEv(st, 'info', { p: st.turn, me: 'Time up! A card was played for you', other: 'Time up for {p}' });
      }
      return playCard(st, st.turn, ci);
    }
    case 'trick':
      return resolveTrick(st);
    case 'won': {
      const w = st.win;
      st.trick = [];
      st.req = null;
      st.win = null;
      st.leader = w;
      st.turn = w;
      if (st.hands.every((h) => h.length === 0)) return endRound(st);
      st.phase = 'play';
      st.note = { t: '' };
      return turnDelay(st);
    }
    case 'over':
      return startRound(st);
    default:
      return null;
  }
}

function pickup(st) {
  st.hands.forEach((h) => {
    h.forEach((c) => (c.peek = false));
    sortHand(h);
  });
  st.phase = 'pickup';
  st.note = { t: 'Everyone picks up their cards…' };
  setEv(st, 'none', { t: '', sfx: 'flip' });
  return 650;
}

// When a host takes over (or starts), how long until the next step for the current phase
export function resumeDelay(st) {
  if (st.phase === 'waiting') return null;
  if (st.phase === 'over') return OVER_AUTO_MS;
  if (st.phase === 'play') return turnDelay(st);
  return 600;
}

export function playCard(st, pi, ci) {
  const n = st.seats.length;
  const hand = st.hands[pi];
  const card = hand[ci];
  let gba = false;
  if (st.trick.length > 0 && card.suit !== st.req) {
    gba = hand.some((c) => c.suit === st.req);
  }
  hand.splice(ci, 1);
  const k = st.wins.length;
  st.trick.push({ p: pi, card });
  st.seen.push(card);
  st.pile.push({
    card,
    p: pi,
    k,
    rot: (k - 2) * 8 + rnd(9) - 4,
    off: (k - 2) * 13,
    jx: rnd(9) - 4,
    jy: rnd(9) - 4,
  });
  if (st.trick.length === 1) {
    st.req = card.suit;
    setEv(st, 'info', {
      p: pi,
      me: 'You request ' + SUITS[card.suit].s,
      other: '{p} requests ' + SUITS[card.suit].s,
      sfx: 'snap',
    });
  } else {
    setEv(st, 'none', { t: '', sfx: 'snap' });
  }
  if (gba) {
    st.scores[pi] -= 3;
    st.gba[pi]++;
    st.roundDelta[pi] -= 3;
    st.roundGba[pi]++;
    setEv(st, 'bad', {
      p: pi,
      me: `GBA! You had ${SUITS[st.req].s} but played another kind. −3 points`,
      other: `GBA! {p} had ${SUITS[st.req].s} but played another kind. −3 points`,
      sfx: 'gba',
    });
  }
  if (st.trick.length === n) {
    st.phase = 'trick';
    return gba ? 2300 : 1500;
  }
  st.turn = (st.turn + 1) % n;
  st.phase = 'play';
  return turnDelay(st);
}

function resolveTrick(st) {
  let w = -1;
  let best = -1;
  let wc = null;
  st.trick.forEach((t) => {
    if (t.card.suit === st.req && t.card.v > best) {
      best = t.card.v;
      w = t.p;
      wc = t.card;
    }
  });
  st.tricks[w]++;
  st.wins.push({ p: w, card: wc });
  st.win = w;
  st.phase = 'won';
  st.note = { p: w, me: 'You win the trick with ' + cardTxt(wc), other: '{p} wins the trick with ' + cardTxt(wc) };
  setEv(st, 'good', { p: w, me: 'You win the trick!', other: '{p} wins the trick!', sfx: 'win' });
  return 1500;
}

const cval = (c) => (c.r === '6' ? 3 : c.r === '7' ? 2 : 1);

function endRound(st) {
  const L = st.wins[st.wins.length - 1];
  const P = st.wins.length > 1 ? st.wins[st.wins.length - 2] : null;
  const sp = (c) => c.r === '6' || c.r === '7';
  let pts = cval(L.card);
  let why;
  if (P && sp(L.card) && sp(P.card) && L.card.suit !== P.card.suit) {
    pts = cval(L.card) + cval(P.card);
    why = ` (${cardTxt(P.card)} and ${cardTxt(L.card)}, different kinds)`;
  } else {
    why = ` (last trick won with ${cardTxt(L.card)})`;
  }
  st.scores[L.p] += pts;
  st.roundDelta[L.p] += pts;
  st.dealer = L.p;
  st.phase = 'over';
  st.lastRound = { p: L.p, pts };
  const ps = pts > 1 ? 's' : '';
  st.note = {
    p: L.p,
    me: `Round ${st.round} over. You take ${pts} point${ps}${why}. You shuffle and deal next.`,
    other: `Round ${st.round} over. {p} takes ${pts} point${ps}${why}. {p} shuffles and deals next.`,
  };
  setEv(st, 'good', {
    p: L.p,
    me: `You take ${pts} point${ps}!`,
    other: `{p} takes ${pts} point${ps}!`,
    sfx: 'round',
  });
  return OVER_AUTO_MS;
}

// ---------- computer players ----------
function lowest(arr, h) {
  let b = arr[0];
  arr.forEach((i) => {
    if (h[i].v < h[b].v) b = i;
  });
  return b;
}
function highest(arr, h) {
  let b = arr[0];
  arr.forEach((i) => {
    if (h[i].v > h[b].v) b = i;
  });
  return b;
}
function isBoss(st, card, h) {
  for (let v = card.v + 1; v <= 12; v++) {
    if (!inPlay(v, st.settings)) continue;
    const found =
      st.seen.some((c) => c.suit === card.suit && c.v === v) || h.some((c) => c.suit === card.suit && c.v === v);
    if (!found) return false;
  }
  return true;
}

export function chooseCard(st, pi) {
  const h = st.hands[pi];
  const lvl = st.settings.level;
  const idx = h.map((_, i) => i);
  if (st.trick.length === 0) {
    if (lvl === 'easy') return pick(idx);
    if (lvl === 'medium') return Math.random() < 0.6 ? highest(idx, h) : pick(idx);
    const bosses = idx.filter((i) => isBoss(st, h[i], h));
    if (bosses.length) return lowest(bosses, h);
    return lowest(idx, h);
  }
  const suitIdx = idx.filter((i) => h[i].suit === st.req);
  const offIdx = idx.filter((i) => h[i].suit !== st.req);
  let best = -1;
  st.trick.forEach((t) => {
    if (t.card.suit === st.req && t.card.v > best) best = t.card.v;
  });
  if (suitIdx.length) {
    const slip = lvl === 'easy' ? 0.35 : lvl === 'medium' ? 0.08 : 0;
    if (offIdx.length && Math.random() < slip) return pick(offIdx);
    const win = suitIdx.filter((i) => h[i].v > best);
    if (lvl === 'easy') return pick(suitIdx);
    if (lvl === 'medium') {
      if (win.length && Math.random() < 0.65) return lowest(win, h);
      return Math.random() < 0.6 ? lowest(suitIdx, h) : pick(suitIdx);
    }
    return win.length ? lowest(win, h) : lowest(suitIdx, h);
  }
  if (lvl === 'hard') return lowest(idx, h);
  if (lvl === 'medium' && Math.random() < 0.6) return lowest(idx, h);
  return pick(idx);
}

// Safe card for a player who ran out of time: never a Gba.
export function autoCard(st, pi) {
  const h = st.hands[pi];
  const idx = h.map((_, i) => i);
  if (st.trick.length) {
    const suitIdx = idx.filter((i) => h[i].suit === st.req);
    if (suitIdx.length) return lowest(suitIdx, h);
  }
  return lowest(idx, h);
}

// Turns a message object into text for one viewer.
export function fmtMsg(m, mySeat, seats) {
  if (!m) return '';
  if (m.t !== undefined) return m.t;
  if (m.p === mySeat) return m.me;
  const name = seats[m.p]?.name ?? 'Player';
  return (m.other || '').replace(/\{p\}/g, name);
}
