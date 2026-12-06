import { useEffect, useRef, useState } from 'react';
import { useRoom } from './useRoom.js';
import { supabase } from './supabase.js';
import { sfx } from './sound.js';
import { fmtMsg, SL, HUMAN_TURN_MS, rangeCount } from './engine.js';
import Table from './Table.jsx';

const LEVEL_INFO = {
  easy: 'Easy: computers play randomly and often forget to follow suit (they will Gba!). Legal cards are highlighted in gold.',
  medium: 'Medium: computers usually follow suit and try to win tricks, but slip now and then.',
  hard: 'Hard: computers never slip, count the cards already played and play to win.',
};
const rankName = (i) => (SL[i] === 'A' ? 'Ace' : SL[i]);

export default function Room({ code, create, me, lobby, onLeave }) {
  const { state: st, present, isHost, connected, act } = useRoom(code, me, create);
  const [banner, setBanner] = useState(null);
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState({});
  const lastEv = useRef(0);
  const recorded = useRef('');
  const turnKey = useRef('');
  const turnStart = useRef(0);
  const [, tick] = useState(0);

  const mySeat = st ? st.seats.findIndex((s) => s.id === me.id) : -1;

  // banners + sounds for game events
  useEffect(() => {
    if (!st?.ev || st.ev.id === lastEv.current) return;
    const first = lastEv.current === 0;
    lastEv.current = st.ev.id;
    if (first) return;
    if (st.ev.sfx) sfx(st.ev.sfx);
    if (st.ev.kind && st.ev.kind !== 'none') {
      const text = fmtMsg(st.ev, mySeat, st.seats);
      if (text) setBanner({ id: st.ev.id, kind: st.ev.kind, text });
    }
  }, [st?.ev?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), banner.kind === 'bad' ? 2300 : 1600);
    return () => clearTimeout(t);
  }, [banner]);

  // your turn: ping + countdown
  const myTurn = st && st.phase === 'play' && st.turn === mySeat && mySeat >= 0;
  useEffect(() => {
    if (!st) return;
    const k = `${st.gameId}-${st.round}-${st.pile.length}-${st.turn}`;
    if (myTurn && turnKey.current !== k) {
      turnKey.current = k;
      turnStart.current = Date.now();
      sfx('ping');
    }
  }, [myTurn, st]);
  useEffect(() => {
    if (!myTurn) return undefined;
    const iv = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(iv);
  }, [myTurn]);
  const secsLeft = myTurn ? Math.max(0, Math.ceil((HUMAN_TURN_MS - (Date.now() - turnStart.current)) / 1000)) : 0;

  // save my result to the leaderboard at the end of each round
  useEffect(() => {
    if (!st || st.phase !== 'over' || mySeat < 0 || !st.lastRound) return;
    const key = `${code}-${st.gameId}-${st.round}`;
    if (recorded.current === key) return;
    recorded.current = key;
    supabase
      .rpc('record_round', {
        p_points: st.roundDelta?.[mySeat] ?? 0,
        p_won: st.lastRound.p === mySeat,
        p_gba: st.roundGba?.[mySeat] ?? 0,
      })
      .then(({ error }) => {
        if (error) console.warn('Could not save stats:', error.message);
      });
  }, [st?.phase, st?.round]); // eslint-disable-line react-hooks/exhaustive-deps

  const link = `${window.location.origin}${window.location.pathname}?room=${code}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      window.prompt('Copy this invite link:', link);
    }
  };
  const sendInvite = (id) => {
    lobby.invite(id, code);
    setSent((v) => ({ ...v, [id]: true }));
  };

  if (!st) {
    return (
      <main>
        <div className="panel center">
          <h2>Room {code}</h2>
          <p className="info">{connected ? 'Joining the room…' : 'Connecting…'}</p>
          <button className="sbtn alt" onClick={onLeave}>
            Back to lobby
          </button>
        </div>
      </main>
    );
  }

  const seatedIds = new Set(st.seats.map((s) => s.id));
  const watchers = Object.entries(present).filter(([id]) => !seatedIds.has(id));
  const invitable = lobby.online.filter((u) => !present[u.id]);
  const hostName = st.seats.find((s) => s.id === st.hostId)?.name || present[st.hostId]?.name || 'the host';

  const invitePanel = (
    <section className="panel">
      <h2>Invite players</h2>
      <div className="mrow">
        <code className="roomcode">{code}</code>
        <button className="pbtn" onClick={copyLink}>
          {copied ? '✓ Link copied' : '🔗 Copy invite link'}
        </button>
      </div>
      <div className="info">Players online right now:</div>
      {invitable.length === 0 && <div className="info">No one else is online at the moment. Share the link instead.</div>}
      <ul className="plist">
        {invitable.map((u) => (
          <li key={u.id}>
            <span className="dot" /> {u.name}
            {u.status === 'room' && <small> · in a room</small>}
            <button className="pbtn sm" disabled={sent[u.id]} onClick={() => sendInvite(u.id)}>
              {sent[u.id] ? 'Invited ✓' : 'Invite'}
            </button>
          </li>
        ))}
      </ul>
      {watchers.length > 0 && (
        <div className="info">
          Watching: {watchers.map(([, p]) => p.name).join(', ')}
          {st.phase !== 'waiting' && ' (they take a computer’s seat at the next round)'}
        </div>
      )}
    </section>
  );

  // ---------------- waiting room ----------------
  if (st.phase === 'waiting') {
    const set = st.settings;
    const upd = (patch) => act('settings', { settings: { ...set, ...patch } });
    const slots = [0, 1, 2, 3];
    return (
      <main>
        <section className="panel">
          <div className="roomhead">
            <div>
              <h2>Room {code}</h2>
              <div className="info">
                {isHost ? 'You are the host. Add computers or invite people, then start.' : `Waiting for ${hostName} to start the game…`}
              </div>
            </div>
            <button className="sbtn alt" onClick={onLeave}>
              Leave room
            </button>
          </div>
          <div className="seats">
            {slots.map((i) => {
              const s = st.seats[i];
              if (!s) {
                return (
                  <div key={i} className="slot empty">
                    <span>Empty seat</span>
                    {isHost && i === st.seats.length && (
                      <button className="pbtn sm" onClick={() => act('addCpu')}>
                        + Add computer
                      </button>
                    )}
                  </div>
                );
              }
              return (
                <div key={s.id} className={'slot' + (s.id === me.id ? ' me' : '')}>
                  <span className="sname">
                    {s.bot ? '🤖 ' : '🙂 '}
                    {s.name}
                  </span>
                  <span className="tags">
                    {s.id === st.hostId && <em>Host</em>}
                    {s.id === me.id && <em>You</em>}
                    {s.bot && <em>Computer</em>}
                  </span>
                  {isHost && s.bot && (
                    <button className="pbtn sm" onClick={() => act('removeCpu', { seatId: s.id })}>
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {isHost ? (
            <button className="sbtn big pulse" disabled={st.seats.length < 2} onClick={() => act('start')}>
              {st.seats.length < 2 ? 'Need at least 2 players' : `▶ Start game (${st.seats.length} players)`}
            </button>
          ) : (
            <div className="info">You are seated. The game starts when the host is ready.</div>
          )}
        </section>

        <section className="panel">
          <h2>Game settings {isHost ? '' : '(set by the host)'}</h2>
          <fieldset disabled={!isHost} className="bare">
            <div className="row">
              <div className="field">
                <label className="t">Aces</label>
                <label className="switch">
                  <input type="checkbox" checked={set.aces} onChange={(e) => upd({ aces: e.target.checked })} />
                  <span className="track" />
                  <span className="lab">{set.aces ? 'Play with Aces' : 'Play without Aces'}</span>
                </label>
              </div>
              <div className="field">
                <label className="t">Computer level</label>
                <div className="seg">
                  {['easy', 'medium', 'hard'].map((l) => (
                    <button key={l} className={set.level === l ? 'on' : ''} onClick={() => upd({ level: l })}>
                      {l[0].toUpperCase() + l.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label className="t">Dealing</label>
                <label className="switch">
                  <input type="checkbox" checked={set.peek} onChange={(e) => upd({ peek: e.target.checked })} />
                  <span className="track" />
                  <span className="lab">Show one card of the last two</span>
                </label>
              </div>
            </div>
            <div className="info">{LEVEL_INFO[set.level]}</div>
            <div className="row">
              <div className="field">
                <label className="t">Highest card</label>
                <select value={set.lo} onChange={(e) => upd({ lo: +e.target.value })}>
                  {SL.map((r, i) => (
                    <option key={r} value={i} disabled={i > set.hi}>
                      {rankName(i)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="t">Lowest card</label>
                <select value={set.hi} onChange={(e) => upd({ hi: +e.target.value })}>
                  {SL.map((r, i) => (
                    <option key={r} value={i} disabled={i < set.lo}>
                      {rankName(i)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="info">
              Cards in play: {rankName(set.lo)} down to {rankName(set.hi)}
              {set.aces ? '' : ' (no Aces)'} · {rangeCount(set.lo, set.hi, set.aces) * 4} cards. Everyone gets 5 cards.
            </div>
          </fieldset>
        </section>

        {invitePanel}
      </main>
    );
  }

  // ---------------- game ----------------
  const msg =
    st.phase === 'play' && !fmtMsg(st.note, mySeat, st.seats)
      ? st.seats[st.turn]?.cpu
        ? `${st.seats[st.turn].name} is thinking…`
        : myTurn
          ? st.trick.length === 0
            ? 'Your lead. Play any card: its suit becomes the request.'
            : `Your turn. ${['♠', '♥', '♦', '♣'][st.req]} was requested. Play one if you have it, or it is a Gba (−3).`
          : `Waiting for ${st.seats[st.turn]?.name}…`
      : fmtMsg(st.note, mySeat, st.seats) || (st.phase === 'trick' ? 'Everyone has played. Who wins this trick?' : '');

  const top = Math.max(...st.seats.map((_, i) => st.scores[i] ?? 0));

  return (
    <main>
      <section className="status">
        <div className="msg">
          {msg}
          {myTurn && secsLeft <= 20 && <b className="timer"> · {secsLeft}s</b>}
        </div>
        <div className="acts">
          {isHost && st.phase === 'over' && (
            <button className="sbtn pulse" onClick={() => act('next')}>
              Next round ▶
            </button>
          )}
          {!isHost && st.phase === 'over' && <span className="small">Next round starts soon…</span>}
          {isHost && (
            <button
              className="sbtn alt"
              onClick={() => {
                if (window.confirm('End this game and go back to the waiting room? Scores will reset.')) act('newGame');
              }}
            >
              New game
            </button>
          )}
          <button className="sbtn alt" onClick={onLeave}>
            Leave
          </button>
        </div>
      </section>

      {mySeat < 0 && <div className="watchnote">You are watching. You will get a seat at the next round if a computer is playing.</div>}

      <Table st={st} mySeat={mySeat} onPlay={(cardId) => act('play', { cardId })} banner={banner} />

      <section className="panel">
        <h2>Scoreboard · Round {st.round}</h2>
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Score</th>
              <th>Tricks won</th>
              <th>Gba</th>
            </tr>
          </thead>
          <tbody>
            {st.seats.map((s, i) => {
              const sc = st.scores[i] ?? 0;
              const g = st.gba[i] ?? 0;
              return (
                <tr key={s.id} className={sc === top && st.round > 1 ? 'lead' : ''}>
                  <td>
                    {i === mySeat ? 'You' : s.name}
                    {s.cpu ? ' 🤖' : ''}
                    {i === st.dealer && <small> (dealer)</small>}
                    {s.id === st.hostId && <small> · host</small>}
                  </td>
                  <td className={sc < 0 ? 'neg' : ''}>{sc}</td>
                  <td>{st.tricks[i] ?? 0}</td>
                  <td>
                    {g}
                    {g ? ` (${-3 * g})` : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {invitePanel}
    </main>
  );
}
