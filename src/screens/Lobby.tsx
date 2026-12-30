import { useState } from 'react';
import { MODES, type Settings, type Snap, type Player } from '../game';
import type { RoomApi } from '../useRoom';
import { shareText } from '../util';
import { Watching } from './Card';

function Seg<T extends string | number>({ value, opts, onChange }: { value: T; opts: [T, string][]; onChange: (v: T) => void }) {
  return <div className="seg">{opts.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
function Tog({ label, hint, on, set }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void }) {
  return <label className="tog"><span>{label}{hint && <small className="muted"><br />{hint}</small>}</span><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /></label>;
}

export function SettingsPanel({ s, edit, onChange }: { s: Settings; edit: boolean; onChange: (s: Settings) => void }) {
  const set = (p: Partial<Settings>) => onChange({ ...s, ...p });
  return (
    <fieldset className="panel" disabled={!edit}>
      <h3>Game settings {!edit && <span className="muted">(host picks)</span>}</h3>
      <div className="set"><div className="lbl">Mode</div>
        <Seg value={s.mode} opts={[...Object.entries(MODES).map(([k, m]) => [k, m.label] as [string, string]), ['custom', 'Custom']]} onChange={m => set({ mode: m, minutes: MODES[m]?.minutes ?? s.minutes })} /></div>
      <div className="set"><label className="lbl" htmlFor="dur">Game length: {s.minutes} min</label>
        <input id="dur" type="range" min={5} max={120} step={5} value={s.minutes} onChange={e => set({ minutes: +e.target.value, mode: 'custom' })} /></div>
      <div className="set"><div className="lbl">Photo checks by opponent</div>
        <Seg value={s.verify} opts={[['off', 'Off'], ['challenge', 'Can reject'], ['approve', 'Must approve']]} onChange={v => set({ verify: v })} /></div>
      <div className="set"><div className="lbl">Replace a challenge</div>
        <Seg value={s.swaps} opts={[[0, 'Never'], [1, '1×'], [2, '2×'], [3, '3×']]} onChange={v => set({ swaps: v })} /></div>
      <Tog label="Same card for both" hint="Off = same challenges, different layout" on={s.sameBoard} set={v => set({ sameBoard: v })} />
      <Tog label="See opponent's squares" hint="Off = you only see their count" on={s.showSquares} set={v => set({ showSquares: v })} />
      <Tog label="Allow gallery uploads" hint="Off = live camera only" on={s.uploads} set={v => set({ uploads: v })} />
      <Tog label="Diagonal lines count" hint="Lines earn power-ups and unlock the bonus" on={s.diagonals} set={v => set({ diagonals: v })} />
      <Tog label="Secret bonus challenge" hint="Unlocks after your first line, worth +1 find" on={s.bonus} set={v => set({ bonus: v })} />
      <Tog label="Power-ups" hint="Each line earns ❄️ freeze, 🔄 swap or 👀 peek" on={s.powerups} set={v => set({ powerups: v })} />
    </fieldset>
  );
}

export function Lobby({ snap, me, watchers, now, R, onLeave, onTakeSlot }: { snap: Snap; me: Player; watchers: Player[]; now: number; R: RoomApi; onLeave: () => void; onTakeSlot: () => void }) {
  const r = snap.room, watcher = !!me.spectator, isHost = !watcher && r.host === me.id;
  const players = [...snap.players].sort(a => (a.id === r.host ? -1 : 1));
  const host = players.find(p => p.id === r.host);
  const hostGone = !isHost && !watcher && (!host || now - host.seen > 60000);
  const link = location.origin + location.pathname + '?room=' + r.code;
  const allReady = players.every(p => p.ready);
  const [note, setNote] = useState('');

  const start = () => {
    const t = Date.now() + 5000;
    R.saveRoom({ status: 'playing', startsAt: t, endsAt: t + r.settings.minutes * 60000, endedAt: undefined });
    R.addEvent('🚦 Game on! ' + r.settings.minutes + ' minutes on the clock.');
  };
  const invite = async () => setNote((await shareText(`Play Neighbourhood bingo with me! Room ${r.code}`, link)) === 'copied' ? 'Link copied' : '');

  return (
    <main>
      <div className="bar"><h2 style={{ margin: 0, marginRight: 'auto' }}>Lobby</h2><button className="pill sm" onClick={onLeave}>Leave</button></div>
      <section className="panel center">
        <div className="muted">Room code</div>
        <div className="code">{r.code}</div>
        <button className="pill" onClick={invite}>Invite opponent</button> {note && <span className="muted">{note}</span>}
      </section>

      <section className="panel">
        <h3>Players {players.length}/2</h3>
        {players.map(p => (
          <div className="player" key={p.id}>
            <div className="av">{p.avatar}</div>
            <div className="grow"><b>{p.name}</b>{p.id === me.id && ' (you)'}{p.id === r.host && <span className="badge">host</span>}
              <div className="muted"><span className={'dot' + (now - p.seen < 45000 ? ' on' : '')} /> {now - p.seen < 45000 ? 'online' : 'offline'}</div></div>
            <b className={p.ready ? 'ok' : 'muted'}>{p.ready ? '✓ Ready' : 'Not ready'}</b>
          </div>
        ))}
        {players.length < 2 && <p className="muted">Waiting for an opponent…{!watcher && ' You can also start solo.'}</p>}
        <Watching w={watchers} />
        {watcher ? <>
          <p className="banner">👀 You're spectating. You'll see both cards live once the game starts.</p>
          {players.length < 2 && <button className="pill hot big" onClick={onTakeSlot}>Join as a player instead</button>}
        </> : <button className={'pill big ' + (me.ready ? '' : 'hot')} onClick={() => { R.savePlayer({ ready: !me.ready }); if (!me.ready) R.addEvent(`${me.avatar} ${me.name} is ready`); }}>{me.ready ? 'Not ready yet' : "I'm ready"}</button>}
      </section>

      <SettingsPanel s={r.settings} edit={isHost} onChange={settings => R.saveRoom({ settings })} />

      {isHost
        ? <button className="pill solid big" disabled={!allReady} onClick={start}>{!allReady ? 'Waiting for everyone to be ready' : players.length < 2 ? 'Start solo' : 'Start game'}</button>
        : hostGone
          ? <button className="pill solid big" onClick={() => R.saveRoom({ host: me.id })}>Host left. Take over as host.</button>
          : <p className="center muted">Waiting for the host to start…</p>}
      <p className="center muted">Friends can watch live: share the same invite link once 2 players are in.</p>
    </main>
  );
}
