import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase.js';
import { useLobby } from './useLobby.js';
import { initAudio, setSound, soundOn } from './sound.js';
import Auth from './Auth.jsx';
import Lobby from './Lobby.jsx';
import Room from './Room.jsx';

function roomFromUrl() {
  const c = new URLSearchParams(window.location.search).get('room');
  return c ? c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : null;
}
function setUrlRoom(code) {
  const u = new URL(window.location.href);
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  window.history.replaceState(null, '', u.toString());
}

export default function App() {
  const [session, setSession] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [room, setRoom] = useState(() => {
    const c = roomFromUrl();
    return c ? { code: c, create: false } : null;
  });
  const [sound, setSnd] = useState(soundOn());

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // load (or create) the player's profile
  useEffect(() => {
    if (!session) {
      setProfile(null);
      return;
    }
    const uid = session.user.id;
    (async () => {
      let { data } = await supabase.from('profiles').select('id,nickname').eq('id', uid).maybeSingle();
      if (!data) {
        const nickname = (session.user.user_metadata?.nickname || session.user.email?.split('@')[0] || 'Player').slice(0, 20);
        await supabase.from('profiles').insert({ id: uid, nickname });
        data = { id: uid, nickname };
      }
      setProfile(data);
    })();
  }, [session?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const me = useMemo(() => (profile ? { id: profile.id, name: profile.nickname } : null), [profile]);
  const lobby = useLobby(me);

  useEffect(() => {
    setUrlRoom(room?.code || null);
    lobby.setStatus(room ? 'room' : 'lobby', room?.code || null);
  }, [room?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const enterRoom = useCallback((code, create) => {
    initAudio();
    setRoom({ code, create });
  }, []);

  const rename = async () => {
    const n = window.prompt('New nickname (2–20 characters):', profile.nickname);
    if (!n) return;
    const nickname = n.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (nickname.length < 2) return;
    const { error } = await supabase.from('profiles').update({ nickname }).eq('id', profile.id);
    if (error) window.alert(error.message);
    else setProfile({ ...profile, nickname });
  };

  const signOut = async () => {
    setRoom(null);
    await supabase.auth.signOut();
  };

  const toggleSound = () => {
    initAudio();
    setSound(!sound);
    setSnd(!sound);
  };

  return (
    <>
      <nav>
        <div className="brand" onClick={() => setRoom(null)} role="button" tabIndex={0}>
          <div className="logo">♠</div>
          <div>
            MachoCards<small>ONLINE • PLAY • REQUEST • AVOID THE GBA</small>
          </div>
        </div>
        <div className="navbtns">
          <button className={'nbtn' + (sound ? '' : ' off')} onClick={toggleSound}>
            {sound ? '🔊 Sound' : '🔇 Sound'}
          </button>
          {me && (
            <>
              <button className="nbtn" onClick={rename} title="Change nickname">
                🙂 {me.name}
              </button>
              <button className="nbtn primary" onClick={signOut}>
                Sign out
              </button>
            </>
          )}
        </div>
      </nav>

      {/* invites */}
      {me && lobby.invites.length > 0 && (
        <div className="toasts">
          {lobby.invites.map((inv) => (
            <div className="toast" key={inv.code}>
              <b>{inv.fromName}</b> invites you to play MachoCards!
              <div className="mrow">
                <button
                  className="sbtn"
                  onClick={() => {
                    lobby.dismiss(inv.code);
                    enterRoom(inv.code, false);
                  }}
                >
                  Join
                </button>
                <button className="sbtn alt" onClick={() => lobby.dismiss(inv.code)}>
                  No thanks
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {session === undefined || (session && !me) ? (
        <main>
          <div className="panel center">Loading…</div>
        </main>
      ) : !session ? (
        <Auth />
      ) : room ? (
        <Room key={room.code} code={room.code} create={room.create} me={me} lobby={lobby} onLeave={() => setRoom(null)} />
      ) : (
        <Lobby me={me} lobby={lobby} onCreate={(c) => enterRoom(c, true)} onJoin={(c) => enterRoom(c, false)} />
      )}

      <footer>
        MachoCards Online · <a href="/offline.html">offline version</a>
      </footer>
    </>
  );
}
