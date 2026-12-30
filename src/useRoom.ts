import { useCallback, useEffect, useRef, useState } from 'react';
import { backend } from './backend';
import type { Player, Room, Snap } from './game';

// Live room state. Each player writes ONLY their own row; only the host writes the room.
// Writes are optimistic, versioned (v) and retried, so a dropped connection catches up on reconnect.
export function useRoom(code: string, pid: string) {
  const [snap, setSnap] = useState<Snap | null>(null);
  const [missing, setMissing] = useState(false);
  const [offline, setOffline] = useState(false);
  const me = useRef<Player | null>(null), room = useRef<Room | null>(null);
  const dirty = useRef({ p: false, r: false });

  const apply = useCallback((s: Snap) => {
    const srv = s.players.find(p => p.id === pid);
    if (me.current && (!srv || srv.v < me.current.v)) { s.players = [...s.players.filter(p => p.id !== pid), me.current]; dirty.current.p = true; }
    else if (srv) me.current = srv;
    if (room.current && s.room.v < room.current.v) { s.room = room.current; dirty.current.r = true; }
    else room.current = s.room;
    setSnap({ ...s });
  }, [pid]);

  const refresh = useCallback(async () => {
    try {
      if (dirty.current.p && me.current) { await backend.putPlayer(code, me.current); dirty.current.p = false; }
      if (dirty.current.r && room.current) { await backend.putRoom(room.current); dirty.current.r = false; }
      const s = await backend.snapshot(code);
      setOffline(false);
      if (!s) { setMissing(true); return; }
      apply(s);
    } catch { setOffline(true); }
  }, [code, apply]);

  useEffect(() => {
    refresh();
    let t: ReturnType<typeof setTimeout>;
    const soon = () => { clearTimeout(t); t = setTimeout(refresh, 120); };
    const un = backend.subscribe(code, soon);
    const iv = setInterval(refresh, 8000);
    const vis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', vis); addEventListener('online', vis);
    return () => { un(); clearInterval(iv); clearTimeout(t); document.removeEventListener('visibilitychange', vis); removeEventListener('online', vis); };
  }, [code, refresh]);

  const savePlayer = useCallback((patch: Partial<Player> | ((p: Player) => Partial<Player>)) => {
    const cur = me.current; if (!cur) return;
    const next: Player = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch), v: cur.v + 1, seen: Date.now() };
    me.current = next;
    setSnap(s => s && { ...s, players: [...s.players.filter(p => p.id !== pid), next] });
    backend.putPlayer(code, next).catch(() => { dirty.current.p = true; setOffline(true); });
  }, [code, pid]);

  const saveRoom = useCallback((patch: Partial<Room>) => {
    const cur = room.current; if (!cur) return;
    const next: Room = { ...cur, ...patch, v: cur.v + 1 };
    room.current = next;
    setSnap(s => s && { ...s, room: next });
    backend.putRoom(next).catch(() => { dirty.current.r = true; setOffline(true); });
  }, []);

  const addEvent = useCallback((text: string) => {
    const e = { at: Date.now(), by: pid, text };
    setSnap(s => s && { ...s, events: [e, ...s.events] });
    backend.addEvent(code, e).catch(() => {});
  }, [code, pid]);

  const join = useCallback((p: Player) => { me.current = { ...p, v: 0 }; savePlayer({}); }, [savePlayer]);
  const leave = useCallback(async () => { me.current = null; await backend.removePlayer(code, pid).catch(() => {}); }, [code, pid]);

  return { snap, missing, offline, savePlayer, saveRoom, addEvent, join, leave };
}
export type RoomApi = ReturnType<typeof useRoom>;
