// The host is the player whose browser runs the game for the room.
// It keeps the true game state, moves the computers, checks every move and
// broadcasts the result to everyone. If the host leaves, another player takes over.
import {
  advance,
  startGame,
  startRound,
  playCard,
  resumeDelay,
  turnDelay,
  cleanSettings,
  CPU_NAMES,
} from './engine.js';

const LEAVE_GRACE_MS = 4000;

export class HostGame {
  constructor(state, emit) {
    this.st = state;
    this.emit = emit; // (state) => void : broadcast + show
    this.timer = null;
    this.present = {}; // id -> {name}
    this.missing = {};
    this.dead = false;
    this.iv = setInterval(() => this.checkSeats(), 1500);
  }

  destroy() {
    this.dead = true;
    clearTimeout(this.timer);
    clearInterval(this.iv);
  }

  publish() {
    if (this.dead) return;
    this.st.v++;
    this.emit(this.st);
  }

  // publish, then wait `delay` ms before the next automatic step
  push(delay) {
    this.publish();
    this.schedule(delay);
  }

  schedule(delay) {
    clearTimeout(this.timer);
    if (delay == null || this.dead) return;
    this.timer = setTimeout(() => {
      if (this.dead) return;
      if (this.st.phase === 'over') this.nextRound();
      else this.push(advance(this.st));
    }, delay);
  }

  resume() {
    this.push(resumeDelay(this.st));
  }

  // ---------- who is here ----------
  setPresence(map) {
    this.present = map || {};
    this.checkSeats();
  }

  checkSeats() {
    if (this.dead) return;
    const st = this.st;
    const now = Date.now();
    let changed = false;
    let turnSeatChanged = false;

    // seated people who left or came back
    st.seats.forEach((s, i) => {
      if (s.bot) return;
      if (this.present[s.id] || s.id === st.hostId) {
        delete this.missing[s.id];
        if (s.cpu && st.phase !== 'waiting') {
          s.cpu = false;
          changed = true;
          if (i === st.turn) turnSeatChanged = true;
          this.info({ t: `${s.name} is back!` });
        }
      } else {
        if (!this.missing[s.id]) this.missing[s.id] = now;
        else if (now - this.missing[s.id] > LEAVE_GRACE_MS && !s.cpu) {
          if (st.phase === 'waiting') {
            s.gone = true;
          } else {
            s.cpu = true;
            if (i === st.turn) turnSeatChanged = true;
            this.info({ t: `${s.name} left. A computer plays for them.` });
          }
          changed = true;
        }
      }
    });
    if (st.phase === 'waiting') {
      const before = st.seats.length;
      st.seats = st.seats.filter((s) => !s.gone);
      if (st.seats.length !== before) changed = true;
      // people waiting in the room get a seat (or take a computer's seat)
      for (const id of Object.keys(this.present)) {
        if (st.seats.some((s) => s.id === id)) continue;
        const seat = { id, name: this.present[id].name || 'Player', cpu: false, bot: false };
        if (st.seats.length < 4) {
          st.seats.push(seat);
          changed = true;
        } else {
          const b = st.seats.findIndex((s) => s.bot);
          if (b > -1) {
            st.seats[b] = seat;
            changed = true;
          }
        }
      }
    }

    if (!changed) return;
    if (st.phase === 'play' && turnSeatChanged) this.push(turnDelay(st));
    else this.publish();
  }

  info(msg) {
    this.st.ev = { id: (this.st.ev?.id || 0) + 1, kind: 'info', ...msg };
  }

  // Between rounds, people watching take over seats played by computers.
  fillSeats() {
    const st = this.st;
    const seatedIds = new Set(st.seats.map((s) => s.id));
    const watchers = Object.keys(this.present).filter((id) => !seatedIds.has(id));
    for (const id of watchers) {
      const i = st.seats.findIndex((s) => s.bot || (s.cpu && !this.present[s.id]));
      if (i < 0) break;
      const old = st.seats[i].name;
      const name = this.present[id].name || 'Player';
      st.seats[i] = { id, name, cpu: false, bot: false };
      this.info({ t: `${name} takes over ${old}'s seat` });
    }
  }

  nextRound() {
    this.fillSeats();
    this.push(startRound(this.st));
  }

  // ---------- actions from players ----------
  // a = {type, ...}; `from` is the id of the player who sent it
  action(from, a) {
    if (this.dead || !a) return;
    const st = this.st;
    const isHost = from === st.hostId;
    switch (a.type) {
      case 'play': {
        if (st.phase !== 'play') return;
        const seat = st.seats[st.turn];
        if (!seat || seat.id !== from || seat.cpu) return;
        const ci = st.hands[st.turn].findIndex((c) => c.id === a.cardId);
        if (ci < 0) return;
        this.push(playCard(st, st.turn, ci));
        return;
      }
      case 'start': {
        if (!isHost || st.phase !== 'waiting' || st.seats.length < 2) return;
        this.push(startGame(st));
        return;
      }
      case 'next': {
        if (!isHost || st.phase !== 'over') return;
        this.nextRound();
        return;
      }
      case 'newGame': {
        if (!isHost || st.phase === 'waiting') return;
        clearTimeout(this.timer);
        st.phase = 'waiting';
        st.pile = [];
        st.trick = [];
        st.req = null;
        st.win = null;
        st.hands = [];
        st.deck = [];
        st.scores = [];
        st.lastRound = null;
        // seats left by people become free again
        st.seats = st.seats.filter((s) => s.bot || this.present[s.id]);
        st.seats.forEach((s) => {
          if (!s.bot) s.cpu = false;
        });
        st.note = { t: 'Waiting for players…' };
        this.publish();
        this.checkSeats();
        return;
      }
      case 'addCpu': {
        if (!isHost || st.phase !== 'waiting' || st.seats.length >= 4) return;
        const used = new Set(st.seats.map((s) => s.name));
        const name = CPU_NAMES.find((nm) => !used.has(nm)) || 'Computer';
        st.seats.push({ id: 'cpu-' + Math.random().toString(36).slice(2, 8), name, cpu: true, bot: true });
        this.publish();
        return;
      }
      case 'removeCpu': {
        if (!isHost || st.phase !== 'waiting') return;
        const i = st.seats.findIndex((s) => s.id === a.seatId && s.bot);
        if (i < 0) return;
        st.seats.splice(i, 1);
        this.publish();
        return;
      }
      case 'settings': {
        if (!isHost || st.phase !== 'waiting') return;
        st.settings = cleanSettings(a.settings, Math.max(st.seats.length, 2));
        this.publish();
        return;
      }
      default:
    }
  }
}
