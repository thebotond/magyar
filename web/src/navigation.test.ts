import { describe, expect, test } from 'vitest'
import { parseRoute, sections, titles } from './navigation'
import { topics } from './guide.v1'
import { notes } from './notes'

describe('welcome and navigation', () => {
  test('opens the welcome page by default and recovers from unknown sections', () => {
    for (const hash of ['', '#/', '#/unknown', '#/explore/foo/bar']) {
      expect(parseRoute(hash)).toEqual({ page: 'home' })
    }
  })
  test('all seven destinations have unique routes and labels in both languages', () => {
    expect(sections).toHaveLength(7)
    for (const language of ['en', 'hu'] as const) {
      expect(new Set(sections.map(id => titles[language][id])).size).toBe(7)
    }
    for (const page of sections) expect(parseRoute('#/' + page)).toEqual({ page })
  })
  test('opening Lessons does not automatically start an exercise', () => {
    expect(parseRoute('#/lessons')).toEqual({ page: 'lessons' })
    expect(parseRoute('#/lessons/unknown')).toEqual({ page: 'lessons' })
    expect(parseRoute('#/lessons/greetings')).toEqual({ page: 'lessons', item: 'greetings' })
  })
  test('every topic links to a local entry and a source with a matching note', () => {
    const ids: string[] = []
    for (const [page, entries] of Object.entries(topics)) {
      for (const { id, name, word, source } of entries) {
        expect(parseRoute('#/' + page + '/' + id)).toEqual({ page, item: id })
        expect(new URL(source[1]).protocol).toBe('https:')
        expect(name.normalize('NFC')).toBe(name)
        expect(word.every(part => part.trim())).toBe(true)
        expect(notes[id]?.trim()).toBeTruthy()
        ids.push(id)
      }
    }
    expect(ids.sort()).toEqual(Object.keys(notes).sort())
  })
})
