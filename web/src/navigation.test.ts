import { describe, expect, test } from 'vitest'
import { parseRoute, sections, titles } from './navigation'
import topics from '../../content/topics.json'

describe('welcome and navigation', () => {
  test('opens the welcome page by default and recovers from unknown sections', () => {
    for (const hash of ['', '#/', '#/unknown', '#/explore/foo/bar']) {
      expect(parseRoute(hash)).toEqual({ page: 'home' })
    }
  })
  test('all seven destinations have unique routes and labels in both languages', () => {
    expect(sections).toHaveLength(7)
    for (const language of ['en', 'hu'] as const) {
      expect(new Set(sections.map((id) => titles[language][id])).size).toBe(7)
    }
    for (const page of sections)
      expect(parseRoute('#/' + page)).toEqual({ page })
  })
  test('opening Lessons does not automatically start an exercise', () => {
    expect(parseRoute('#/lessons')).toEqual({ page: 'lessons' })
    expect(parseRoute('#/lessons/unknown')).toEqual({ page: 'lessons' })
    expect(parseRoute('#/lessons/greetings')).toEqual({
      page: 'lessons',
      item: 'greetings',
    })
  })
  test('every topic links to a local entry and a source with a matching note', () => {
    const ids: string[] = []
    for (const { id, name, word, source, collection: page, en, hu } of topics) {
      expect(parseRoute('#/' + page + '/' + id)).toEqual({ page, item: id })
      expect(new URL(source[1]).protocol).toBe('https:')
      expect(name.normalize('NFC')).toBe(name)
      expect(word.every((part) => part.trim())).toBe(true)
      expect(en.article.trim()).toBeTruthy()
      expect(hu.article.trim()).toBeTruthy()
      ids.push(id)
    }
    expect(new Set(ids).size).toBe(35)
  })
})
