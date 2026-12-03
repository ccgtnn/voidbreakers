export function toggleReplacement(selected: readonly number[], instanceId: number): number[] {
  return selected.includes(instanceId)
    ? selected.filter(id => id !== instanceId) : [...selected, instanceId];
}

export function mulliganLabel(count: number): string {
  return count > 0 ? `Заменить (${count})` : 'Оставить все';
}
