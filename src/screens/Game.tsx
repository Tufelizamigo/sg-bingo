import { useEffect, useState } from 'react';
import { backend } from '../backend';
import { bonusState, stats, swapItem, type Player, type Power, type Snap } from '../game';
import type { RoomApi } from '../useRoom';
import { buzz, fmt } from '../util';
import { PhotoSheet } from './PhotoSheet';
import { Review, pendingCount } from './Review';

type P = { snap: Snap; me: Player; opp?: Player; now: number; endT: number; R: RoomApi };

export function Game({ snap, me, opp, now, endT, R }: P) {
  const r = snap.room, s = r.settings, isHost = r.host === me.id;
  const mine = stats(me, opp, s), theirs = opp && stats(opp, me, s);
  const [sheet, setSheet] = useState<number | 'bonus' | null>(null);
  const [review, setReview] = useState(false);
  const [peekUntil, setPeek] = useState(0);
  const [toast, setToast] = useState('');
  const counting = now < (r.startsAt ?? 0);
  const frozen = (opp?.freezeOpp ?? 0) > now;
  const winSet = new Set(mine.lines.flat());
  const pend = pendingCount(me, opp, s);
  const say = (t: string) => { setToast(t); setTimeout(() => setToast(''), 2200); };

  // Lines → power-ups, bonus unlock; full card ends the game.
  useEffect(() => {
    const L = mine.lines.length, patch: Partial<Player> = {};
    if (L > me.linesAwarded) {
      patch.linesAwarded = L;
      if (!me.firstLineAt) patch.firstLineAt = Date.now();
      if (s.powerups) {
        const pw = { ...me.power }, opts: (keyof Power)[] = s.showSquares ? ['freeze', 'swap'] : ['freeze', 'swap', 'peek'];
        for (let k = me.linesAwarded; k < L; k++) pw[opts[(Math.random() * opts.length) | 0]]++;
        patch.power = pw;
      }
      R.addEvent(`${me.avatar} ${me.name} completed line ${L}!`); buzz([80, 60, 80]);
    }
    if (mine.found === 24 && !me.fullAt) { patch.fullAt = Date.now(); R.addEvent(`🃏 ${me.name}: Full card. True local.`); }
    if (Object.keys(patch).length) R.savePlayer(patch);
  }, [mine.lines.length, mine.found]); // eslint-disable-line

  if (!me.board.length) return <main><h2>Shuffling your card…</h2></main>;

  function tap(i: number) {
    if (i === 12) return;
    if (counting) return say('Wait for the countdown!');
    if (frozen && !me.marks[i]) return say('❄️ You are frozen!');
    setSheet(i);
  }
  const up = (key: string, blob: Blob) => backend.upload(`${r.code}/${r.round}/${me.id}/${key}-${Date.now()}.jpg`, blob);
  async function saveSquare(i: number, blob: Blob) {
    const url = await up(String(i), blob), isNew = !me.marks[i];
    R.savePlayer(p => ({ marks: { ...p.marks, [i]: { url, at: Date.now() } } }));
    if (isNew) R.addEvent(s.showSquares ? `${me.avatar} ${me.name} found “${me.board[i]}”` : `${me.avatar} ${me.name} found something (${mine.found + 1})`);
    setSheet(null); buzz();
  }
  async function saveBonus(blob: Blob) {
    const url = await up('bonus', blob);
    R.savePlayer({ bonus: { url, at: Date.now() } });
    R.addEvent(`🤫 ${me.name} completed their secret bonus!`);
    setSheet(null); buzz();
  }
  const usePower = (k: keyof Power) => {
    if (k === 'freeze') { R.savePlayer(p => ({ power: { ...p.power, freeze: p.power.freeze - 1 }, freezeOpp: Date.now() + 60000 })); R.addEvent(`❄️ ${me.name} froze ${opp?.name} for 60 seconds!`); }
    if (k === 'swap') R.savePlayer(p => ({ power: { ...p.power, swap: p.power.swap - 1 }, swapsLeft: p.swapsLeft + 1 }));
    if (k === 'peek') { R.savePlayer(p => ({ power: { ...p.power, peek: p.power.peek - 1 } })); setPeek(Date.now() + 10000); }
  };
  const left = endT - now, showOpp = s.showSquares || peekUntil > now;

  return (
    <main>
      <div className="bar">
        <span className={'time' + (left < 5 * 60000 ? ' hotc' : '')}>{fmt(counting ? endT - (r.startsAt ?? now) : left)}</span>
        <span className="score"><b>{mine.total}</b> found</span>
        {isHost && <button className="pill sm" onClick={() => confirm('End the game now for both players?') && R.saveRoom({ endedAt: Date.now(), status: 'finished' })}>End</button>}
      </div>

      {opp && theirs && (
        <div className="opp">
          <div className="av sm">{opp.avatar}</div>
          <div className="grow"><b>{opp.name}</b> <span className={'dot' + (now - opp.seen < 45000 ? ' on' : '')} />
            <div className="muted">{theirs.total} found · {theirs.lines.length} lines{mine.total !== theirs.total && ` · you're ${mine.total > theirs.total ? 'ahead' : 'behind'} by ${Math.abs(mine.total - theirs.total)}`}</div></div>
          {showOpp && <div className="mini" aria-label="Opponent's card">{theirs.st.map((x, i) => <i key={i} className={i === 12 ? 'free' : x} />)}</div>}
        </div>
      )}
      {frozen && <div className="banner ice">❄️ Frozen by {opp?.name}! {fmt((opp?.freezeOpp ?? 0) - now)}</div>}
      {pend > 0 && <button className="banner btn" onClick={() => setReview(true)}>📸 {pend} new photo{pend > 1 ? 's' : ''} from {opp?.name} to check</button>}

      <div id="grid">
        {me.board.map((t, i) => {
          const st = mine.st[i];
          const cls = i === 12 ? 'free' : winSet.has(i) ? 'win' : st === 'pending' ? 'pending' : st === 'no' ? 'no' : '';
          return <button key={i} className={cls} aria-pressed={i === 12 || st !== 'none'} onClick={() => tap(i)}>
            {t}{st === 'pending' && <i className="tag">⏳</i>}{st === 'no' && <i className="tag">✗</i>}{i !== 12 && me.marks[i] && st === 'ok' && <i className="tag">📷</i>}
          </button>;
        })}
      </div>

      {s.bonus && me.bonusItem && (me.firstLineAt
        ? <button className="banner btn gold" onClick={() => !counting && setSheet('bonus')}>🤫 Secret bonus: {me.bonusItem} {me.bonus ? ({ ok: '✓', pending: '⏳', no: '✗', none: '' })[bonusState(me, opp, s)] : '(+1 find)'}</button>
        : <div className="banner gold dim">🤫 Secret bonus unlocks after your first line</div>)}

      {s.powerups && (
        <div className="power">
          <button className="pill sm" disabled={!me.power.freeze || !opp || (me.freezeOpp ?? 0) > now} onClick={() => usePower('freeze')}>❄️ Freeze ×{me.power.freeze}</button>
          <button className="pill sm" disabled={!me.power.swap} onClick={() => usePower('swap')}>🔄 Swap ×{me.power.swap}</button>
          {!s.showSquares && <button className="pill sm" disabled={!me.power.peek || !opp} onClick={() => usePower('peek')}>👀 Peek ×{me.power.peek}</button>}
          <span className="muted">Swaps left: {me.swapsLeft}</span>
        </div>
      )}

      <ul className="feed">{snap.events.slice(0, 6).map(e => <li key={e.at + e.by + e.text}>{e.text} <span className="muted">· {fmt(now - e.at)} ago</span></li>)}</ul>

      {typeof sheet === 'number' && <PhotoSheet key={sheet} title={me.board[sheet]} mark={me.marks[sheet]} uploads={s.uploads} maxPx={backend.maxPhoto}
        note={mine.st[sheet] === 'no' ? `${opp?.name} rejected this photo. Take a better one.` : undefined}
        onSave={b => saveSquare(sheet, b)} onClose={() => setSheet(null)} swapsLeft={me.swapsLeft}
        onRemove={() => { R.savePlayer(p => { const m = { ...p.marks }; delete m[sheet]; return { marks: m }; }); setSheet(null); }}
        onSwap={() => { R.savePlayer(p => { const b = [...p.board]; b[sheet] = swapItem(b, sheet); return { board: b, swapsLeft: p.swapsLeft - 1 }; }); R.addEvent(`🔄 ${me.name} replaced a challenge`); setSheet(null); }} />}
      {sheet === 'bonus' && <PhotoSheet title={'🤫 ' + me.bonusItem} mark={me.bonus} uploads={s.uploads} maxPx={backend.maxPhoto} onSave={saveBonus} onClose={() => setSheet(null)} />}
      {review && opp && <Review me={me} opp={opp} s={s} R={R} onClose={() => setReview(false)} />}
      {counting && <div className="overlay">{Math.ceil(((r.startsAt ?? 0) - now) / 1000)}</div>}
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
