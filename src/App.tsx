import { useEffect, useRef, useState } from 'react';
import { BONUS } from './items';
import { freshPlayer, makeCard, resetFor } from './game';
import { useRoom } from './useRoom';
import { buzz, getPid, getProfile, useNow, type Profile } from './util';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { Game } from './screens/Game';
import { Results } from './screens/Results';
import { Spectate } from './screens/Spectate';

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
  const all = R.snap?.players ?? [];
  const self = all.find(p => p.id === pid);
  const players = all.filter(p => !p.spectator), watchers = all.filter(p => p.spectator && now - p.seen < 45000);
  const snap = R.snap && { ...R.snap, players }; // game logic only ever sees the 2 players
  const me = self && !self.spectator ? self : undefined, opp = players.find(p => p.id !== pid);
  const seenEvt = useRef(0);

  // Join (or rejoin with the same device id). Free slot in the lobby = player, otherwise spectator.
  useEffect(() => {
    if (!snap || self) return;
    const name = profile.name.trim(), asPlayer = snap.room.status === 'lobby' && players.length < 2;
    R.join({ ...freshPlayer(pid, name, profile.avatar, snap.room.round), spectator: !asPlayer });
    R.addEvent(asPlayer ? `${profile.avatar} ${name} joined` : `👀 ${name} is watching`);
  }, [R.snap, self]); // eslint-disable-line

  // New round → reset my row. Game started → deal my card. (Players only.)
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

  // Buzz when someone else does something (players only).
  useEffect(() => {
    const top = R.snap?.events[0];
    if (top && top.at > seenEvt.current) { if (seenEvt.current && top.by !== pid && me) buzz(); seenEvt.current = top.at; }
  }, [R.snap?.events[0]?.at]); // eslint-disable-line

  const leave = async () => { if (self?.spectator || R.snap?.room.status === 'lobby') await R.leave(); onLeave(); };
  const takeSlot = () => { R.savePlayer({ ...resetFor(snap!.room.round), spectator: false }); R.addEvent(`${self!.avatar} ${self!.name} joined as a player`); };

  if (R.missing) return <main><h2>Room {code} doesn't exist.</h2><button className="pill" onClick={onLeave}>Home</button></main>;
  if (!snap || !self) return <main><h2>Connecting to {code}…</h2>{R.offline && <p className="err">Can't reach the server. Retrying…</p>}</main>;

  const r = snap.room;
  const endT = Math.min(r.endsAt ?? Infinity, r.endedAt ?? Infinity, ...players.map(p => (p.round === r.round && p.fullAt) || Infinity));
  const sorted = [...players].sort(a => (a.id === r.host ? -1 : 1));
  return (
    <>
      {R.offline && <div className="offline">Offline. Your progress will sync when you reconnect.</div>}
      {r.status === 'lobby' ? <Lobby snap={snap} me={self} watchers={watchers} R={R} now={now} onLeave={leave} onTakeSlot={takeSlot} />
        : !me ? (now < endT || !sorted.length
          ? <Spectate snap={snap} watchers={watchers} now={now} endT={endT} onLeave={leave} />
          : <Results snap={snap} me={sorted[0]} opp={sorted[1]} endT={endT} R={R} onLeave={leave} spectator watchers={watchers} />)
        : now < endT ? <Game snap={snap} me={me} opp={opp} R={R} now={now} endT={endT} watchers={watchers} />
        : <Results snap={snap} me={me} opp={opp} endT={endT} R={R} onLeave={leave} watchers={watchers} />}
    </>
  );
}
