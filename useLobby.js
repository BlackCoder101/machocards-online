import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';

// Who is online, and invites between players.
export function useLobby(me) {
  const [online, setOnline] = useState([]);
  const [invites, setInvites] = useState([]);
  const chRef = useRef(null);
  const readyRef = useRef(false);
  const statusRef = useRef({ status: 'lobby', code: null });

  useEffect(() => {
    if (!me) return undefined;
    const ch = supabase.channel('mc-lobby', {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });
    ch.on('presence', { event: 'sync' }, () => {
      const s = ch.presenceState();
      const list = Object.entries(s)
        .filter(([id]) => id !== me.id)
        .map(([id, metas]) => ({ id, ...metas[metas.length - 1] }))
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setOnline(list);
    });
    ch.on('broadcast', { event: 'invite' }, ({ payload }) => {
      if (!payload || payload.to !== me.id) return;
      setInvites((v) => [...v.filter((i) => i.code !== payload.code), payload]);
    });
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        readyRef.current = true;
        ch.track({ name: me.name, ...statusRef.current, at: Date.now() });
      }
    });
    chRef.current = ch;
    return () => {
      readyRef.current = false;
      supabase.removeChannel(ch);
    };
  }, [me?.id, me?.name]);

  const setStatus = useCallback(
    (status, code = null) => {
      statusRef.current = { status, code };
      if (readyRef.current && me) chRef.current?.track({ name: me.name, status, code, at: Date.now() });
    },
    [me]
  );

  const invite = useCallback(
    (to, code) => {
      if (!me) return;
      chRef.current?.send({
        type: 'broadcast',
        event: 'invite',
        payload: { to, code, fromId: me.id, fromName: me.name, at: Date.now() },
      });
    },
    [me]
  );

  const dismiss = useCallback((code) => setInvites((v) => v.filter((i) => i.code !== code)), []);

  return { online, invites, invite, dismiss, setStatus };
}
