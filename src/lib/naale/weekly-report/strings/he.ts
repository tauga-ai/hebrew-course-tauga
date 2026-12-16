import { en } from './en'
import type { Strings } from './types'

/** Same keys as English, every text empty. The Hebrew ticket fills these in; Noam approves the words before the first live send (R21). */
function emptyLike<T>(v: T): T {
  if (typeof v === 'string') return '' as T
  if (typeof v === 'function') return ((): string => '') as T
  if (Array.isArray(v)) return v.map(emptyLike) as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, emptyLike(x)])) as T
  return v
}

export const he: Strings = { ...emptyLike(en), lang: 'he', dir: 'rtl' }
