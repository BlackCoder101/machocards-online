import { useState } from 'react';
import Leaderboard from './Leaderboard.jsx';
import HowToPlay from './HowToPlay.jsx';

export function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

export default function Lobby({ me, lobby, onCreate, onJoin }) {
  const [code, setCode] = useState('');

  const join = (e) => {
    e.preventDefault();
    const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length >= 4) onJoin(c);
  };

  // invite someone straight from the lobby: make a room, then invite them to it
  const inviteNow = (id) => {
    const c = newCode();
    onCreate(c);
    setTimeout(() => lobby.invite(id, c), 1200);
  };

  return (
    <main>
      <section className="panel hero">
        <h1>Welcome, {me.name}!</h1>
        <p className="info">Play MachoCards online with up to 4 players. Empty seats can be filled by computers.</p>
        <div className="heroacts">
          <button className="sbtn big" onClick={() => onCreate(newCode())}>
            ＋ Create a room
          </button>
          <form className="joinform" onSubmit={join}>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Room code"
              maxLength={8}
              aria-label="Room code"
            />
            <button className="sbtn alt" type="submit">
              Join
            </button>
          </form>
          <a className="sbtn alt" href="/offline.html">
            Play offline vs computer
          </a>
        </div>
      </section>

      <section className="panel">
        <h2>Online now ({lobby.online.length})</h2>
        {lobby.online.length === 0 && (
          <div className="info">No one else is online right now. Create a room and share the link with friends.</div>
        )}
        <ul className="plist">
          {lobby.online.map((u) => (
            <li key={u.id}>
              <span className="dot" /> {u.name}
              {u.status === 'room' && <small> · in room {u.code}</small>}
              <button className="pbtn sm" onClick={() => inviteNow(u.id)}>
                Invite to play
              </button>
              {u.status === 'room' && u.code && (
                <button className="pbtn sm" onClick={() => onJoin(u.code)}>
                  Join them
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <Leaderboard meId={me.id} />
      <HowToPlay />
    </main>
  );
}
