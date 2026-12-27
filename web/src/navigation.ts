export const sections = [
  'chat',
  'lessons',
  'grammar',
  'explore',
  'history',
  'culture',
  'arts',
  'cuisine',
] as const
export type Section = (typeof sections)[number]
export type Collection = Exclude<Section, 'chat' | 'lessons' | 'grammar'>
export type Language = 'en' | 'hu'
export type Route = { page: Section | 'home'; item?: string }

export const titles = {
  en: {
    home: 'Home',
    chat: 'Chat',
    lessons: 'Lessons',
    grammar: 'Grammar',
    explore: 'Explore Hungary',
    history: 'History',
    culture: 'Culture',
    arts: 'Arts',
    cuisine: 'Cuisine',
  },
  hu: {
    home: 'Kezdőlap',
    chat: 'Beszélgetés',
    lessons: 'Leckék',
    grammar: 'Nyelvtan',
    explore: 'Barangolás',
    history: 'Történelem',
    culture: 'Kultúra',
    arts: 'Művészetek',
    cuisine: 'Konyha',
  },
} satisfies Record<Language, Record<Route['page'], string>>

// Fragment URLs keep bookmarks and browser history usable on the single local origin.
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/')
  const page = sections.find((name) => name === parts[0])
  if (!page || parts.length > 2) return { page: 'home' }
  const item = parts[1]
  if (
    !item ||
    page === 'chat' ||
    (page === 'lessons' &&
      !/^(placement|progress|reference|(?:review-)?[1-6]-[1-4]|check-[1-6]-[ab]|transfer-[1-6])$/.test(
        item,
      ))
  )
    return { page }
  return { page, item }
}

export function initialLanguage(): Language {
  try {
    return localStorage.getItem('magyarul.language') === 'hu' ? 'hu' : 'en'
  } catch {
    return 'en'
  }
}
