export type Card = { hu: string; en: string; note: string }
export type Position = { index: number; revealed: boolean }
export const start: Position = { index: 0, revealed: false }

export function move(index: number, count: number): Position {
  return { index: (index + count) % count, revealed: false }
}

export async function loadCards(): Promise<Card[]> {
  const response = await fetch('/api/v1/greetings', { cache: 'no-store' })
  if (!response.ok) throw new Error('Unavailable')
  const { cards, revision, status } = await response.json()
  if (revision !== 1 || status !== 'draft' || !Array.isArray(cards) || !cards.length ||
      !cards.every(c => [c?.hu, c?.en, c?.note].every(s => typeof s === 'string' && s.trim()))) {
    throw new Error('Unexpected deck')
  }
  return cards
}
