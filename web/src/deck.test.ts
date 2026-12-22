import { afterEach, expect, test, vi } from 'vitest'
import { loadCards, move, start } from './deck'

afterEach(() => { vi.unstubAllGlobals() })

test('navigation wraps in both directions and hides the meaning', () => {
  expect(move(-1, 5)).toEqual({ index: 4, revealed: false })
  expect(move(5, 5)).toEqual(start)
  expect(move(2, 5)).toEqual({ index: 2, revealed: false })
})

test('fetches from the same origin and retains double acute marks', async () => {
  const cards = [{ hu: 'Hűvös idő.', en: 'Cool weather.', note: 'Fixture' }]
  const fake = vi.fn(async () => Response.json({ revision: 1, status: 'draft', cards }))
  vi.stubGlobal('fetch', fake)
  expect(await loadCards()).toEqual(cards)
  expect(fake).toHaveBeenCalledWith('/api/v1/greetings', { cache: 'no-store' })
})

test.each([[], [null], [{ hu: 'Szia!' }]])('rejects invalid cards %#', async (...items) => {
  vi.stubGlobal('fetch', async () => Response.json({ revision: 1, status: 'draft', cards: items }))
  await expect(loadCards()).rejects.toThrow()
})
