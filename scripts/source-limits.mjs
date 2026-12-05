export const LINE_LIMITS = Object.freeze({ code: 300, readme: 60, docs: 80, agents: 60 });
export const CODE_LINE_GOAL = 200;

export function countLines(text) {
  return text === '' ? 0 : text.split('\n').length - Number(text.endsWith('\n'));
}

/** Paths are relative to the repository, shared by health and ctx. */
export function sourceLineLimit(file) {
  const path = file.replaceAll('\\', '/');
  if (path === 'AGENTS.md') return LINE_LIMITS.agents;
  if (/^src\/[^/]+\/README\.md$/.test(path)) return LINE_LIMITS.readme;
  if (/^src\/[^/]+\/docs\/.*\.md$/.test(path)) return LINE_LIMITS.docs;
  if (/^src\/.*\.(ts|vue|css)$/.test(path)) return LINE_LIMITS.code;
}
