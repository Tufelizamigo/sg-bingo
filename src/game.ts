import { NATURE, CITY, FREE } from './items';

export type Verify = 'off' | 'challenge' | 'approve';
export type Settings = {
  mode: string; minutes: number; diagonals: boolean; verify: Verify; showSquares: boolean;
  sameBoard: boolean; swaps: number; uploads: boolean; bonus: boolean; powerups: boolean;
};
export type Room = {
  code: string; host: string; round: number; status: 'lobby' | 'playing' | 'finished';
  settings: Settings; seed: number; startsAt?: number; endsAt?: number; endedAt?: number; v: number;
};
export type Mark = { url: string; at: number };
export type Power = { freeze: number; peek: number; swap: number };
export type Player = {
  id: string; name: string; avatar: string; ready: boolean; round: number;
  board: string[]; marks: Record<string, Mark>; swapsLeft: number;
  verdicts: Record<string, 'ok' | 'no'>; // my verdicts on the OPPONENT's photos
  bonusItem?: string; bonus?: Mark; power: Power; linesAwarded: number;
  firstLineAt?: number; fullAt?: number; freezeOpp?: number; rematch?: number; seen: number; v: number;
  spectator?: boolean; // watches only; never part of the 1v1 logic
};
export type Evt = { at: number; by: string; text: string };
export type Snap = { room: Room; players: Player[]; events: Evt[] };
export type SqState = 'none' | 'ok' | 'pending' | 'no';

export const MODES: Record<string, { label: string; minutes: number }> = {
  classic: { label: 'Classic · 50 min', minutes: 50 },
  sprint: { label: 'Sprint · 20 min', minutes: 20 },
  marathon: { label: 'Marathon · 90 min', minutes: 90 },
};
export const DEFAULTS: Settings = {
  mode: 'classic', minutes: 50, diagonals: true, verify: 'challenge', showSquares: true,
  sameBoard: false, swaps: 1, uploads: true, bonus: true, powerups: true,
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Same recipe as the original card: 4 nature + 20 city items, shuffled, free square in the middle.
export function makeCard(seed: number) {
  const r = rng(seed);
  const mix = <T,>(x: T[]) => { for (let i = x.length - 1; i; i--) { const j = (r() * (i + 1)) | 0; [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const a = mix([...mix([...NATURE]).slice(0, 4), ...mix([...CITY]).slice(0, 20)]);
  a.splice(12, 0, FREE);
  return a;
}

// Replace a challenge with an unused one from the same pool (keeps the 4/20 balance).
export function swapItem(board: string[], i: number) {
  const pool = (NATURE.includes(board[i]) ? NATURE : CITY).filter(x => !board.includes(x));
  return pool.length ? pool[(Math.random() * pool.length) | 0] : board[i];
}

export function LINES(diag: boolean) {
  const n = [0, 1, 2, 3, 4], l: number[][] = [];
  n.forEach(r => { l.push(n.map(i => r * 5 + i)); l.push(n.map(i => i * 5 + r)); });
  if (diag) l.push(n.map(i => i * 6), n.map(i => i * 4 + 4));
  return l;
}

const judge = (key: string, at: number, opp: Player | undefined, s: Settings, endT: number): SqState => {
  if (at > endT) return 'none';
  if (s.verify === 'off' || !opp) return 'ok';
  const v = opp.verdicts[key];
  return v === 'no' ? 'no' : v === 'ok' ? 'ok' : s.verify === 'approve' ? 'pending' : 'ok';
};

export function sqState(p: Player, opp: Player | undefined, s: Settings, i: number, endT = Infinity): SqState {
  if (i === 12) return 'ok';
  const m = p.marks[i];
  return m ? judge(`${i}:${m.at}`, m.at, opp, s, endT) : 'none';
}
export const bonusState = (p: Player, opp: Player | undefined, s: Settings, endT = Infinity): SqState =>
  p.bonus && s.bonus ? judge(`b:${p.bonus.at}`, p.bonus.at, opp, s, endT) : 'none';

export function stats(p: Player, opp: Player | undefined, s: Settings, endT = Infinity) {
  const st = Array.from({ length: 25 }, (_, i) => sqState(p, opp, s, i, endT));
  const on = st.map(x => x === 'ok');
  const lines = LINES(s.diagonals).filter(l => l.every(i => on[i]));
  const found = on.filter(Boolean).length - 1;
  const bonus = bonusState(p, opp, s, endT) === 'ok' ? 1 : 0;
  const times = Object.entries(p.marks).filter(([i]) => on[+i]).map(([, m]) => m.at);
  if (bonus && p.bonus) times.push(p.bonus.at);
  return { st, on, lines, found, bonus, total: found + bonus, lastAt: times.length ? Math.max(...times) : 0 };
}
export type Stats = ReturnType<typeof stats>;

// Most finds wins. Tie: whoever reached that score first.
export function verdict(a: Stats, b: Stats): 'a' | 'b' | 'draw' {
  if (a.total !== b.total) return a.total > b.total ? 'a' : 'b';
  if (a.lastAt && b.lastAt && a.lastAt !== b.lastAt) return a.lastAt < b.lastAt ? 'a' : 'b';
  return 'draw';
}

export function badges(p: Player, st: Stats, startsAt: number, firstFinder?: string) {
  const out: [string, string][] = [];
  const got = (pred: (t: string) => boolean) => p.board.filter((t, i) => pred(t) && st.on[i] && i !== 12).length;
  if (firstFinder === p.id) out.push(['🥇', 'First find']);
  if (got(t => NATURE.includes(t)) >= 4) out.push(['🌿', 'Nature lover']);
  if (got(t => t.startsWith('MRT:')) >= 6) out.push(['🚇', 'MRT nerd']);
  if (p.firstLineAt && p.firstLineAt - startsAt < 10 * 60000) out.push(['⚡', 'Line in 10 min']);
  if (st.lines.length >= 3) out.push(['🎯', 'Line master']);
  if (st.found === 24) out.push(['🃏', 'Full card. True local.']);
  if (st.bonus) out.push(['🕵️', 'Secret agent']);
  return out;
}

export function freshPlayer(id: string, name: string, avatar: string, round: number): Player {
  return { id, name, avatar, round, ready: false, board: [], marks: {}, swapsLeft: 0, verdicts: {}, power: { freeze: 0, peek: 0, swap: 0 }, linesAwarded: 0, seen: Date.now(), v: 1 };
}
export const resetFor = (round: number): Partial<Player> => ({
  round, ready: false, board: [], marks: {}, swapsLeft: 0, verdicts: {}, power: { freeze: 0, peek: 0, swap: 0 },
  linesAwarded: 0, bonusItem: undefined, bonus: undefined, firstLineAt: undefined, fullAt: undefined, freezeOpp: undefined, rematch: undefined,
});
