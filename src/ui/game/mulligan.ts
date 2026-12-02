export function toggleReplacement(selected: readonly number[], instanceId: number): number[] {
  return selected.includes(instanceId)
    ? selected.filter(id => id !== instanceId) : [...selected, instanceId];
}
