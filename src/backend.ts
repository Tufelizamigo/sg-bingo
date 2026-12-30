import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Room, Player, Evt, Snap } from './game';

export interface Backend {
  kind: 'local' | 'cloud'; maxPhoto: number;
  snapshot(code: string): Promise<Snap | null>;
  putRoom(r: Room): Promise<void>;
  putPlayer(code: string, p: Player): Promise<void>;
  removePlayer(code: string, id: string): Promise<void>;
  addEvent(code: string, e: Evt): Promise<void>;
  subscribe(code: string, cb: () => void): () => void;
  upload(path: string, blob: Blob): Promise<string>;
}

// Supabase: rooms / players / events tables + "photos" storage bucket (see supabase/schema.sql).
function cloud(sb: SupabaseClient): Backend {
  const ok = (r: { data: any; error: any }) => { if (r.error) throw new Error(r.error.message); return r.data; };
  return {
    kind: 'cloud', maxPhoto: 1280,
    async snapshot(code) {
      const [r, p, e] = await Promise.all([
        sb.from('rooms').select('state').eq('code', code).maybeSingle(),
        sb.from('players').select('data').eq('room', code),
        sb.from('events').select('data').eq('room', code).order('id', { ascending: false }).limit(40),
      ]);
      const room = ok(r)?.state;
      return room ? { room, players: ok(p).map((x: any) => x.data), events: ok(e).map((x: any) => x.data) } : null;
    },
    async putRoom(room) { ok(await sb.from('rooms').upsert({ code: room.code, state: room })); },
    async putPlayer(code, p) { ok(await sb.from('players').upsert({ room: code, id: p.id, data: p })); },
    async removePlayer(code, id) { ok(await sb.from('players').delete().eq('room', code).eq('id', id)); },
    async addEvent(code, e) { ok(await sb.from('events').insert({ room: code, data: e })); },
    subscribe(code, cb) {
      const ch = sb.channel('room:' + code);
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${code}` }, cb);
      for (const t of ['players', 'events']) ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `room=eq.${code}` }, cb);
      ch.subscribe();
      return () => { sb.removeChannel(ch); };
    },
    async upload(path, blob) {
      ok(await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: true }));
      return sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
    },
  };
}

// Demo mode: localStorage, syncs between tabs on ONE device. For testing without Supabase.
function local(): Backend {
  type D = { room: Room; players: Record<string, Player>; events: Evt[] };
  const K = (c: string) => 'sgb:room:' + c;
  const read = (c: string): D | null => JSON.parse(localStorage.getItem(K(c)) || 'null');
  const write = (c: string, f: (d: D) => void) => { const d = read(c); if (!d) return; f(d); localStorage.setItem(K(c), JSON.stringify(d)); };
  return {
    kind: 'local', maxPhoto: 480,
    async snapshot(c) { const d = read(c); return d && { room: d.room, players: Object.values(d.players), events: d.events.slice(-40).reverse() }; },
    async putRoom(r) { const d = read(r.code) || { room: r, players: {}, events: [] }; d.room = r; localStorage.setItem(K(r.code), JSON.stringify(d)); },
    async putPlayer(c, p) { write(c, d => { d.players[p.id] = p; }); },
    async removePlayer(c, id) { write(c, d => { delete d.players[id]; }); },
    async addEvent(c, e) { write(c, d => { d.events = [...d.events, e].slice(-60); }); },
    subscribe(c, cb) { const h = (e: StorageEvent) => e.key === K(c) && cb(); addEventListener('storage', h); return () => removeEventListener('storage', h); },
    upload: (_path, blob) => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result as string); f.onerror = rej; f.readAsDataURL(blob); }),
  };
}

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const backend: Backend = URL_ && KEY ? cloud(createClient(URL_, KEY)) : local();
