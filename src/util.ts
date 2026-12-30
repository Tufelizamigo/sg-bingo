import { useEffect, useState } from 'react';
import { backend } from './backend';

// Demo mode: identity per tab, so two tabs = two players. Cloud mode: per device.
const idStore = () => (backend.kind === 'local' ? sessionStorage : localStorage);

export const rand = (n: number, abc = 'abcdefghijkmnpqrstuvwxyz23456789') =>
  Array.from(crypto.getRandomValues(new Uint32Array(n)), x => abc[x % abc.length]).join('');
export const roomCode = () => rand(5, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');

export function getPid() {
  let id = idStore().getItem('sgb:pid');
  if (!id) { id = rand(12); idStore().setItem('sgb:pid', id); }
  return id;
}

export type Profile = { name: string; avatar: string };
export const AVATARS = ['🦁', '🦦', '🐱', '🐦', '🦋', '🐒', '🐢', '🦎', '🌺', '🍜', '🧋', '🥥'];
export const getProfile = (): Profile => JSON.parse(idStore().getItem('sgb:profile') || 'null') || { name: '', avatar: '🦁' };
export const setProfile = (p: Profile) => idStore().setItem('sgb:profile', JSON.stringify(p));

export type Match = { key: string; at: number; opp: string; me: number; them: number | null; result: 'win' | 'loss' | 'draw' | 'solo' };
export const getHistory = (): Match[] => JSON.parse(localStorage.getItem('sgb:history') || '[]');
export function addHistory(m: Match) {
  const h = getHistory();
  if (!h.some(x => x.key === m.key)) localStorage.setItem('sgb:history', JSON.stringify([m, ...h].slice(0, 50)));
}

export const fmt = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return ((s / 60) | 0) + ':' + String(s % 60).padStart(2, '0'); };
export const buzz = (ms: number | number[] = 120) => { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };

export function useNow(ms = 500) {
  const [now, set] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not encode photo'))), 'image/jpeg', 0.75));
function draw(src: CanvasImageSource, w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return toJpeg(c);
}
export async function compress(file: Blob, max: number) {
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); return await draw(img, img.naturalWidth, img.naturalHeight, max); }
  finally { URL.revokeObjectURL(url); }
}
export const frame = (v: HTMLVideoElement, max: number) => draw(v, v.videoWidth, v.videoHeight, max);

export async function shareText(text: string, url?: string) {
  if (navigator.share) { try { await navigator.share({ text, url }); return 'shared'; } catch { /* cancelled */ } }
  await navigator.clipboard?.writeText(url ? `${text}\n${url}` : text);
  return 'copied';
}
