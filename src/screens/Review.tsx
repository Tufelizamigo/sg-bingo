import type { Player, Settings } from '../game';
import type { RoomApi } from '../useRoom';

// Photos the opponent submitted, with my verdict on each. Keys match game.ts sqState/bonusState.
export function oppPhotos(opp: Player) {
  const list = Object.entries(opp.marks).map(([i, m]) => ({ key: `${i}:${m.at}`, item: opp.board[+i], m }));
  if (opp.bonus && opp.bonusItem) list.push({ key: `b:${opp.bonus.at}`, item: '🤫 ' + opp.bonusItem, m: opp.bonus });
  return list.sort((a, b) => b.m.at - a.m.at);
}
export const pendingCount = (me: Player, opp: Player | undefined, s: Settings) =>
  !opp || s.verify === 'off' ? 0 : oppPhotos(opp).filter(x => !me.verdicts[x.key]).length;

export function Review({ me, opp, s, R, onClose }: { me: Player; opp: Player; s: Settings; R: RoomApi; onClose: () => void }) {
  const list = oppPhotos(opp);
  const set = (key: string, item: string, v: 'ok' | 'no') => {
    R.savePlayer(p => ({ verdicts: { ...p.verdicts, [key]: v } }));
    if (v === 'no') R.addEvent(`🚫 ${me.name} rejected ${opp.name}'s photo of “${item}”`);
  };
  return (
    <div className="sheetbg" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-label="Check photos">
        <div className="bar"><h2 className="grow" style={{ margin: 0 }}>Check {opp.name}'s photos</h2><button className="pill sm" onClick={onClose}>Close</button></div>
        <p className="muted">{s.verify === 'approve' ? 'A find only counts once you approve it.' : 'A find counts unless you reject it.'}</p>
        {!list.length && <p>No photos yet.</p>}
        {list.map(x => (
          <div className="rev" key={x.key}>
            <a href={x.m.url} target="_blank" rel="noreferrer"><img src={x.m.url} alt={x.item} /></a>
            <div className="grow"><b>{x.item}</b><div className="row" style={{ marginTop: 6 }}>
              <button className={'pill sm' + (me.verdicts[x.key] === 'ok' ? ' jade' : '')} onClick={() => set(x.key, x.item, 'ok')}>✓ Legit</button>
              <button className={'pill sm' + (me.verdicts[x.key] === 'no' ? ' hot' : '')} onClick={() => set(x.key, x.item, 'no')}>✗ Reject</button>
            </div></div>
          </div>
        ))}
      </div>
    </div>
  );
}
