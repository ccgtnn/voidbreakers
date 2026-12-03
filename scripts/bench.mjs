import { createServer } from 'vite';
import { performance } from 'node:perf_hooks';

// Use the project's existing Vite TS loader; no extra runtime dependency.
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { controlMatch, seeds, catalog } = await server.ssrLoadModule('/tests/engine/performance-fixture.ts');
  const { legalActions, dispatch } = await server.ssrLoadModule('/src/engine/index.ts');
  const { chooseAction } = await server.ssrLoadModule('/src/ai/index.ts');
  const samples = { legalActions: [], dispatch: [], 'chooseAction (2000)': [], 'match (200)': [] };
  const measure = (fn, count = 1) => {
    const start = performance.now();
    for (let i = 0; i < count; i++) fn();
    return (performance.now() - start) / count;
  };
  let position;
  for (const seed of seeds) {
    const start = performance.now();
    const { middle, result } = controlMatch(seed);
    samples['match (200)'].push(performance.now() - start);
    position ??= middle;
    console.info(JSON.stringify(result));
  }
  const player = position.activePlayer;
  const action = legalActions(position, catalog, player).find(a => a.type === 'playCard')
    ?? legalActions(position, catalog, player)[0];
  console.info(`Position: seed=1 turn=${position.turn}; dispatch=${JSON.stringify(action)}`);
  // Warm the same fixed position, then three batches; each result is ms per call.
  legalActions(position, catalog, player);
  dispatch(position, action, catalog);
  chooseAction(position, catalog, player, { seed: 1, budget: 2000 });
  for (let run = 0; run < 3; run++) {
    samples.legalActions.push(measure(() => legalActions(position, catalog, player), 200));
    samples.dispatch.push(measure(() => dispatch(position, action, catalog), 200));
    samples['chooseAction (2000)'].push(measure(() =>
      chooseAction(position, catalog, player, { seed: 1, budget: 2000 })));
  }
  for (const [name, values] of Object.entries(samples)) {
    console.info(`${name}: median=${[...values].sort((a, b) => a - b)[1].toFixed(4)} ms; samples=${values.map(v => v.toFixed(4)).join(', ')}`);
  }
} finally {
  await server.close();
}
