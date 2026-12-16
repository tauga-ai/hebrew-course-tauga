import type { Strings } from '@/lib/naale/weekly-report/strings/types'

function emptyLike<T>(v: T): T {
  if (typeof v === 'string') return '' as T
  if (typeof v === 'function') return ((): string => '') as T
  if (Array.isArray(v)) return v.map(emptyLike) as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, emptyLike(x)])) as T
  return v
}

/** Same keys as `base`, every text empty: for tests of "a language whose words are not written yet". */
export function emptyStrings(base: Strings, over: Partial<Strings> = {}): Strings {
  return { ...emptyLike(base), ...over }
}
