import { useEffect, useState } from 'react';
import { badges, stats, verdict, type Mark, type Player, type Snap } from '../game';
import type { RoomApi } from '../useRoom';
import { addHistory, shareText } from '../util';
import { Review, pendingCount } from './Review';
import { Watching } from './Card';

type P = { snap: Snap; me: Player; opp?: Player; endT: number; R: RoomApi; onLeave: () => void; watchers: Player[]; spectator?: boolean };

export function Results({ snap, me, opp, endT, R, onLeave, watchers, spectator }: P) {
  const r = snap.room, s = r.settings, isHost = r.host === me.id;
  const a = stats(me, opp, s, endT), b = opp && stats(opp, me, s, endT);
  const v = b ? verdict(a, b) : null;
  const [review, setReview] = useState(false);
  const [big, setBig] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const reason = r.endedAt === endT ? 'The host ended the game.' : snap.players.some(p => p.fullAt === endT) ? 'Full card! Game over.' : "Time's up!";
  const all = [me, opp].filter(Boolean) as Player[];
  const firstFinder = all.flatMap(p => Object.values(p.marks).filter(m => m.at <= endT).map(m => ({ id: p.id, at: m.at }))).sort((x, y) => x.at - y.at)[0]?.id;
  const result = !v ? 'solo' : v === 'draw' ? 'draw' : v === 'a' ? 'win' : 'loss';
  const winner = v === 'a' ? me : v === 'b' ? opp : null;

  useEffect(() => {
    if (!spectator) addHistory({ key: `${r.code}:${r.round}`, at: endT, opp: opp?.name ?? '', me: a.total, them: b?.total ?? null, result });
  }, []); // eslint-disable-line

  // Photo comparison by item (works for same or different layouts).
  const items = [...new Set([...me.board, ...(opp?.board ?? [])])].filter((t, i) => t && !t.startsWith('Free'));
  const markOf = (p: Player | undefined, t: string): Mark | undefined => { const i = p?.board.indexOf(t) ?? -1; const m = i >= 0 ? p!.marks[i] : undefined; return m && m.at <= endT ? m : undefined; };
  const rows = items.map(t => ({ t, mine: markOf(me, t), theirs: markOf(opp, t) })).filter(x => x.mine || x.theirs);

  const grid = [0, 1, 2, 3, 4].map(rw => a.st.slice(rw * 5, rw * 5 + 5).map((x, j) => (rw * 5 + j === 12 ? '🟨' : a.lines.flat().includes(rw * 5 + j) ? '🟩' : x === 'ok' ? '🟥' : '⬜')).join('')).join('\n');
  const share = async () => {
    const line = b ? `${a.total} vs ${b.total}, ${result === 'win' ? 'I won! 🏆' : result === 'draw' ? 'a draw 🤝' : `${opp!.name} won`}` : `${a.total} found solo`;
    setNote((await shareText(`Neighbourhood bingo 🇸🇬 ${line}\n${grid}`, location.origin + location.pathname)) === 'copied' ? 'Copied!' : '');
  };
  const rematch = () => {
    if (isHost) { R.saveRoom({ round: r.round + 1, status: 'lobby', seed: (Math.random() * 2 ** 31) | 0, startsAt: undefined, endsAt: undefined, endedAt: undefined }); R.addEvent('🔁 Rematch! Back to the lobby.'); }
    else { R.savePlayer({ rematch: r.round }); R.addEvent(`🔁 ${me.name} wants a rematch`); }
  };
  const Col = ({ p, st }: { p: Player; st: typeof a }) => (
    <div><div className="av">{p.avatar}</div><b>{st.total}</b><div className="muted">{p.name}</div>
      <div className="muted">{st.lines.length} lines{st.bonus ? ' · +1 bonus' : ''}</div>
      <div className="badges">{badges(p, st, r.startsAt ?? 0, firstFinder).map(([i, l]) => <span key={l} className="badge" title={l}>{i} {l}</span>)}</div></div>
  );

  return (
    <main>
      <p className="center muted">{reason}</p>
      <div className="big-win">{!v ? 'Nice walk!' : v === 'draw' ? "It's a draw!" : `${winner!.avatar} ${winner!.name} wins!`}</div>
      {b && v && v !== 'draw' && <p className="center">{a.total === b.total ? 'Same count, but they got there first.' : 'Most things found.'}</p>}

      <section className="panel vs">
        <Col p={me} st={a} />
        {opp && b && <><span className="muted">vs</span><Col p={opp} st={b} /></>}
      </section>

      {!spectator && opp && s.verify !== 'off' && <button className="banner btn" onClick={() => setReview(true)}>🔍 Check {opp.name}'s photos{pendingCount(me, opp, s) ? ` (${pendingCount(me, opp, s)} unchecked)` : ''}</button>}

      {spectator ? <div className="row wrap" style={{ marginBottom: 12 }}><span className="badge">👀 Spectating</span><span className="grow muted">A rematch brings you back to the lobby.</span><button className="pill" onClick={onLeave}>Home</button></div> :
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <button className="pill solid grow" onClick={rematch}>{isHost ? (opp?.rematch === r.round ? `🔁 Rematch (${opp.name} wants one!)` : '🔁 Rematch') : me.rematch === r.round ? 'Asked for rematch…' : '🔁 Ask for rematch'}</button>
        <button className="pill grow" onClick={share}>Share result</button>
        <button className="pill grow" onClick={onLeave}>Home</button>
      </div>}
      <Watching w={watchers} />
      {note && <p className="center muted">{note}</p>}

      <section className="panel">
        <h3>Photo comparison</h3>
        {!rows.length && <p className="muted">No photos this round.</p>}
        <div className="cmp head"><span /><span>{me.avatar} {spectator ? me.name : 'You'}</span>{opp && <span>{opp.avatar}</span>}</div>
        {rows.map(x => (
          <div className="cmp" key={x.t}><span>{x.t}</span>
            {x.mine ? <img src={x.mine.url} alt={me.name + ': ' + x.t} onClick={() => setBig(x.mine!.url)} /> : <i className="none">—</i>}
            {opp && (x.theirs ? <img src={x.theirs.url} alt={opp.name + ': ' + x.t} onClick={() => setBig(x.theirs!.url)} /> : <i className="none">—</i>)}
          </div>
        ))}
      </section>

      {big && <div className="sheetbg center" onClick={() => setBig(null)}><img className="bigimg" src={big} alt="Full size" /></div>}
      {review && opp && <Review me={me} opp={opp} s={s} R={R} onClose={() => setReview(false)} />}
    </main>
  );
}
