import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveGroup, GROUP_ORDER, GROUP_NAME_EN } from '@/lib/naale/weekly-report/groups'

const lists = new Map([['ai@x.com', 'g10_ai_app' as const], ['na@x.com', 'g10_naale' as const]])

test('a list entry wins; grade 10 without an entry is "neither"', () => {
  assert.equal(resolveGroup('AI@x.com', 'י', lists), 'g10_ai_app') // case-insensitive
  assert.equal(resolveGroup('na@x.com', 'י', lists), 'g10_naale')
  assert.equal(resolveGroup('other@x.com', 'י', lists), 'g10_neither')
})

test('grades map to their groups, including Grade 12', () => {
  assert.deepEqual(['ז', 'ח', 'ט', 'יא', 'יב'].map(g => resolveGroup('s@x.com', g, lists)), ['g7', 'g8', 'g9', 'g11', 'g12'])
})

test('no grade, and an unrecognised grade, are "none"', () => {
  assert.equal(resolveGroup('s@x.com', null, lists), 'none')
  assert.equal(resolveGroup('s@x.com', undefined, lists), 'none')
  assert.equal(resolveGroup('s@x.com', 'zz', lists), 'none')
})

test('every group has an order slot and an English name', () => {
  assert.equal(new Set(GROUP_ORDER).size, GROUP_ORDER.length)
  for (const g of GROUP_ORDER) assert.ok(GROUP_NAME_EN[g])
})
