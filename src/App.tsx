import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './styles.css';
import {
  applyAction,
  createInitialState,
  exportState,
  importState,
  injectWeird,
  moveResident,
  replay,
  type PinboardState,
  type ResidentId,
} from './lib/pinboard';

declare global {
  interface Window {
    __APP_DEBUG__?: {
      getState: () => PinboardState;
      drag: (id: ResidentId, x: number, y: number) => PinboardState;
      act: (kind: 'whisper' | 'separate') => PinboardState;
      weird: (text: string) => PinboardState;
      replay: (loop?: number) => PinboardState;
      export: () => string;
      import: (raw: string) => PinboardState;
    };
  }
}

const getSeed = () => new URLSearchParams(window.location.search).get('seed') || 'morning-ryo';

function App() {
  const [state, setState] = useState(() => createInitialState(getSeed()));
  const [dragging, setDragging] = useState<{ id: ResidentId; dx: number; dy: number } | null>(null);
  const [weird, setWeird] = useState('<img src=x onerror=alert(1)> 朝の密告');
  const [copied, setCopied] = useState('');
  const boardRef = useRef<HTMLDivElement>(null);
  const latest = useRef(state);
  latest.current = state;

  const update = useCallback((fn: (s: PinboardState) => PinboardState) => {
    const next = fn(latest.current);
    latest.current = next;
    setState(next);
    return next;
  }, []);

  useEffect(() => {
    window.__APP_DEBUG__ = {
      getState: () => latest.current,
      drag: (id, x, y) => update((s) => moveResident(s, id, x, y)),
      act: (kind) => update((s) => applyAction(s, kind)),
      weird: (text) => update((s) => injectWeird(s, text)),
      replay: (loop) => update((s) => replay(s, loop)),
      export: () => exportState(latest.current),
      import: (raw) => update(() => importState(raw)),
    };
  }, [update]);

  const residentMap = useMemo(() => Object.fromEntries(state.residents.map((r) => [r.id, r])), [state.residents]);

  const boardPoint = (event: React.PointerEvent) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: ((event.clientX - rect.left) / rect.width) * 100, y: ((event.clientY - rect.top) / rect.height) * 100 };
  };

  const share = async () => {
    const url = `${location.origin}${location.pathname}?seed=${encodeURIComponent(state.seed)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied('share URLをコピーした');
    } catch {
      setCopied(url);
    }
  };

  return (
    <main>
      <section className="hero">
        <div>
          <p className="eyebrow">2026-06-28 / operable pinboard</p>
          <h1>Faction Pinboard Diplomacy</h1>
          <p>住民ピンを直接つかんで動かすと、関係の糸・公開記録・私的記憶・壁の傷が同時に変わる朝の外交箱庭。</p>
        </div>
        <div className="status">
          <span>seed: {state.seed}</span>
          <span>loop: {state.loop}</span>
          <span>quarantine: {state.quarantine.length}</span>
        </div>
      </section>

      <section className="controls" aria-label="操作">
        <button onClick={() => update((s) => applyAction(s, 'whisper'))}>一番強い糸に囁く</button>
        <button onClick={() => update((s) => applyAction(s, 'separate'))}>密約を引き離す</button>
        <button onClick={() => update((s) => replay(s))}>2周目のゴーストを出す</button>
        <button onClick={share}>共有URL</button>
      </section>

      <section className="weird" aria-label="変な入力隔離">
        <input value={weird} onChange={(e) => setWeird(e.target.value)} aria-label="変な噂" />
        <button onClick={() => update((s) => injectWeird(s, weird))}>変な噂を瓶に封じる</button>
        <span>{copied}</span>
      </section>

      <section className="board-wrap">
        <div ref={boardRef} className="board" aria-label="派閥ピンボード">
          <svg className="threads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {state.threads.map((thread) => {
              const from = residentMap[thread.from];
              const to = residentMap[thread.to];
              return <line key={thread.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={thread.color} strokeWidth={1 + thread.tension / 40} strokeDasharray={thread.label === '冷戦' ? '2 2' : undefined} />;
            })}
          </svg>
          {state.residents.map((resident) => (
            <button
              className={`pin ${dragging?.id === resident.id ? 'dragging' : ''}`}
              key={resident.id}
              style={{ left: `${resident.x}%`, top: `${resident.y}%`, '--hue': resident.hue } as React.CSSProperties}
              onPointerDown={(event) => {
                const p = boardPoint(event);
                event.currentTarget.setPointerCapture(event.pointerId);
                setDragging({ id: resident.id, dx: p.x - resident.x, dy: p.y - resident.y });
              }}
              onPointerMove={(event) => {
                if (dragging?.id !== resident.id) return;
                const p = boardPoint(event);
                update((s) => moveResident(s, resident.id, p.x - dragging.dx, p.y - dragging.dy));
              }}
              onPointerUp={() => setDragging(null)}
              aria-label={`${resident.name}をドラッグ`}
            >
              <strong>{resident.name}</strong>
              <small>{resident.role}</small>
              <em>{resident.scar}</em>
            </button>
          ))}
        </div>
        <aside className="records">
          <h2>公開記録</h2><p>{state.publicRecord}</p>
          <h2>私的記録</h2><p>{state.privateRecord}</p>
          <h2>張力</h2>
          <ul>{state.threads.map((t) => <li key={t.id}>{residentMap[t.from].name} ↔ {residentMap[t.to].name}: {t.label} / {t.tension}</li>)}</ul>
        </aside>
      </section>

      <section className="memories">
        <h2>壁が覚えたこと</h2>
        <ol>{state.memories.slice(-8).reverse().map((m) => <li key={m.id}><b>loop {m.loop}</b> {m.text}</li>)}</ol>
      </section>
    </main>
  );
}

export default App;
