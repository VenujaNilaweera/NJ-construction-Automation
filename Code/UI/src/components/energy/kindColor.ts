import type { MeterKind } from '@/lib/types';
// Kept out of MeterCard.tsx on purpose: that file is a client component, and a server component (PeriodCard)
// importing a plain value from a client module gets undefined instead of the value.
export const kindColor: Record<MeterKind, string> = { ceb: '#4C86E8', generator: '#F28C28', ac: '#4F9BFF', solar: '#A6CE39', charger: '#3FB878' };
