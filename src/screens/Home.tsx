import { useState } from 'react';
import { backend } from '../backend';
import { DEFAULTS, type Room } from '../game';
import { AVATARS, getHistory, getPid, roomCode, setProfile, type Profile } from '../util';

export function Home({ profile, setP, initialCode, onEnter }: { profile: Profile; setP: (p: Profile) => void; initialCode: string; onEnter: (code: string) => void }) {
  const [code, setCode] = useState(initialCode);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const hist = getHistory();
  const wins = hist.filter(h => h.result === 'win').length;
  const update = (p: Partial<Profile>) => { const n = { ...profile, ...p }; setP(n); setProfile(n); };
  const named = profile.name.trim().length > 0;

  async function create() {
    setBusy(true); setErr('');
    try {
      const c = roomCode();
      const room: Room = { code: c, host: getPid(), round: 1, status: 'lobby', settings: { ...DEFAULTS }, seed: (Math.random() * 2 ** 31) | 0, v: 1 };
      await backend.putRoom(room);
      onEnter(c);
    } catch (e) { setErr('Could not create room: ' + (e as Error).message); }
    setBusy(false);
  }
  async function join() {
    const c = code.trim().toUpperCase();
    if (c.length < 4) return setErr('Enter the room code from your opponent.');
    setBusy(true); setErr('');
    const s = await backend.snapshot(c).catch(() => null);
    setBusy(false);
    if (!s) return setErr(`No room called ${c}. Check the code.`);
    onEnter(c);
  }

  return (
    <main>
      <h1>Neighbourhood bingo</h1>
      <p>Spot it, snap it, tap it. 1v1 around the neighbourhood: whoever finds more things before the timer ends wins.</p>

      <section className="panel">
        <label className="lbl" htmlFor="nm">Your nickname</label>
        <input id="nm" type="text" maxLength={16} placeholder="e.g. Kopi King" value={profile.name} onChange={e => update({ name: e.target.value })} />
        <div className="lbl" style={{ marginTop: 12 }}>Avatar</div>
        <div className="avatars">
          {AVATARS.map(a => <button key={a} aria-pressed={profile.avatar === a} onClick={() => update({ avatar: a })} aria-label={'Avatar ' + a}>{a}</button>)}
        </div>
      </section>

      <button className="pill solid big" disabled={!named || busy} onClick={create}>Create a game</button>
      <div className="row" style={{ margin: '10px 0 4px' }}>
        <input type="text" className="grow code-in" placeholder="ROOM CODE" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} onKeyDown={e => e.key === 'Enter' && named && join()} />
        <button className="pill" disabled={!named || busy} onClick={join}>Join</button>
      </div>
      {!named && <p className="muted">Pick a nickname first.</p>}
      {err && <p className="err">{err}</p>}

      {backend.kind === 'local' && <p className="banner">Demo mode: no Supabase keys, so rooms only sync between tabs on this device. See the README to play on two phones.</p>}

      <section className="panel">
        <h3>How it works</h3>
        <ol className="how">
          <li>Create a room and send the code or link to your opponent.</li>
          <li>Both ready up. A countdown starts the clock.</li>
          <li>Find things on your card, take a photo, and the square is marked.</li>
          <li>Opponents can check each other's photos.</li>
          <li>When time runs out, the player who found more things wins.</li>
        </ol>
      </section>

      {hist.length > 0 && (
        <section className="panel">
          <h3>Your record</h3>
          <div className="stats"><div><b>{hist.length}</b>played</div><div><b>{wins}</b>won</div><div><b>{Math.max(...hist.map(h => h.me))}</b>best finds</div></div>
          <ul className="feed">
            {hist.slice(0, 5).map(h => <li key={h.key}>{h.result === 'win' ? '🏆' : h.result === 'loss' ? '😤' : h.result === 'draw' ? '🤝' : '🚶'} {h.me}{h.them !== null ? ` vs ${h.them}` : ''} {h.opp ? `· ${h.opp}` : '· solo'} <span className="muted">· {new Date(h.at).toLocaleDateString()}</span></li>)}
          </ul>
        </section>
      )}
    </main>
  );
}
