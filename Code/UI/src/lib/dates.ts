export const EQUIPMENT = { lift: 'Lift', gen: 'Generator', ac: 'AC', filter: 'Filter', panel: 'Panel' } as const;
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
/** Monday-first grid of whole weeks covering the month. */
export function monthGrid(year: number, month0: number): Date[] {
  const first = new Date(year, month0, 1); const lead = (first.getDay() + 6) % 7;
  const start = new Date(year, month0, 1 - lead); const days = new Date(year, month0 + 1, 0).getDate();
  const weeks = Math.ceil((lead + days) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}
export const monthTitle = (y: number, m0: number) => new Date(y, m0, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
/** The Monday-first week (7 days) that contains `d`. */
export function weekDays(d: Date): Date[] {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}
export const weekTitle = (days: Date[]) => {
  const f = (x: Date, y: boolean) => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) });
  return `${f(days[0], false)} – ${f(days[6], true)}`;
};
