import { useEffect, useRef, useState } from 'react';
import { BONUS } from './items';
import { freshPlayer, makeCard, resetFor } from './game';
import { useRoom } from './useRoom';
import { buzz, getPid, getProfile, useNow, type Profile } from './util';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { Game } from './screens/Game';
import { Results } from './screens/Results';

const urlRoom = () => (new URLSearchParams(location.search).get('room') || '').toUpperCase();

export default function App() {
  const [profile, setP] = useState<Profile>(getProfile);
  // Invite links auto-join only if a nickname is already saved; otherwise Home asks first.
  const [code, setCode] = useState(() => (getProfile().name.trim() ? urlRoom() : ''));
  const go = (c: string) => { history.replaceState(null, '', c ? '?room=' + c : location.pathname); setCode(c); };
  if (!code) return <Home profile={profile} setP={setP} initialCode={urlRoom()} onEnter={go} />;
  return <RoomView key={code} code={code} profile={profile} onLeave={() => go('')} />;
}

function RoomView({ code, profile, onLeave }: { code: string; profile: Profile; onLeave: () => void }) {
  const pid = getPid(), R = useRoom(code, pid), now = useNow(500);
  const { snap } = R;
  const me = snap?.players.find(p => p.id === pid), opp = snap?.players.find(p => p.id !== pid);
  const [full, setFull] = useState(false);
  const seenEvt = useRef(0);

  // Join, or rejoin with the same device id (reconnection).
  useEffect(() => {
    if (!snap || me || full) return;
    if (snap.players.length >= 2) { setFull(true); return; }
    R.join(freshPlayer(pid, profile.name.trim(), profile.avatar, snap.room.round));
    R.addEvent(`${profile.avatar} ${profile.name.trim()} joined`);
  }, [snap, me, full]); // eslint-disable-line

  // New round → reset my row. Game started → deal my card.
  useEffect(() => {
    if (!snap || !me) return;
    const r = snap.room;
    if (me.round !== r.round) R.savePlayer(resetFor(r.round));
    else if (r.status !== 'lobby' && !me.board.length) {
      const idx = r.host === pid ? 0 : 1;
      R.savePlayer({ board: makeCard(r.settings.sameBoard ? r.seed : r.seed + idx + 1), swapsLeft: r.settings.swaps, bonusItem: BONUS[(r.seed + idx) % BONUS.length] });
    }
  });

  // Heartbeat for online status.
  useEffect(() => { const t = setInterval(() => R.savePlayer({}), 20000); return () => clearInterval(t); }, [R.savePlayer]);

  // Buzz when the opponent does something.
  useEffect(() => {
    const top = snap?.events[0];
    if (top && top.at > seenEvt.current) { if (seenEvt.current && top.by !== pid) buzz(); seenEvt.current = top.at; }
  }, [snap?.events[0]?.at]); // eslint-disable-line

  const leave = async () => { if (snap?.room.status === 'lobby') await R.leave(); onLeave(); };
  const Msg = ({ t }: { t: string }) => <main><h2>{t}</h2><button className="pill" onClick={onLeave}>Home</button></main>;

  if (R.missing) return <Msg t={`Room ${code} doesn't exist.`} />;
  if (full) return <Msg t={`Room ${code} is full.`} />;
  if (!snap || !me) return <main><h2>Connecting to {code}…</h2>{R.offline && <p className="err">Can't reach the server. Retrying…</p>}</main>;

  const r = snap.room;
  const endT = Math.min(r.endsAt ?? Infinity, r.endedAt ?? Infinity, ...snap.players.map(p => (p.round === r.round && p.fullAt) || Infinity));
  const props = { snap, me, opp, R };
  return (
    <>
      {R.offline && <div className="offline">Offline. Your progress will sync when you reconnect.</div>}
      {r.status === 'lobby' ? <Lobby {...props} now={now} onLeave={leave} />
        : now < endT ? <Game {...props} now={now} endT={endT} />
        : <Results {...props} endT={endT} onLeave={leave} />}
    </>
  );
}
