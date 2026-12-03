import { createServer } from 'vite';
import { performance } from 'node:perf_hooks';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { ready, hand, unit, catalog } = await server.ssrLoadModule('/tests/ai/fixture.ts');
  const { chooseAction } = await server.ssrLoadModule('/src/ai/index.ts');
  const state = ready();
  state.players[0].manaCrystals = 6;
  hand(state, 0, [1, 2, 3, 4]);
  for (const player of [0, 1]) {
    unit(state, player, 3, 4); unit(state, player, 2, 3); unit(state, player, 4, 5);
  }
  const options = { seed: 17, budget: 2000, depth: 8, width: 6 };
  const before = JSON.stringify(state);
  for (let i = 0; i < 10; i++) chooseAction(state, catalog, 0, options);
  const samples = [], actions = [];
  for (let i = 0; i < 15; i++) {
    const start = performance.now();
    actions.push(chooseAction(state, catalog, 0, options));
    samples.push(performance.now() - start);
  }
  if (JSON.stringify(state) !== before) throw new Error('Input mutated');
  if (actions.some(a => JSON.stringify(a) !== JSON.stringify(actions[0]))) throw new Error('Action changed');
  console.log(JSON.stringify({node: process.version, turn: state.turn, activePlayer: state.activePlayer,
    options, warmup: 10, samples: samples.map(n => +n.toFixed(4)),
    median: [...samples].sort((a,b) => a-b)[7], action: actions[0]}, null, 2));
} finally { await server.close(); }
