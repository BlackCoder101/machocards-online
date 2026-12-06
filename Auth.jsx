import { useState } from 'react';
import { supabase } from './supabase.js';

const cleanName = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 20);

export default function Auth() {
  const [tab, setTab] = useState('quick');
  const [mode, setMode] = useState('signin');
  const [nick, setNick] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const quick = async (e) => {
    e.preventDefault();
    const name = cleanName(nick);
    if (name.length < 2) return setErr('Please enter a nickname (at least 2 letters).');
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.signInAnonymously({ options: { data: { nickname: name } } });
    setBusy(false);
    if (error) {
      setErr(
        error.message.toLowerCase().includes('anonymous')
          ? 'Nickname sign-in is switched off. In Supabase go to Authentication → Sign In / Providers and turn on "Allow anonymous sign-ins".'
          : error.message
      );
    }
  };

  const withEmail = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (mode === 'signup') {
      const name = cleanName(nick);
      if (name.length < 2) return setErr('Please choose a nickname (at least 2 letters).');
      if (pass.length < 6) return setErr('Password must be at least 6 characters.');
      setBusy(true);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: pass,
        options: { data: { nickname: name }, emailRedirectTo: window.location.origin },
      });
      setBusy(false);
      if (error) return setErr(error.message);
      if (!data.session) setMsg('Account created! Check your email and click the link to confirm, then sign in here.');
    } else {
      setBusy(true);
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
      setBusy(false);
      if (error) setErr(error.message);
    }
  };

  return (
    <main>
      <section className="panel auth">
        <h1>Play MachoCards online</h1>
        <p className="info">Sign in to see who is online, invite players and save your scores to the leaderboard.</p>
        <div className="seg wide">
          <button className={tab === 'quick' ? 'on' : ''} onClick={() => setTab('quick')}>
            Quick play (nickname)
          </button>
          <button className={tab === 'email' ? 'on' : ''} onClick={() => setTab('email')}>
            Email account
          </button>
        </div>

        {tab === 'quick' ? (
          <form onSubmit={quick} className="form">
            <label className="t" htmlFor="nick">
              Your nickname
            </label>
            <input id="nick" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={20} placeholder="e.g. Eric" autoFocus />
            <button className="sbtn big" disabled={busy}>
              {busy ? 'Starting…' : 'Start playing ▶'}
            </button>
            <div className="info">No email needed. Your scores stay on this device and browser.</div>
          </form>
        ) : (
          <form onSubmit={withEmail} className="form">
            {mode === 'signup' && (
              <>
                <label className="t" htmlFor="nick2">
                  Nickname
                </label>
                <input id="nick2" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={20} />
              </>
            )}
            <label className="t" htmlFor="email">
              Email
            </label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <label className="t" htmlFor="pass">
              Password
            </label>
            <input id="pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} required />
            <button className="sbtn big" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
            </button>
            <button type="button" className="linkbtn" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}>
              {mode === 'signup' ? 'I already have an account' : 'New here? Create an account'}
            </button>
            <div className="info">With an account, your scores follow you on any device.</div>
          </form>
        )}
        {err && <div className="error">{err}</div>}
        {msg && <div className="okmsg">{msg}</div>}
        <hr />
        <a className="sbtn alt" href="/offline.html">
          Play offline vs computer (no sign-in)
        </a>
      </section>
    </main>
  );
}
