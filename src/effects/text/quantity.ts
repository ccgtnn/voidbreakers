export function plural(count: number, forms: readonly [string, string, string]): string {
  const n = Math.abs(count);
  return forms[n % 1 !== 0 ? 1 : n % 100 >= 11 && n % 100 <= 14 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2];
}
