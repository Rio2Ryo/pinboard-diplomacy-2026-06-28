import { runScenario } from '../src/lib/pinboard.ts';

const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=');
  return [key, rest.join('=') || 'true'];
}));

const seed = String(args.seed || 'morning-ryo');
const actions = String(args.actions || 'drag:mika:78:26,whisper,separate,replay,weird').split(',').filter(Boolean);
const weird = String(args.weird || '<img src=x onerror=alert(1)>朝の密告');
const state = runScenario(seed, actions, weird);
const summary = {
  seed: state.seed,
  loop: state.loop,
  residents: state.residents.map((r) => ({ id: r.id, x: r.x, y: r.y, scar: r.scar })),
  topThread: [...state.threads].sort((a, b) => b.tension - a.tension)[0],
  memories: state.memories.length,
  lastMemory: state.memories.at(-1)?.text,
  quarantine: state.quarantine,
  publicRecord: state.publicRecord,
  privateRecord: state.privateRecord,
};

if (args.json === 'true') console.log(JSON.stringify(summary, null, 2));
else {
  console.log(`Pinboard Diplomacy scenario seed=${summary.seed} loop=${summary.loop}`);
  console.log(`topThread=${summary.topThread.from}-${summary.topThread.to}:${summary.topThread.label}/${summary.topThread.tension}`);
  console.log(`memories=${summary.memories} last=${summary.lastMemory}`);
  console.log(`quarantine=${summary.quarantine.join(' | ') || 'none'}`);
}
