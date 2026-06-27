export type ResidentId = 'mika' | 'ren' | 'yura' | 'koh';
export type ActionKind = 'drag' | 'whisper' | 'separate' | 'replay' | 'weird';

export type Resident = {
  id: ResidentId;
  name: string;
  role: string;
  x: number;
  y: number;
  hue: number;
  scar: string;
};

export type Thread = {
  id: string;
  from: ResidentId;
  to: ResidentId;
  tension: number;
  label: string;
  color: string;
};

export type Memory = {
  id: string;
  loop: number;
  text: string;
  kind: ActionKind;
};

export type PinboardState = {
  seed: string;
  loop: number;
  residents: Resident[];
  threads: Thread[];
  memories: Memory[];
  publicRecord: string;
  privateRecord: string;
  quarantine: string[];
};

const names: Array<Pick<Resident, 'id' | 'name' | 'role'>> = [
  { id: 'mika', name: 'Mika', role: '公開記録係' },
  { id: 'ren', name: 'Ren', role: '噂を結ぶ針' },
  { id: 'yura', name: 'Yura', role: '朝の調停者' },
  { id: 'koh', name: 'Koh', role: '沈黙の証人' },
];

export function sanitizeText(input: string): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/on\w+=/gi, 'event=')
    .replace(/javascript:/gi, 'script:')
    .split('')
    .map((ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? ' ' : ch))
    .join('')
    .slice(0, 120);
}

export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: string) {
  let s = hashSeed(seed) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

const clamp = (n: number, min = 6, max = 88) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));

export function createInitialState(seedInput = 'morning-ryo'): PinboardState {
  const seed = sanitizeText(seedInput || 'morning-ryo');
  const rand = rng(seed);
  const residents = names.map((base, index) => ({
    ...base,
    x: 12 + index * 22 + Math.round(rand() * 8),
    y: 24 + Math.round(rand() * 42),
    hue: Math.round(rand() * 360),
    scar: index === Math.floor(rand() * names.length) ? '前夜に少し位置を覚えた' : 'まだ無傷',
  }));
  return computeThreads({
    seed,
    loop: 1,
    residents,
    threads: [],
    memories: [{ id: `m-start-${hashSeed(seed)}`, loop: 1, kind: 'replay', text: '朝のピンボードが昨日の配置を疑っている。' }],
    publicRecord: '全員、適切な距離にいる。',
    privateRecord: '糸はすでに一箇所だけ嘘をついている。',
    quarantine: [],
  });
}

export function computeThreads(state: PinboardState): PinboardState {
  const threads: Thread[] = [];
  for (let i = 0; i < state.residents.length; i += 1) {
    for (let j = i + 1; j < state.residents.length; j += 1) {
      const a = state.residents[i];
      const b = state.residents[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const tension = Math.max(0, Math.min(100, Math.round(120 - d * 2.1)));
      const label = tension > 70 ? '密約' : tension < 28 ? '冷戦' : '観察中';
      threads.push({
        id: `t-${a.id}-${b.id}`,
        from: a.id,
        to: b.id,
        tension,
        label,
        color: tension > 70 ? '#ff6b8a' : tension < 28 ? '#6bb8ff' : '#e7c76f',
      });
    }
  }
  return { ...state, threads };
}

function memoryId(state: PinboardState, kind: ActionKind, payload: string): string {
  return `m-${state.loop}-${state.memories.length}-${kind}-${hashSeed(payload + state.seed)}`;
}

function describeBoard(state: PinboardState): Pick<PinboardState, 'publicRecord' | 'privateRecord'> {
  const hottest = [...state.threads].sort((a, b) => b.tension - a.tension)[0];
  const coldest = [...state.threads].sort((a, b) => a.tension - b.tension)[0];
  const name = (id: ResidentId) => state.residents.find((r) => r.id === id)?.name ?? id;
  return {
    publicRecord: `${name(hottest.from)} と ${name(hottest.to)} は「${hottest.label}」として報告された。`,
    privateRecord: `${name(coldest.from)} は ${name(coldest.to)} から離されすぎて、壁紙に冷たい跡を残した。`,
  };
}

export function moveResident(state: PinboardState, id: ResidentId, x: number, y: number): PinboardState {
  const residents = state.residents.map((r) =>
    r.id === id ? { ...r, x: clamp(x), y: clamp(y), scar: `loop ${state.loop}で手で動かされた` } : r,
  );
  const next = computeThreads({ ...state, residents });
  const records = describeBoard(next);
  const moved = next.residents.find((r) => r.id === id)!;
  return {
    ...next,
    ...records,
    memories: [
      ...next.memories,
      { id: memoryId(next, 'drag', `${id}-${moved.x}-${moved.y}`), loop: next.loop, kind: 'drag', text: `${moved.name}を ${moved.x},${moved.y} に刺し直した。糸の張力が変わった。` },
    ],
  };
}

export function applyAction(state: PinboardState, kind: ActionKind, payload = ''): PinboardState {
  if (kind === 'replay') return replay(state, Number(payload || state.loop + 1));
  if (kind === 'weird') return injectWeird(state, payload);
  const hot = [...state.threads].sort((a, b) => b.tension - a.tension)[0];
  if (kind === 'whisper') {
    const target = state.residents.find((r) => r.id === hot.from)!;
    return moveResident(state, target.id, target.x + 7, target.y - 5);
  }
  if (kind === 'separate') {
    const target = state.residents.find((r) => r.id === hot.to)!;
    return moveResident(state, target.id, target.x + 16, target.y + 12);
  }
  return state;
}

export function injectWeird(state: PinboardState, input: string): PinboardState {
  const clean = sanitizeText(input || '無名の変な噂');
  return {
    ...state,
    quarantine: [...state.quarantine, clean],
    memories: [...state.memories, { id: memoryId(state, 'weird', clean), loop: state.loop, kind: 'weird', text: `変な噂「${clean}」は瓶に封じたが、Mikaの近くに影だけ残った。` }],
    residents: state.residents.map((r) => (r.id === 'mika' ? { ...r, hue: (r.hue + 38) % 360, scar: '隔離瓶の影がついた' } : r)),
  };
}

export function replay(state: PinboardState, loop = state.loop + 1): PinboardState {
  const shift = (hashSeed(`${state.seed}-${loop}`) % 9) + 3;
  const residents = state.residents.map((r, index) => ({
    ...r,
    x: clamp(r.x + (index % 2 === 0 ? shift : -shift)),
    y: clamp(r.y + (index % 2 === 1 ? shift : -shift)),
    scar: `${r.scar} / ${loop}周目の糸跡`,
  }));
  const next = computeThreads({ ...state, loop, residents });
  const records = describeBoard(next);
  return {
    ...next,
    ...records,
    memories: [...next.memories, { id: memoryId(next, 'replay', String(loop)), loop, kind: 'replay', text: `${loop}周目: 前回の配置がゴーストとして全員を${shift}%だけ押した。` }],
  };
}

export function exportState(state: PinboardState): string {
  return JSON.stringify(state);
}

export function importState(raw: string): PinboardState {
  try {
    const parsed = JSON.parse(raw) as Partial<PinboardState>;
    const state = createInitialState(String(parsed.seed || 'morning-ryo'));
    const residents = Array.isArray(parsed.residents)
      ? state.residents.map((r) => {
          const found = parsed.residents?.find((p) => p && typeof p === 'object' && 'id' in p && p.id === r.id) as Partial<Resident> | undefined;
          return found ? { ...r, x: clamp(Number(found.x)), y: clamp(Number(found.y)), scar: sanitizeText(String(found.scar || r.scar)) } : r;
        })
      : state.residents;
    return computeThreads({ ...state, loop: Math.max(1, Math.min(9, Number(parsed.loop) || 1)), residents });
  } catch {
    return createInitialState('recovered-import');
  }
}

export function runScenario(seed: string, actions: string[], weird = ''): PinboardState {
  return actions.reduce((state, action) => {
    if (action.startsWith('drag:')) {
      const [, id, x, y] = action.split(':');
      return moveResident(state, id as ResidentId, Number(x), Number(y));
    }
    return applyAction(state, action as ActionKind, action === 'weird' ? weird : '');
  }, createInitialState(seed));
}
