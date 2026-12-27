import { useEffect, useState } from 'react'
import type { Language } from './navigation'
import { local } from './net'
import './collections.css'
type Book = { chapters: string[][]; forms: string[][]; reviewed: string[] }
const themes: Record<string, string[]> = {
  words: ['Sounds & stems', 'Hangok és tövek'],
  nouns: ['Nouns & modifiers', 'Névszók és bővítményeik'],
  verbs: ['Verbs & conjugation', 'Igék és ragozás'],
  syntax: ['Word order', 'Szórend'],
  clauses: ['Clauses & usage', 'Mondatok és nyelvhasználat'],
}
const people = ['én', 'te', 'ő / ön', 'mi', 'ti', 'ők / önök']
const grids: Record<string, string[][]> = {
  space: [
    [
      'Relation|Viszony',
      'Where?|Hol?',
      'Where to?|Hová?',
      'Where from?|Honnan?',
    ],
    [
      'Inside|Belső',
      '-ban/-ben · kertben',
      '-ba/-be · kertbe',
      '-ból/-ből · kertből',
    ],
    [
      'Surface|Felület',
      '-n/-on/-en/-ön · padon',
      '-ra/-re · padra',
      '-ról/-ről · padról',
    ],
    [
      'Near|Közelség',
      '-nál/-nél · háznál',
      '-hoz/-hez/-höz · házhoz',
      '-tól/-től · háztól',
    ],
  ],
  cases: [
    ['Function|Szerep', 'Ending|Rag', 'Example|Példa'],
    ['Subject|Alany', '—', 'a ház|a ház'],
    ['Object|Tárgy', '-t', 'házat'],
    ['Recipient|Címzett', '-nak/-nek', 'a lánynak · to the girl|a lánynak'],
    [
      'Means or company|Eszköz vagy társ',
      '-val/-vel',
      'vonattal · by train|vonattal',
    ],
    ['Purpose or price|Cél vagy ár', '-ért', 'kenyérért · for bread|kenyérért'],
    ['Result|Eredmény', '-vá/-vé', 'orvossá · into a doctor|orvossá'],
    ['Limit|Határ', '-ig', 'estig · until evening|estig'],
    ['Capacity|Minőség', '-ként', 'orvosként · as a doctor|orvosként'],
    [
      'Manner or language|Mód vagy nyelv',
      '-ul/-ül',
      'magyarul · in Hungarian|magyarul',
    ],
    ['Time|Időpont', '-kor', 'ötkor · at five|ötkor'],
    [
      'Distribution|Ismétlődés',
      '-nként',
      'hetente / hetenként · weekly|hetenként',
    ],
  ],
  possession: [
    ['Owner|Birtokos', 'House|Ház', 'Book|Könyv', 'Apple|Alma'],
    ...people.map((p, i) => [
      p,
      'házam házad háza házunk házatok házuk'.split(' ')[i],
      'könyvem könyved könyve könyvünk könyvetek könyvük'.split(' ')[i],
      'almám almád almája almánk almátok almájuk'.split(' ')[i],
    ]),
  ],
  owners: [
    [
      'Owner|Birtokos',
      'My, your… books|Több könyv',
      'Mine, yours…|Birtokos névmás',
    ],
    ...people.map((p, i) => [
      p,
      'könyveim könyveid könyvei könyveink könyveitek könyveik'.split(' ')[i],
      'enyém tiéd övé miénk tiétek övék'.split(' ')[i],
    ]),
  ],
  pronouns: [
    ['Subject|Alany', 'Object|Tárgy', 'To|Kinek?', 'With|Kivel?'],
    ...[
      'én engem nekem velem',
      'te téged neked veled',
      'ő őt neki vele',
      'mi minket nekünk velünk',
      'ti titeket nektek veletek',
      'ők őket nekik velük',
    ].map((v) => v.split(' ')),
  ],
  postpositions: [
    ['Place|Hely', 'At|Hol?', 'To|Hová?', 'From|Honnan?'],
    ['under|alul', 'alatt', 'alá', 'alól'],
    ['above|felül', 'fölött', 'fölé', 'fölül'],
    ['beside|oldalt', 'mellett', 'mellé', 'mellől'],
    ['in front|elöl', 'előtt', 'elé', 'elől'],
    ['behind|hátul', 'mögött', 'mögé', 'mögül'],
    ['between|köztes', 'között', 'közé', 'közül'],
  ],
  choice: [
    ['Object|Tárgy', 'Conjugation|Ragozás', 'Example|Példa'],
    [
      'none, indefinite|nincs vagy határozatlan',
      'general|általános',
      'Látok egy hajót.',
    ],
    [
      'definite, 3rd person|határozott, 3. személy',
      'definite|határozott',
      'Látom a hajót.',
    ],
    ['me, us|engem, minket', 'general|általános', 'Látsz engem?'],
    ['I → you|én → téged, titeket', '-lak/-lek', 'Látlak titeket.'],
  ],
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
function Grid({ data, l }: { data: string[][]; l: number }) {
  const cell = (c: string) => c.split('|')[l] || c.split('|')[0]
  return (
    <div className="grammar-table" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {data[0].map((c, i) => (
              <th scope="col" key={i}>
                {cell(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.slice(1).map((r, j) => (
            <tr key={j}>
              {r.map((c, i) =>
                i === 0 ? (
                  <th key={i} scope="row">
                    {cell(c)}
                  </th>
                ) : (
                  <td key={i}>{cell(c)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Paradigms({ forms, l }: { forms: string[][]; l: number }) {
  const [choice, pick] = useState('0')
  const [chapter, , , a, b] = forms[Number(choice)]
  const simple = chapter === 'be' || chapter === 'infinitive'
  const heading = simple ? 'Form|Alak' : 'General|Általános'
  const rows = [
    ['Person|Személy', heading, ...(b ? ['Definite|Határozott'] : [])],
    ...people.map((p, n) => [
      p,
      a.split(' ')[n],
      ...(b ? [b.split(' ')[n]] : []),
    ]),
  ]
  return (
    <div className="paradigms">
      <label>
        {l ? 'Ige vagy alak' : 'Verb or form'}{' '}
        <select value={choice} onChange={(e) => pick(e.target.value)}>
          {forms.map((f, n) => (
            <option value={n} key={n}>
              {f[1]}
              {!l ? ' · ' + f[2] : ''}
            </option>
          ))}
        </select>
      </label>
      <Grid data={rows} l={l} />
    </div>
  )
}
export function Grammar({ lang, item }: { lang: Language; item?: string }) {
  const hu = lang === 'hu',
    l = hu ? 1 : 0
  const [data, set] = useState<Book>(),
    [error, fail] = useState(false),
    [query, search] = useState('')
  useEffect(() => {
    local<Book>('/grammar')
      .then(set)
      .catch(() => fail(true))
  }, [])
  if (error)
    return (
      <button className="action" onClick={() => location.reload()}>
        {hu ? 'Újra' : 'Retry'}
      </button>
    )
  if (!data) return <p role="status">…</p>
  const { chapters, forms } = data,
    current = chapters.find((c) => c[0] === item)
  const group =
    current?.[1] || (item && Object.hasOwn(themes, item) ? item : '')
  const match = chapters.filter(
    (c) =>
      (!group || group === c[1]) &&
      norm(
        [
          ...c,
          ...themes[c[1]],
          ...(grids[c[0]] || []).flat(),
          ...forms.filter((f) => f[0] === c[0]).flat(),
        ].join(' '),
      ).includes(norm(query.trim())),
  )
  const pos = current ? chapters.indexOf(current) : -1
  return (
    <section className="catalog grammar">
      <nav
        className="shelves"
        aria-label={hu ? 'Nyelvtani témakörök' : 'Grammar sections'}
      >
        <a
          href="#/grammar"
          onClick={() => search('')}
          aria-current={!group ? 'page' : undefined}
        >
          {hu ? 'Összes' : 'All'} · {chapters.length}
        </a>
        {Object.entries(themes).map(([id, t]) => (
          <a
            key={id}
            href={'#/grammar/' + id}
            onClick={() => search('')}
            aria-current={group === id ? 'page' : undefined}
          >
            {t[l]}
          </a>
        ))}
      </nav>
      {current ? (
        <div className="reader">
          <a className="text-button" href={'#/grammar/' + group}>
            ← {themes[group][l]}
          </a>
          <article className="panel reading">
            <div className="kicker">
              {hu ? 'Nyelvtan' : 'Grammar'} · {pos + 1} / {chapters.length}
            </div>
            <h2>{current[2 + l]}</h2>
            <p>{current[4 + l]}</p>
            {grids[current[0]] && <Grid data={grids[current[0]]} l={l} />}
            {forms.some((f) => f[0] === current[0]) && (
              <Paradigms
                key={current[0]}
                forms={forms.filter((f) => f[0] === current[0])}
                l={l}
              />
            )}
            <h3>{hu ? 'Példák' : 'Examples'}</h3>
            {current.slice(6).map((line) => {
              const [phrase, english] = line.split('~')
              return (
                <div className="grammar-example" key={phrase}>
                  <strong lang="hu">{phrase}</strong>
                  <span lang="en">{english}</span>
                </div>
              )
            })}
            {!data.reviewed.includes(current[0]) && (
              <footer>
                {hu
                  ? 'Szakmai ellenőrzésre vár'
                  : 'Draft reference · Awaiting review'}
              </footer>
            )}
          </article>
          <nav className="turn-page">
            {pos > 0 && (
              <a href={'#/grammar/' + chapters[pos - 1][0]}>
                ← {chapters[pos - 1][2 + l]}
              </a>
            )}
            {pos + 1 < chapters.length && (
              <a href={'#/grammar/' + chapters[pos + 1][0]}>
                {chapters[pos + 1][2 + l]} →
              </a>
            )}
          </nav>
        </div>
      ) : (
        <>
          <div className="library-filter">
            <input
              type="search"
              placeholder={
                hu
                  ? 'Téma, rag vagy példa keresése…'
                  : 'Search a topic, ending or example…'
              }
              aria-label={hu ? 'Keresés' : 'Search grammar'}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {!match.length && (
            <p role="status">
              {hu ? 'Nincs találat.' : 'No matching chapters.'}
            </p>
          )}
          {Object.keys(themes).map((id) => {
            const rows = match.filter((c) => c[1] === id)
            return rows.length ? (
              <section key={id} className="chapter-list">
                <h2>{themes[id][l]}</h2>
                <div>
                  {rows.map((c) => (
                    <a key={c[0]} href={'#/grammar/' + c[0]}>
                      <small>
                        {String(chapters.indexOf(c) + 1).padStart(2, '0')}
                      </small>
                      <strong>{c[2 + l]}</strong>
                      <span>→</span>
                    </a>
                  ))}
                </div>
              </section>
            ) : null
          })}
        </>
      )}
    </section>
  )
}
