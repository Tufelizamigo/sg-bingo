import { useEffect, useRef, useState } from 'react';
import type { Mark } from '../game';
import { compress, frame } from '../util';

type Props = {
  title: string; mark?: Mark; uploads: boolean; maxPx: number; note?: string;
  onSave: (b: Blob) => Promise<void>; onRemove?: () => void; onSwap?: () => void; swapsLeft?: number; onClose: () => void;
};

// Live camera (getUserMedia) with preview/retake; falls back to the phone's camera picker.
export function PhotoSheet({ title, mark, uploads, maxPx, note, onSave, onRemove, onSwap, swapsLeft = 0, onClose }: Props) {
  const [cam, setCam] = useState(false);
  const [shot, setShot] = useState<Blob | null>(null);
  const [prev, setPrev] = useState<string | null>(mark?.url ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const vid = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null);
  const capIn = useRef<HTMLInputElement>(null), galIn = useRef<HTMLInputElement>(null);

  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; setCam(false); };
  async function startCam() {
    setErr(''); setShot(null);
    if (!navigator.mediaDevices?.getUserMedia) return capIn.current?.click();
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
      setCam(true);
    } catch { capIn.current?.click(); }
  }
  useEffect(() => { if (cam && vid.current && stream.current) { vid.current.srcObject = stream.current; vid.current.play().catch(() => {}); } }, [cam]);
  useEffect(() => { if (!mark) startCam(); return () => stream.current?.getTracks().forEach(t => t.stop()); }, []); // eslint-disable-line

  const take = (b: Blob) => { setShot(b); setPrev(URL.createObjectURL(b)); };
  async function snap() { if (!vid.current) return; take(await frame(vid.current, maxPx)); stop(); }
  async function picked(f?: File) { if (!f) return; try { take(await compress(f, maxPx)); } catch { setErr("Couldn't read that photo. Try another."); } }
  async function save() {
    if (!shot) return;
    setBusy(true); setErr('');
    try { await onSave(shot); } catch (e) { setErr('Upload failed: ' + (e as Error).message + '. Try again.'); setBusy(false); }
  }

  return (
    <div className="sheetbg" onClick={e => e.target === e.currentTarget && (stop(), onClose())}>
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="bar"><h2 className="grow" style={{ margin: 0 }}>{title}</h2><button className="pill sm" onClick={() => { stop(); onClose(); }}>Close</button></div>
        {note && <p className="muted">{note}</p>}
        {cam ? <video ref={vid} className="shot" playsInline muted autoPlay /> : prev ? <img className="shot" src={prev} alt={'Photo of ' + title} /> : <div className="shot empty">📷</div>}
        {err && <p className="err">{err}</p>}
        <div className="row wrap">
          {cam && <button className="pill hot big" onClick={snap}>📸 Snap</button>}
          {!cam && shot && <><button className="pill grow" onClick={startCam}>Retake</button><button className="pill hot grow" disabled={busy} onClick={save}>{busy ? 'Uploading…' : 'Use photo ✓'}</button></>}
          {!cam && !shot && <button className="pill hot grow" onClick={startCam}>{mark ? '📷 Retake photo' : '📷 Take photo'}</button>}
          {!cam && uploads && <button className="pill grow" onClick={() => galIn.current?.click()}>🖼️ Upload</button>}
        </div>
        <div className="row wrap" style={{ marginTop: 8 }}>
          {onSwap && !mark && swapsLeft > 0 && <button className="pill sm" onClick={() => { stop(); onSwap(); }}>🔄 Replace this challenge ({swapsLeft} left)</button>}
          {onRemove && mark && <button className="pill sm" onClick={() => { stop(); onRemove(); }}>Unmark</button>}
        </div>
        <input ref={capIn} hidden type="file" accept="image/*" capture="environment" onChange={e => picked(e.target.files?.[0])} />
        <input ref={galIn} hidden type="file" accept="image/*" onChange={e => picked(e.target.files?.[0])} />
      </div>
    </div>
  );
}
