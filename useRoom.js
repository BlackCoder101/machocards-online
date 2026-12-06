import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';
import { HostGame } from './host.js';
import { newRoomState } from './engine.js';

const HOST_GONE_MS = 5000;

// Joins a room. If nobody is hosting it, this browser becomes the host.
export function useRoom(code, me, create) {
  const [state, setState] = useState(null);
  const [present, setPresent] = useState({});
  const [isHost, setIsHost] = useState(false);
  const [connected, setConnected] = useState(false);

  const chRef = useRef(null);
  const hostRef = useRef(null);
  const stateRef = useRef(null);
  const presentRef = useRef({});
  const hostMissingRef = useRef(0);

  useEffect(() => {
    if (!code || !me) return undefined;
    let closed = false;
    const ch = supabase.channel('mc-room-' + code, {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });
    chRef.current = ch;

    const emit = (st) => {
      const copy = JSON.parse(JSON.stringify(st));
      stateRef.current = copy;
      setState(copy);
      ch.send({ type: 'broadcast', event: 'state', payload: copy });
    };

    const becomeHost = (base) => {
      if (hostRef.current || closed) return;
      const st = base ? JSON.parse(JSON.stringify(base)) : newRoomState(code, me);
      st.hostId = me.id;
      const h = new HostGame(st, emit);
      hostRef.current = h;
      setIsHost(true);
      h.setPresence(presentRef.current);
      h.resume();
    };

    const stepDown = () => {
      hostRef.current?.destroy();
      hostRef.current = null;
      setIsHost(false);
    };

    // If the host has gone, the first seated player still here takes over.
    const checkHost = () => {
      if (closed || hostRef.current) return;
      const st = stateRef.current;
      if (!st) return;
      if (presentRef.current[st.hostId]) {
        hostMissingRef.current = 0;
        return;
      }
      if (!hostMissingRef.current) {
        hostMissingRef.current = Date.now();
        return;
      }
      if (Date.now() - hostMissingRef.current < HOST_GONE_MS) return;
      const here = presentRef.current;
      const seated = st.seats.filter((s) => !s.bot && here[s.id]).map((s) => s.id);
      const others = Object.keys(here)
        .filter((id) => !seated.includes(id))
        .sort();
      const next = [...seated, ...others][0];
      if (next === me.id) becomeHost(st);
    };

    ch.on('presence', { event: 'sync' }, () => {
      const s = ch.presenceState();
      const map = {};
      for (const [id, metas] of Object.entries(s)) map[id] = metas[metas.length - 1];
      presentRef.current = map;
      setPresent(map);
      hostRef.current?.setPresence(map);
      checkHost();
    });

    ch.on('broadcast', { event: 'state' }, ({ payload }) => {
      if (!payload) return;
      if (hostRef.current) {
        // two hosts at once (rare): the one with the smaller id keeps hosting
        if (payload.hostId === me.id || payload.hostId > me.id) return;
        stepDown();
      }
      const cur = stateRef.current;
      if (cur && cur.hostId === payload.hostId && payload.v < cur.v) return; // old message
      stateRef.current = payload;
      setState(payload);
    });

    ch.on('broadcast', { event: 'act' }, ({ payload }) => {
      if (payload) hostRef.current?.action(payload.from, payload);
    });

    ch.on('broadcast', { event: 'hello' }, () => {
      if (hostRef.current) hostRef.current.publish();
    });

    ch.subscribe(async (status) => {
      if (status !== 'SUBSCRIBED' || closed) return;
      setConnected(true);
      await ch.track({ name: me.name, at: Date.now() });
      if (create) {
        becomeHost(null);
      } else {
        ch.send({ type: 'broadcast', event: 'hello', payload: { from: me.id } });
        setTimeout(() => {
          // nobody answered: this is an empty room, so host it
          if (!closed && !stateRef.current && !hostRef.current) becomeHost(null);
        }, 3000);
      }
    });

    const iv = setInterval(checkHost, 1500);

    return () => {
      closed = true;
      clearInterval(iv);
      hostRef.current?.destroy();
      hostRef.current = null;
      stateRef.current = null;
      supabase.removeChannel(ch);
      setState(null);
      setIsHost(false);
      setConnected(false);
    };
  }, [code, me?.id, me?.name, create]);

  const act = useCallback(
    (type, data = {}) => {
      const a = { type, ...data, from: me.id };
      if (hostRef.current) hostRef.current.action(me.id, a);
      else chRef.current?.send({ type: 'broadcast', event: 'act', payload: a });
    },
    [me?.id]
  );

  return { state, present, isHost, connected, act };
}
