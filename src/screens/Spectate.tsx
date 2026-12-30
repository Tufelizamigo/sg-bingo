import { useState } from 'react';
import { stats, type Player, type Snap } from '../game';
import { fmt } from '../util';
import { Card, Watching } from './Card';

// Read-only live view for spectators: scoreboard, either player's card (tabs), photos, feed.
export function Spectate({ snap, watchers, now, endT, onLeave }: { snap: Snap; watchers: Player[]; now: number; endT: number; onLeave: () => void }) {
  const r = snap.room, s = r.settings;
  const ps = [...snap.players].sort(a => (a.id === r.host ? -1 : 1));
  const st = ps.map((p, i) => stats(p, ps[1 - i], s));
  const [tab, setTab] = useState(0);
  const [big, setBig] = useState<{ url: string; t: string } | null>(null);
  const counting = now < (r.startsAt ?? 0);
  const p = ps[tab] ?? ps[0], pst = st[tab] ?? st[0];
  const lead = st.length === 2 && st[0].total !== st[1].total ? (st[0].total > st[1].total ? 0 : 1) : -1;

  return (
    <main>
      <div className="bar">
        <span className={'time' + (endT - now < 5 * 60000 ? ' hotc' : '')}>{fmt(counting ? endT - (r.startsAt ?? now) : endT - now)}</span>
        <span className="badge">👀 Spectating</span>
        <button className="pill sm" onClick={onLeave}>Leave</button>
      </div>

      <div className="score2">
        {ps.map((x, i) => (
          <button key={x.id} className={'sc' + (tab === i ? ' on' : '')} onClick={() => setTab(i)} aria-pressed={tab === i}>
            <span className="av sm">{x.avatar}</span>
            <span className="grow"><b>{x.name}</b>{lead === i && ' 👑'}<br /><span className="muted">{st[i].lines.length} lines <span className={'dot' + (now - x.seen < 45000 ? ' on' : '')} /></span></span>
            <b className="big">{st[i].total}</b>
          </button>
        ))}
      </div>

      {!p ? <p>No players yet.</p> : !p.board.length ? <h3>Shuffling {p.name}'s card…</h3> :
        <Card p={p} st={pst} onTap={i => p.marks[i] && setBig({ url: p.marks[i].url, t: p.board[i] })} />}
      {p?.bonus && s.bonus && <button className="banner btn gold" onClick={() => setBig({ url: p.bonus!.url, t: '🤫 ' + p.bonusItem })}>🤫 {p.name} did their secret bonus: {p.bonusItem}</button>}
      <p className="muted center">Tap a marked square to see the photo.</p>

      <Watching w={watchers} />
      <ul className="feed">{snap.events.slice(0, 8).map(e => <li key={e.at + e.by + e.text}>{e.text} <span className="muted">· {fmt(now - e.at)} ago</span></li>)}</ul>

      {big && <div className="sheetbg center" onClick={() => setBig(null)}><figure className="fig"><img className="bigimg" src={big.url} alt={big.t} /><figcaption>{big.t}</figcaption></figure></div>}
      {counting && <div className="overlay">{Math.ceil(((r.startsAt ?? 0) - now) / 1000)}</div>}
    </main>
  );
}
