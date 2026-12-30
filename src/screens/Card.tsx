import type { Player, Stats } from '../game';

// The original bingo card grid (same #grid styles), shared by players and spectators.
export function Card({ p, st, onTap }: { p: Player; st: Stats; onTap: (i: number) => void }) {
  const winSet = new Set(st.lines.flat());
  return (
    <div id="grid">
      {p.board.map((t, i) => {
        const x = st.st[i];
        const cls = i === 12 ? 'free' : winSet.has(i) ? 'win' : x === 'pending' ? 'pending' : x === 'no' ? 'no' : '';
        return <button key={i} className={cls} aria-pressed={i === 12 || x !== 'none'} onClick={() => onTap(i)}>
          {t}{x === 'pending' && <i className="tag">⏳</i>}{x === 'no' && <i className="tag">✗</i>}{i !== 12 && p.marks[i] && x === 'ok' && <i className="tag">📷</i>}
        </button>;
      })}
    </div>
  );
}

export const Watching = ({ w }: { w: Player[] }) =>
  w.length ? <p className="muted watching">👀 {w.length} watching: {w.map(x => x.avatar + ' ' + x.name).join(', ')}</p> : null;
