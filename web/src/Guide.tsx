import { useState, useEffect } from 'react'
import type { Collection, Language } from './navigation'
import { local, root, note, learnerId } from './net'
import './collections.css'
type Pair = [string, string]
type Edition = { article: string }
type Recipe = {
  serves: number
  minutes: number
  occasion: Pair
  method: Pair
  allergens: Pair
  ingredients: { name: Pair; unit: string; value: number }[]
}
type Topic = {
  id: string
  name: string
  collection: Collection
  label: Pair
  title: Pair
  group: string
  published: boolean
  metadata: string[]
  en: Edition
  hu: Edition
  recipe?: Recipe
}
type Notes = { notes: Record<string, string> }
const fold = (v: string) =>
  v
    .toLocaleLowerCase('hu')
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
const tags: Record<string, string> = {
  Classical: 'Klasszikus zene',
  'Folk and dance': 'Népzene és tánc',
  Drama: 'Dráma',
  Drawing: 'Rajz',
  Jazz: 'Dzsessz',
  'Alternative rock': 'Alternatív rock',
  Pop: 'Pop',
  'Hip-hop and rap': 'Hiphop és rap',
  Electronic: 'Elektronikus zene',
  Animation: 'Rajzfilm',
  Satire: 'Szatíra',
  Thriller: 'Thriller',
  Painting: 'Festészet',
  Reflective: 'Elmélyült',
  Lively: 'Lendületes',
  Warm: 'Meghitt',
  Intense: 'Feszült',
  Wry: 'Ironikus',
  '20th century': '20. század',
  '19th century': '19. század',
  Contemporary: 'Kortárs',
  Traditional: 'Hagyományos',
  Instrumental: 'Hangszeres',
  Varied: 'Változó',
  Brisk: 'Élénk',
  Fast: 'Gyors',
  Visual: 'Kép',
}
function Cookbook({
  entry,
  hu,
  reading,
}: {
  entry: Topic
  hu: boolean
  reading: Language
}) {
  const r = entry.recipe!,
    l = hu ? 1 : 0,
    [people, scale] = useState(r.serves),
    [checked, tick] = useState<string[]>([]),
    [copied, copy] = useState('')
  const lines = r.ingredients.map(
    (i) =>
      Number(((i.value * people) / r.serves).toFixed(2)).toLocaleString(
        hu ? 'hu' : 'en-GB',
      ) +
      (i.unit === 'db' ? (hu ? ' db' : '') : ' ' + i.unit) +
      ' ' +
      i.name[reading === 'hu' ? 1 : 0],
  )
  function download() {
    const blob = new Blob(
      [
        entry.name +
          ' · ' +
          people +
          '\n' +
          lines.filter((_, i) => !checked.includes(String(i))).join('\n'),
      ],
      { type: 'text/plain;charset=utf-8' },
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'bevasarlas-' + entry.id + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    copy(hu ? 'Lista elkészült' : 'List prepared')
  }
  return (
    <section className="recipe">
      <div className="task-line">
        <h3>{hu ? 'Bevásárlólista' : 'Shopping list'}</h3>
        <span>
          {r.minutes} {hu ? 'perc' : 'min'} · {r.occasion[l]}
        </span>
      </div>
      <label>
        {hu ? 'Adagok' : 'Servings'}{' '}
        <select
          value={people}
          onChange={(e) => {
            scale(Number(e.target.value))
            tick([])
            copy('')
          }}
        >
          {[2, 4, 6, 8, 10, 12].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {lines.map((v, i) => (
        <label className="shopping-row" key={i}>
          <input
            type="checkbox"
            checked={checked.includes(String(i))}
            onChange={(e) => {
              copy('')
              tick(
                e.target.checked
                  ? [...checked, String(i)]
                  : checked.filter((v) => v !== String(i)),
              )
            }}
          />
          <span>{v}</span>
        </label>
      ))}
      <button
        className="text-button"
        disabled={checked.length === lines.length}
        onClick={download}
      >
        {hu ? 'A hiányzó tételek letöltése' : 'Download remaining items'}
      </button>{' '}
      <small role="status">{copied}</small>
      <h3>{hu ? 'Elkészítés' : 'Method'}</h3>
      <p lang={reading}>{r.method[reading === 'hu' ? 1 : 0]}</p>
      {['paprikas', 'kaposzta', 'gulyas', 'csusza'].includes(entry.id) && (
        <p className="muted">
          {hu
            ? 'Tiszta hőmérővel ellenőrizd, hogy a hús közepe legalább 30 másodpercen át eléri-e a 75 °C-ot.'
            : 'Use a clean food probe to check that the centre of the meat reaches 75 °C for at least 30 seconds.'}{' '}
        </p>
      )}
      <small>
        {hu ? 'Allergének' : 'Allergens'} · {r.allergens[l]}.{' '}
        {hu
          ? 'Ellenőrizd minden termék címkéjét, cserénél újra is! Kipróbálásra váró recept.'
          : 'Check every product label and recheck any substitutions. This draft recipe has not been kitchen-tested.'}
      </small>
    </section>
  )
}

const shelves: Record<Collection, Record<string, Pair>> = {
  explore: {
    cities: ['Cities', 'Városok'],
    heritage: ['Historic sites', 'Történelmi helyszínek'],
    nature: ['Landscapes', 'Tájak'],
  },
  history: {
    medieval: ['895–1490 · Medieval Hungary', '895–1490 · Középkor'],
    ottoman: [
      '1526–1790 · Ottoman and Habsburg rule',
      '1526–1790 · Hódoltság és Habsburg-kor',
    ],
    reform: [
      '1825–1914 · Reform and dualism',
      '1825–1914 · Reformkor és dualizmus',
    ],
    wars: ['1914–1945 · The world wars', '1914–1945 · Világháborúk'],
    modern: ['1945–2026 · Modern Hungary', '1945–2026 · Közelmúlt'],
  },
  culture: {
    traditions: ['Traditions', 'Hagyományok'],
    folklore: ['Folklore', 'Népköltészet és hiedelmek'],
    crafts: ['Folk crafts', 'Népi mesterségek'],
    community: ['Community life', 'Közösségi élet'],
  },
  arts: {
    music: ['Music', 'Zene'],
    film: ['Film', 'Film'],
    pictures: ['Paintings & drawings', 'Festmények és rajzok'],
  },
  cuisine: {
    starters: ['Starters', 'Előételek'],
    mains: ['Mains', 'Főételek'],
    desserts: ['Desserts', 'Desszertek'],
  },
}

function Reading({
  entry,
  lang,
  reading,
  pid,
  text,
  update,
}: {
  entry: Topic
  lang: Language
  reading: Language
  pid: string
  text: string
  update: (k: string, v: string) => Promise<void>
}) {
  const hu = lang === 'hu',
    i = reading === 'hu' ? 1 : 0
  const [draft, type] = useState<string>(),
    [state, status] = useState(''),
    [voice, select] = useState('anna'),
    [method, setMethod] = useState(false),
    [failed, fail] = useState(false)
  async function save() {
    status('saving')
    try {
      await update('topic.' + entry.id, draft ?? text)
      status('saved')
    } catch {
      status('failed')
    }
  }
  const src =
    root +
    '/topics/' +
    entry.id +
    '/clip/' +
    voice +
    '?part=' +
    (method ? 'method' : 'reading')
  return (
    <article className="reading panel">
      <div className="kicker">{entry.label[i]}</div>
      <h2 lang={reading}>{entry.title[i]}</h2>
      {reading === 'en' &&
        entry.title[0] !== entry.name &&
        entry.collection !== 'history' && (
          <div className="work-name" lang="hu">
            {entry.name}
          </div>
        )}
      {entry[reading].article.split('\n\n').map((p, j) => (
        <p key={j} lang={reading}>
          {p}
        </p>
      ))}
      <details className="narration">
        <summary>{hu ? 'Felolvasás magyarul' : 'Listen in Hungarian'}</summary>
        <div className="bar">
          <label>
            {hu ? 'Hang' : 'Voice'}{' '}
            <select
              value={voice}
              onChange={(e) => {
                select(e.target.value)
                fail(false)
              }}
            >
              <option value="anna">Anna</option>
              <option value="imre">Imre</option>
            </select>
          </label>
          {entry.recipe && (
            <label>
              <input
                type="checkbox"
                checked={method}
                onChange={(e) => {
                  setMethod(e.target.checked)
                  fail(false)
                }}
              />{' '}
              {hu ? 'Elkészítés' : 'Recipe method'}
            </label>
          )}
          <audio
            aria-label={hu ? 'Magyar felolvasás' : 'Hungarian reading'}
            key={src}
            src={src}
            controls
            preload="none"
            onError={() => fail(true)}
          />
        </div>
        {failed && (
          <p role="alert">
            {hu
              ? 'A hangfelvétel nem érhető el.'
              : 'This recording is unavailable.'}
          </p>
        )}
      </details>
      {entry.recipe && <Cookbook entry={entry} reading={reading} hu={hu} />}
      {pid && (
        <details className="reading-extra">
          <summary>
            {hu ? 'Saját jegyzet' : 'Private note'}
            {text ? ' ✓' : ''}
          </summary>
          <textarea
            aria-label={hu ? 'Jegyzet' : 'Note'}
            maxLength={2500}
            rows={4}
            value={draft ?? text}
            onChange={(e) => {
              type(e.target.value)
              status('')
            }}
          />
          <button
            className="text-button"
            disabled={state === 'saving'}
            onClick={save}
          >
            {hu ? 'Mentés' : 'Save note'}
          </button>
          <span role="status">
            {state === 'saved'
              ? ' ✓'
              : state === 'failed'
                ? hu
                  ? 'Nem sikerült menteni.'
                  : 'Save failed.'
                : ''}
          </span>
        </details>
      )}
      {!entry.published && (
        <footer>
          {hu
            ? 'Szerkesztői kézirat · Ellenőrzésre vár'
            : 'Editorial draft · Awaiting review'}
        </footer>
      )}
    </article>
  )
}

export function Guide({
  collection,
  item,
  lang,
}: {
  collection: Collection
  item?: string
  lang: Language
}) {
  const hu = lang === 'hu',
    l = hu ? 1 : 0,
    pid = learnerId(),
    groups = shelves[collection]
  const [all, set] = useState<Topic[]>([]),
    [error, fail] = useState(false),
    [q, query] = useState(''),
    [filters, filter] = useState<Record<number, string>>({})
  const [reading, choose] = useState<Language>(() =>
    sessionStorage.getItem('edition') === 'hu' ? 'hu' : 'en',
  )
  const [notes, replace] = useState<Record<string, string>>({})
  const i = reading === 'hu' ? 1 : 0,
    link = '#/' + collection,
    key = 'pos.' + collection + '.' + reading
  const selected = all.find((t) => t.id === item),
    group = selected?.group || (item && Object.hasOwn(groups, item) ? item : '')
  const resume = all.find((t) => t.id === notes[key])
  useEffect(() => {
    let active = true
    local<Topic[]>('/topics?collection=' + collection)
      .then((v) => {
        if (active) set(v)
      })
      .catch(() => fail(true))
    if (pid)
      local<Notes>('/today/' + pid)
        .then((v) => {
          if (active) replace(v.notes)
        })
        .catch(() => {})
    return () => {
      active = false
    }
  }, [collection, pid])
  async function update(k: string, v: string) {
    await note(pid, k, v)
    replace((prev) => ({ ...prev, [k]: v }))
  }
  useEffect(() => {
    if (pid && selected) void update(key, selected.id).catch(() => {})
  }, [key, pid, selected])
  function reset() {
    filter({})
    query('')
  }
  const titles =
    collection === 'arts'
      ? hu
        ? ['Műfaj', 'Hangulat', 'Korszak', 'Tempó']
        : ['Genre', 'Mood', 'Period', 'Pace']
      : collection === 'cuisine'
        ? hu
          ? ['Idő']
          : ['Time']
        : []
  function values(t: Topic) {
    return t.recipe
      ? [
          t.recipe.minutes <= 30
            ? '≤ 30 min'
            : t.recipe.minutes <= 60
              ? '31–60 min'
              : '> 60 min',
        ]
      : t.metadata
  }
  const pool = all.filter((t) => !group || t.group === group)
  const list = pool.filter(
    (t) =>
      fold(
        [
          t.title.join(' '),
          ...t.label,
          t.en.article,
          t.hu.article,
          ...(t.recipe?.ingredients || []).map((n) => n.name.join(' ')),
        ].join(' '),
      ).includes(fold(q.trim())) &&
      Object.entries(filters).every(
        ([a, v]) => !v || values(t)[Number(a)] === v,
      ),
  )
  const index = pool.findIndex((t) => t.id === item)
  if (error)
    return (
      <button className="action" onClick={() => location.reload()}>
        {hu ? 'Újrapróbálom' : 'Retry'}
      </button>
    )
  if (!all.length) return <p role="status">…</p>
  return (
    <section className="catalog">
      <div className="bar catalog-head">
        <nav className="shelves" aria-label={hu ? 'Témakörök' : 'Categories'}>
          <a
            href={link}
            aria-current={!group ? 'page' : undefined}
            onClick={reset}
          >
            {hu ? 'Összes' : 'All'} · {all.length}
          </a>
          {Object.entries(groups).map(([id, title]) => (
            <a
              href={link + '/' + id}
              key={id}
              onClick={reset}
              aria-current={group === id ? 'page' : undefined}
            >
              {title[l]}
            </a>
          ))}
        </nav>
        <div
          className="edition"
          role="group"
          aria-label={hu ? 'Olvasási nyelv' : 'Reading edition'}
        >
          <span>{hu ? 'Cikk' : 'Read'}</span>
          {(['en', 'hu'] as const).map((code) => (
            <button
              key={code}
              aria-pressed={reading === code}
              onClick={() => {
                sessionStorage.setItem('edition', code)
                choose(code)
              }}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {selected ? (
        <div className="reader">
          <a className="text-button" href={link + '/' + group}>
            ← {groups[group][l]}
          </a>
          <Reading
            key={selected.id}
            entry={selected}
            lang={lang}
            reading={reading}
            pid={pid}
            text={notes['topic.' + selected.id] || ''}
            update={update}
          />
          <nav className="turn-page">
            {index > 0 && (
              <a href={link + '/' + pool[index - 1].id}>
                ← {pool[index - 1].title[i]}
              </a>
            )}
            {index < pool.length - 1 && (
              <a href={link + '/' + pool[index + 1].id}>
                {pool[index + 1].title[i]} →
              </a>
            )}
          </nav>
        </div>
      ) : (
        <>
          {group && <h2>{groups[group][l]}</h2>}
          {!group && resume && (
            <a className="text-button" href={link + '/' + resume.id}>
              {hu ? 'Folytatás' : 'Continue'} · {resume.title[i]} →
            </a>
          )}
          <div className="library-filter">
            <input
              type="search"
              aria-label={hu ? 'Keresés' : 'Search'}
              placeholder={hu ? 'Keresés a cikkekben…' : 'Search articles…'}
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            {titles.map((title, n) => {
              const options = [
                ...new Set(pool.map((t) => values(t)[n]).filter(Boolean)),
              ]
              return (
                options.length > 1 && (
                  <select
                    key={title}
                    aria-label={title}
                    value={filters[n] || ''}
                    onChange={(e) =>
                      filter({ ...filters, [n]: e.target.value })
                    }
                  >
                    <option value="">{title}</option>
                    {options.map((o) => (
                      <option value={o} key={o}>
                        {hu ? tags[o] || o : o}
                      </option>
                    ))}
                  </select>
                )
              )
            })}
            {(q || Object.values(filters).some(Boolean)) && (
              <button className="text-button" onClick={reset}>
                {hu ? 'Törlés' : 'Clear'}
              </button>
            )}
          </div>
          {!list.length && (
            <p role="status">
              {hu ? 'Nincs találat.' : 'No matching articles.'}
            </p>
          )}
          <div className={'topics catalogue-list ' + collection} lang={reading}>
            {list.map((t) => (
              <a key={t.id} href={link + '/' + t.id}>
                <small>
                  {t.recipe
                    ? t.recipe.minutes + (i ? ' perc' : ' min')
                    : t.label[i]}
                  {collection !== 'history' && ' · ' + groups[t.group][i]}
                </small>
                <strong>{t.title[i]}</strong>
                <span>
                  {t[reading].article.split(/(?<=[^0-9][.!?])\s+/)[0]}
                </span>
              </a>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
