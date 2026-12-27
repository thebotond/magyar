import { useState, useEffect, useRef } from 'react'
import type { Collection, Language } from './navigation'
import { local, root, note, learnerId } from './net'
import './collections.css'
type Pair = [string, string]
type Edition = { article: string; activity: string; level: string }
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
  word: Pair
  source: Pair
  lesson: string
  published: boolean
  metadata: string[]
  audio: string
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
      i.name[l] +
      ' · ' +
      i.name[1 - l],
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
      {['paprikas', 'kaposzta', 'gulyas'].includes(entry.id) && (
        <p className="muted">
          {hu
            ? 'Tiszta hőmérővel ellenőrizd, hogy a hús közepe legalább 30 másodpercen át eléri-e a 75 °C-ot.'
            : 'Use a clean food probe to check that the centre of the meat reaches 75 °C for at least 30 seconds.'}{' '}
          <a
            href="https://www.gov.uk/food-hygiene-businesses/cooking"
            target="_blank"
            rel="noreferrer"
          >
            GOV.UK ↗
          </a>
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

function Reading({
  entry: t,
  lang,
  reading,
  change,
  pid,
  notes,
  update,
}: {
  entry: Topic
  lang: Language
  reading: Language
  change: (v: Language) => void
  pid: string
  notes: Record<string, string>
  update: (tag: string, v: string) => Promise<void>
}) {
  const hu = lang === 'hu',
    l = hu ? 1 : 0,
    text = t[reading],
    m = t.metadata
  const [shown, reveal] = useState(false),
    [voice, select] = useState('anna'),
    [problem, fail] = useState(false),
    [message, msg] = useState(''),
    [draft, write] = useState<string>(),
    [playing, mark] = useState('')
  const tag = 'topic.' + t.id,
    article = useRef<HTMLAudioElement | null>(null)
  function stop() {
    article.current?.pause()
    article.current = null
    mark('')
  }
  useEffect(
    () => () => {
      article.current?.pause()
    },
    [],
  )
  function listen(part: string) {
    const was = playing
    stop()
    if (was === part) {
      stop()
      return
    }
    fail(false)
    const audio = new Audio(
      root + '/topics/' + t.id + '/clip/' + voice + '?part=' + part,
    )
    article.current = audio
    audio.onended = stop
    mark(part)
    audio.play().catch(() => {
      if (article.current !== audio) return
      fail(true)
      stop()
    })
  }
  async function keep(key: string, v: string) {
    try {
      await update(key, v)
      msg(hu ? 'Elmentve' : 'Saved locally')
    } catch {
      msg(hu ? 'A mentés nem sikerült' : 'Could not save')
    }
  }
  return (
    <article className="panel reading">
      <div className="task-line">
        <div className="kicker">{t.label[l]}</div>
        <div
          className="languages"
          role="group"
          aria-label={hu ? 'Olvasmány nyelve' : 'Reading edition'}
        >
          {(['en', 'hu'] as const).map((k) => (
            <button
              key={k}
              aria-pressed={reading === k}
              onClick={() => change(k)}
            >
              {k.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <h2 lang="hu">{t.name}</h2>
      {t.collection === 'history' && (
        <div className="meta">{m.join(' · ')}</div>
      )}
      {t.collection === 'arts' && (
        <div className="meta">
          {m
            .slice(1, 5)
            .map((x) => (hu ? tags[x] || x : x))
            .join(' · ')}
        </div>
      )}
      {t.collection === 'culture' && m.length > 0 && (
        <div className="meta">{m[l]}</div>
      )}
      {m[5] && <div className="caution">{m[5]}</div>}
      <p lang={reading}>{text.article}</p>
      <div className="vocabulary">
        <div>
          <span>{hu ? 'Kulcsszó' : 'Key word'}</span>
          <strong lang="hu">{t.word[0]}</strong>
          {shown && (
            <span lang="en" role="status">
              {t.word[1]}
            </span>
          )}
        </div>
        <button
          className="text-button"
          onClick={() => reveal(!shown)}
          aria-expanded={shown}
        >
          {shown
            ? hu
              ? 'Elrejtés'
              : 'Hide meaning'
            : hu
              ? 'Angolul'
              : 'Show meaning'}
        </button>
      </div>
      <div className="reading-extra">
        {m[6] && <p>{m[6]}</p>}
        <div className="phrase">
          <strong lang="hu">{t.audio}</strong>
          <div className="links">
            <button onClick={() => listen('phrase')}>
              {playing === 'phrase'
                ? hu
                  ? 'Leállítás'
                  : 'Stop'
                : hu
                  ? '▶ Meghallgatás'
                  : '▶ Listen'}
            </button>
            <button onClick={() => listen('reading')}>
              {playing === 'reading'
                ? hu
                  ? 'Leállítás'
                  : 'Stop'
                : hu
                  ? '▶ Magyar szöveg'
                  : '▶ Hungarian article'}
            </button>
            {t.recipe && (
              <button onClick={() => listen('method')}>
                {playing === 'method'
                  ? hu
                    ? 'Leállítás'
                    : 'Stop'
                  : hu
                    ? '▶ Elkészítés'
                    : '▶ Method in Hungarian'}
              </button>
            )}
            <select
              aria-label={hu ? 'Hang' : 'Voice'}
              value={voice}
              onChange={(e) => {
                stop()
                select(e.target.value)
              }}
            >
              <option value="anna">Anna</option>
              <option value="imre">Imre</option>
            </select>
            {pid && (
              <button onClick={() => keep('word.' + t.id, t.audio)}>
                {hu ? 'Mentés' : 'Save expression'}
              </button>
            )}
          </div>
        </div>
        {problem && (
          <small role="alert">
            {hu ? 'A hang nem érhető el.' : 'Audio unavailable.'}
          </small>
        )}
        <div className="together">
          <h3>{hu ? 'Próbáljátok ki együtt!' : 'Try it together'}</h3>
          <p lang={reading}>{text.activity}</p>
          <a href={'#/lessons/' + t.lesson}>
            {hu ? 'Kapcsolódó lecke' : 'Related lesson'} →
          </a>
        </div>
        {t.collection === 'explore' && (
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://www.openstreetmap.org/?mlat=' +
              m[0] +
              '&mlon=' +
              m[1] +
              '#map=14/' +
              m[0] +
              '/' +
              m[1]
            }
          >
            {hu ? 'Térkép' : 'View on OpenStreetMap'} ↗
          </a>
        )}
        {t.recipe && <Cookbook entry={t} hu={hu} reading={reading} />}
        {pid ? (
          <details>
            <summary>
              {hu ? 'Saját jegyzet' : 'Private note'}
              {notes[tag] ? ' ✓' : ''}
            </summary>
            <textarea
              aria-label={hu ? 'Jegyzet' : 'Note'}
              value={draft ?? notes[tag] ?? ''}
              rows={3}
              maxLength={2400}
              onChange={(e) => write(e.target.value)}
            />
            <button
              className="text-button"
              onClick={() => keep(tag, draft ?? notes[tag] ?? '')}
            >
              {hu ? 'Mentés' : 'Save note'}
            </button>
          </details>
        ) : (
          <a href="#/lessons">
            {hu
              ? 'Válassz profilt a jegyzeteléshez'
              : 'Choose a learner to save notes'}{' '}
            →
          </a>
        )}
        {message && <small role="status">{message}</small>}
      </div>
      <footer>
        <span>
          {text.level} ·{' '}
          {t.published
            ? hu
              ? 'Ellenőrzött'
              : 'Reviewed'
            : hu
              ? 'Vázlat'
              : 'Draft'}
        </span>
        <a href={t.source[1]} rel="noopener noreferrer" target="_blank">
          {t.source[0]} ↗
        </a>
      </footer>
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
    l = hu ? 1 : 0
  const [all, set] = useState<Topic[]>([]),
    [filters, filter] = useState<Record<string, string>>({}),
    [q, query] = useState(''),
    [reading, choose] = useState<Language>(() =>
      sessionStorage.getItem('edition') === 'hu' ? 'hu' : 'en',
    ),
    [error, fail] = useState(false)
  const pid = learnerId(),
    [notes, replace] = useState<Record<string, string>>({})
  const [resume, setResume] = useState(''),
    key = 'pos.' + collection + '.' + reading
  useEffect(() => {
    let alive = true
    local<Topic[]>('/topics')
      .then((d) => {
        if (alive) set(d.filter((t) => t.collection === collection))
      })
      .catch(() => fail(true))
    if (pid)
      local<Notes>('/today/' + pid)
        .then((d) => {
          if (alive) {
            replace(d.notes)
            if (!item) setResume(d.notes[key] || '')
          }
        })
        .catch(() => {})
    return () => {
      alive = false
    }
  }, [collection, pid])
  async function update(k: string, v: string) {
    if (pid) {
      await note(pid, k, v)
      replace((old) => ({ ...old, [k]: v }))
    }
  }
  useEffect(() => {
    if (pid && item && all.some((t) => t.id === item))
      void update(key, item).catch(() => {})
  }, [item, all, pid, key])
  function change(v: Language) {
    sessionStorage.setItem('edition', v)
    choose(v)
    if (!item) setResume(notes['pos.' + collection + '.' + v] || '')
  }
  const art = collection === 'arts',
    food = collection === 'cuisine'
  const labels = art
    ? hu
      ? ['Műfaj', 'Hangulat', 'Korszak', 'Tempó', 'Szint']
      : ['Genre', 'Mood', 'Period', 'Pace', 'Level']
    : food
      ? hu
        ? ['Fogás', 'Alkalom', 'Idő']
        : ['Course', 'Occasion', 'Time']
      : collection === 'culture'
        ? [hu ? 'Időszak' : 'Season']
        : []
  function values(t: Topic) {
    return art
      ? t.metadata.slice(0, 5)
      : food
        ? [
            t.label[0],
            t.recipe?.occasion[0] || '',
            String(t.recipe?.minutes || 0),
          ]
        : [t.metadata[0] || '']
  }
  const list = all.filter(
    (t) =>
      fold(
        [
          t.name,
          t.label.join(' '),
          t.word.join(' '),
          t[reading].article,
          ...(t.recipe?.ingredients || []).map((i) => i.name.join(' ')),
        ].join(' '),
      ).includes(fold(q.trim())) &&
      Object.entries(filters).every(
        ([i, v]) => !v || values(t)[Number(i)] === v,
      ),
  )
  const chosen = list.find((t) => t.id === (item || resume)) || list[0]
  if (error)
    return (
      <p role="alert">
        {hu ? 'Nem érhetők el a témák.' : 'Topics unavailable.'}{' '}
        <button onClick={() => location.reload()}>
          {hu ? 'Újra' : 'Retry'}
        </button>
      </p>
    )
  if (!all.length) return <p role="status">…</p>
  return (
    <>
      <div className="library-filter">
        <input
          type="search"
          aria-label={hu ? 'Keresés' : 'Search topics'}
          value={q}
          onChange={(e) => query(e.target.value)}
          placeholder={
            food
              ? hu
                ? 'Étel vagy hozzávaló'
                : 'Dish or ingredient'
              : hu
                ? 'Keresés'
                : 'Search topics'
          }
        />
        {labels.map((title, i) => (
          <select
            key={i}
            aria-label={title}
            value={filters[i] || ''}
            onChange={(e) => filter({ ...filters, [i]: e.target.value })}
          >
            <option value="">{title}</option>
            {[...new Set(all.map((t) => values(t)[i]).filter(Boolean))].map(
              (v) => {
                const t = all.find((t) => values(t)[i] === v)!
                return (
                  <option value={v} key={v}>
                    {art
                      ? hu
                        ? tags[v] || v
                        : v
                      : food
                        ? i === 0
                          ? t.label[l]
                          : i === 1
                            ? t.recipe?.occasion[l]
                            : v + (hu ? ' perc' : ' min')
                        : t.metadata[l]}
                  </option>
                )
              },
            )}
          </select>
        ))}
        {(q || Object.values(filters).some(Boolean)) && (
          <button
            onClick={() => {
              query('')
              filter({})
            }}
          >
            {hu ? 'Alaphelyzet' : 'Reset'}
          </button>
        )}
      </div>
      {chosen ? (
        <div className="guide">
          <nav className="topics" aria-label={hu ? 'Témák' : 'Topics'}>
            {list.map((t) => (
              <a
                href={'#/' + collection + '/' + t.id}
                key={t.id}
                aria-current={t === chosen ? 'true' : undefined}
              >
                <small>{t.label[l]}</small>
                <strong lang="hu">{t.name}</strong>
              </a>
            ))}
          </nav>
          <Reading
            key={chosen.id}
            entry={chosen}
            lang={lang}
            reading={reading}
            change={change}
            pid={pid}
            notes={notes}
            update={update}
          />
        </div>
      ) : (
        <p role="status">{hu ? 'Nincs találat.' : 'No matches.'}</p>
      )}
    </>
  )
}
