import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

export default function Leaderboard({ meId }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  const load = async () => {
    setErr('');
    const { data, error } = await supabase
      .from('profiles')
      .select('id,nickname,points,rounds_won,rounds_played,gba_count')
      .gt('rounds_played', 0)
      .order('points', { ascending: false })
      .limit(15);
    if (error) setErr(error.message);
    else setRows(data);
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <section className="panel">
      <div className="roomhead">
        <h2>🏆 Leaderboard (online games)</h2>
        <button className="pbtn sm" onClick={load}>
          ⟳ Refresh
        </button>
      </div>
      {err && <div className="error">Could not load the leaderboard: {err}. Did you run supabase/schema.sql?</div>}
      {rows && rows.length === 0 && <div className="info">No online rounds played yet. Be the first!</div>}
      {rows && rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th>Points</th>
              <th>Rounds won</th>
              <th>Rounds played</th>
              <th>Gba</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={r.id === meId ? 'lead' : ''}>
                <td>{i + 1}</td>
                <td>{r.nickname}</td>
                <td className={r.points < 0 ? 'neg' : ''}>{r.points}</td>
                <td>{r.rounds_won}</td>
                <td>{r.rounds_played}</td>
                <td>{r.gba_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
