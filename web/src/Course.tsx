import { flushSync } from 'react-dom'
import { Reference } from './Reference'
import { useEffect, useRef, useState } from 'react'
import { local, root, uid, learnerId, note } from './net'
import type { Language } from './navigation'
import './course.css'
type Pair = [string, string]
type Info = {
  units: Pair[]
  lessons: Record<string, { title: Pair; prerequisite: string | null }>
}
type Step = {
  route: string
  step: number
  turn: number
  revision: number
  total: number
  done: boolean
  passed: boolean
  score: number[]
  unscored: boolean
  token: string
  first: number
  kind: string
  domain: string
  choices: string[]
  listen: boolean
  voice: string
  available: boolean
  prelude: boolean
  plays: number
  replaceable: boolean
  script?: string
  canHint: boolean
  hint?: Pair
  prompt: Pair
  example?: string
  correct?: boolean
  feedback?: Pair
  model: string
  note: Pair
  activity: Pair
  ending: string
  gloss: string
}
type Today = {
  date: string
  progress: Record<string, Step>
  results: Record<string, { score: number[]; passed: boolean }>
  checks: Record<string, { eligible: boolean; b: boolean; transfer: boolean }>
  skills: { lesson: string; domain: string; due: string; days: number }[]
  counts: { domain: string; total: number; unaided: number; helped: number }[]
  notes: Record<string, string>
  cards: Record<string, string>
}
const domain = (key: string, hu: boolean) =>
  ({
    listening: hu ? 'Hallásértés' : 'Listening',
    spelling: hu ? 'Helyesírás' : 'Spelling',
    writing: hu ? 'Írás' : 'Writing',
  })[key] || key
type Profile = { id: string; name: string }
export function Course({ lang, item }: { lang: Language; item?: string }) {
  const hu = lang === 'hu',
    l = hu ? 1 : 0
  const [info, setInfo] = useState<Info>(),
    [profiles, setProfiles] = useState<Profile[]>([]),
    [pid, setPid] = useState(learnerId),
    [name, setName] = useState(''),
    [today, setToday] = useState<Today>(),
    [failure, setFailure] = useState(false)
  const [busy, setBusy] = useState(false)
  function select(id: string) {
    setToday(undefined)
    setPid(id)
    sessionStorage.setItem('magyarul.course', id)
  }
  useEffect(() => {
    let alive = true
    Promise.all([local<Info>('/course'), local<Profile[]>('/profiles')])
      .then(([c, ps]) => {
        if (alive) {
          setInfo(c)
          setProfiles(ps)
          if (!ps.some((p) => p.id === learnerId())) select('')
        }
      })
      .catch(() => setFailure(true))
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    if (!pid) return
    let alive = true
    local<Today>('/today/' + pid)
      .then((r) => {
        if (alive) setToday(r)
      })
      .catch(() => {
        if (alive) select('')
      })
    return () => {
      alive = false
    }
  }, [pid, item])
  async function create() {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      const p = await local<Profile>('/profiles', { name })
      setProfiles([...profiles, p])
      select(p.id)
      setName('')
      setFailure(false)
    } catch {
      setFailure(true)
    } finally {
      setBusy(false)
    }
  }
  const nav = (
    <nav className="shelf-nav">
      {[
        ['', hu ? 'Tanfolyam' : 'Course'],
        ['progress', hu ? 'Haladás' : 'Progress'],
        ['reference', hu ? 'Kisokos' : 'Reference'],
        ['placement', hu ? 'Szintfelmérő' : 'Placement'],
      ].map(([id, title]) => (
        <a
          key={id}
          href={'#/lessons' + (id ? '/' + id : '')}
          aria-current={(item || '') === id ? 'page' : undefined}
        >
          {title}
        </a>
      ))}
    </nav>
  )
  if (failure)
    return (
      <div role="alert">
        {hu ? 'Nem sikerült betölteni.' : 'Could not load your course.'}{' '}
        <button onClick={() => location.reload()}>
          {hu ? 'Újra' : 'Retry'}
        </button>
      </div>
    )
  if (item === 'reference')
    return (
      <section className="course">
        {nav}
        <Reference lang={lang} />
      </section>
    )
  if (!info) return <p role="status">…</p>
  const profile = (
    <div className="profile-line">
      <label>
        {hu ? 'Tanuló' : 'Learner'}{' '}
        <select
          disabled={busy}
          value={pid}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">
            {hu
              ? 'Válassz vagy hozz létre profilt'
              : 'Choose or create a profile'}
          </option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {!pid && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <input
            aria-label={hu ? 'Új név' : 'New learner name'}
            placeholder={hu ? 'Keresztnév' : 'First name'}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={!name.trim() || busy} className="action">
            {hu ? 'Profil létrehozása' : 'Create profile'}
          </button>
        </form>
      )}
    </div>
  )
  const current = Object.values(today?.progress || {}).find((s) => !s.done)
  const due = [
    ...new Set(
      today?.skills.filter((s) => s.due <= today.date).map((s) => s.lesson),
    ),
  ]
  const dueCards = Object.entries(today?.cards || {}).filter(
    ([, d]) => d <= (today?.date || ''),
  )
  const dueCount = due.length + dueCards.length
  async function recall(tag: string, due: string, recalled: boolean) {
    try {
      setBusy(true)
      await local('/recall/' + pid, { tag, due, recalled })
      const data = await local<Today>('/today/' + pid)
      if (pid === learnerId()) setToday(data)
    } catch {
      setFailure(true)
    } finally {
      setBusy(false)
    }
  }
  const label = (id: string) =>
    info.lessons[id.replace(/^review-/, '')]?.title[l] ||
    (id === 'placement'
      ? hu
        ? 'Szintfelmérő'
        : 'Placement'
      : (hu ? 'Felmérő' : 'Unit check') +
        ' · ' +
        id.split('-').slice(1).join(' ').toUpperCase())
  const go = (id: string, text?: string) => (
    <a key={id} href={'#/lessons/' + id}>
      {text || label(id)}
    </a>
  )
  return (
    <section className="course">
      {nav}
      {profile}
      {!pid && item && (
        <div className="panel">
          <h2>{label(item)}</h2>
          <p>
            {hu
              ? 'Válassz profilt a folytatáshoz. A haladásodat ezen a gépen mentjük.'
              : 'Choose a learner above to begin. Your place and answers will be saved on this computer.'}
          </p>
        </div>
      )}
      {pid && item && item !== 'progress' && (
        <Exercise
          lang={lang}
          pid={pid}
          route={item}
          key={pid + item}
          title={label(item)}
        />
      )}
      {item === 'progress' && today && (
        <div className="progress-view">
          <h2>{hu ? 'Mai ismétlés' : 'Today’s review'}</h2>
          <div className="links">
            {due.map((id) => go('review-' + id))}
            {!dueCount && (
              <p>{hu ? 'Ma nincs esedékes feladat.' : 'Nothing due today.'}</p>
            )}
          </div>
          {dueCards.map(([tag, when]) => (
            <details className="panel recall" key={tag}>
              <summary>
                {hu
                  ? 'Idézd fel a mentett kifejezést!'
                  : 'Recall your saved expression'}{' '}
                · {today.notes[tag].slice(0, 2)}…
              </summary>
              <blockquote lang="hu">{today.notes[tag]}</blockquote>
              <div className="links">
                <button
                  disabled={busy}
                  onClick={() => recall(tag, when, false)}
                >
                  {hu ? 'Holnap újra' : 'Again tomorrow'}
                </button>
                <button disabled={busy} onClick={() => recall(tag, when, true)}>
                  {hu ? 'Emlékeztem rá' : 'I remembered'}
                </button>
              </div>
            </details>
          ))}
          <div className="counts">
            {today.counts.map((c) => (
              <section key={c.domain} className="panel">
                <h3>{domain(c.domain, hu)}</h3>
                <strong>
                  {c.unaided} / {c.total}
                </strong>
                <p>
                  {hu
                    ? 'Elsőre, segítség nélkül / összes próbálkozás'
                    : 'Unaided first answers / all attempts'}
                </p>
                <p>
                  {hu ? 'Segítséggel' : 'With help'} · {c.helped}
                </p>
              </section>
            ))}
          </div>
          <h3>{hu ? 'Következő ismétlés' : 'Next reviews'}</h3>
          {today.skills.map((s) => (
            <div className="skill" key={s.lesson + s.domain}>
              {go('review-' + s.lesson)}{' '}
              <span>
                {domain(s.domain, hu)} · {s.days}{' '}
                {hu ? 'önálló nap' : 'independent days'}
              </span>
              <time>{s.due}</time>
            </div>
          ))}
          <h3>{hu ? 'Feljegyzések' : 'Notebook'}</h3>
          {Object.entries(today.notes)
            .filter(([k]) => !k.startsWith('pos.'))
            .map(([k, v]) => (
              <div key={k} className="skill">
                <span>{v}</span>
                {today.cards[k] && <time>{today.cards[k]}</time>}
                <button
                  className="text-button"
                  onClick={async () => {
                    await note(pid, k, '')
                    setToday(await local<Today>('/today/' + pid))
                  }}
                >
                  {hu ? 'Törlés' : 'Remove'}
                </button>
              </div>
            ))}
          <h3>{hu ? 'Saját adatok' : 'Your data'}</h3>
          <button
            className="text-button"
            onClick={async () => {
              try {
                const data = await local('/me/export/' + pid, {})
                const url = URL.createObjectURL(
                  new Blob([JSON.stringify(data, null, 2)], {
                    type: 'application/json',
                  }),
                )
                const a = document.createElement('a')
                a.href = url
                a.download = 'magyarul.json'
                a.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
              } catch {
                setFailure(true)
              }
            }}
          >
            {hu ? 'Adatok letöltése' : 'Export my data'}
          </button>
        </div>
      )}
      {!item && (
        <>
          {today && (current || dueCount > 0) && (
            <div className="today">
              <div className="kicker">{hu ? 'Ma' : 'Today'}</div>
              {current &&
                go(
                  current.route,
                  (hu ? 'Folytatás · ' : 'Resume · ') + label(current.route),
                )}{' '}
              {dueCount > 0 &&
                go(
                  'progress',
                  String(dueCount) + (hu ? ' ismétlés' : ' due for review'),
                )}
            </div>
          )}
          <p className="pilot-note">
            {hu
              ? 'Próbaváltozat · A feladatok és a gépi hangok ellenőrzés alatt állnak.'
              : 'Pilot course · Exercises and synthetic voices are awaiting review.'}
          </p>
          <div className="unit-grid">
            {info.units.map((title, i) => {
              const u = String(i + 1),
                list = Object.keys(info.lessons)
                  .filter((k) => k.startsWith(u + '-'))
                  .sort(),
                check = today?.checks[u],
                a = 'check-' + u + '-a',
                b = 'check-' + u + '-b',
                result = today?.results[b] || today?.results[a]
              if (!list.length) return null
              return (
                <section key={u} className="unit panel">
                  <div className="kicker">
                    {hu ? 'Egység' : 'Unit'} {u} ·{' '}
                    {list.filter((k) => today?.progress[k]?.done).length}/
                    {list.length}
                  </div>
                  <h2>{title[l]}</h2>
                  {list.map((k) => (
                    <a className="lesson-row" key={k} href={'#/lessons/' + k}>
                      <span>
                        {label(k)}
                        <small lang={hu ? 'en' : 'hu'}>
                          {info.lessons[k].title[1 - l]}
                        </small>
                      </span>
                      <span>
                        {today?.progress[k]?.done
                          ? '✓'
                          : today?.progress[k]
                            ? today.progress[k].step +
                              '/' +
                              today.progress[k].total
                            : '→'}
                      </span>
                    </a>
                  ))}
                  {check && (
                    <details className="checks">
                      <summary>
                        {hu ? 'Tudáspróba' : 'Unit check'}{' '}
                        {result
                          ? result.passed
                            ? ' ✓'
                            : ' · ' + result.score.join(' / ')
                          : check.eligible
                            ? ' · ' + (hu ? 'Ajánlott' : 'Suggested')
                            : ''}
                      </summary>
                      <p>
                        {hu
                          ? 'Négy lecke és készségenként két önálló nap után javasoljuk. Legalább 10/12 pont kell, részenként legalább 3/4.'
                          : 'Suggested after four lessons and two independent days in each skill. Aim for 10/12 overall and 3/4 in each area.'}
                      </p>
                      {go(
                        a,
                        (hu ? 'A feladatsor' : 'Form A') +
                          (today?.progress[a]?.done
                            ? hu
                              ? ' · gyakorlás'
                              : ' · practice'
                            : ''),
                      )}
                      {today?.progress[a]?.done &&
                        !today?.results[a] &&
                        !check.b &&
                        !today?.progress[b] && (
                          <p>
                            {hu
                              ? 'Gyakorolj ebben az egységben a B feladatsor előtt!'
                              : 'Complete one unaided exercise in this unit to open form B.'}
                          </p>
                        )}
                      {(check.b || today?.progress[b]) &&
                        go(
                          b,
                          (hu ? 'B feladatsor' : 'Form B') +
                            (today?.progress[b]?.done
                              ? hu
                                ? ' · gyakorlás'
                                : ' · practice'
                              : ''),
                        )}
                      {today?.results[a] &&
                        !today.results[a].passed &&
                        !check.b &&
                        !today.results[b] && (
                          <p>
                            {hu
                              ? 'Gyakorold még ezt a készséget'
                              : 'Before form B practise'}{' '}
                            ·{' '}
                            {domain(
                              ['listening', 'spelling', 'writing'][
                                today.results[a].score.indexOf(
                                  Math.min(...today.results[a].score),
                                )
                              ],
                              hu,
                            )}
                          </p>
                        )}
                      {check.transfer &&
                        go(
                          'transfer-' + u,
                          hu ? 'Egy hét múlva' : 'One-week check',
                        )}
                    </details>
                  )}
                </section>
              )
            })}
          </div>
          <a href="#/lessons/greetings" className="lesson-link">
            <img src="/folk.svg" alt="" width="100" height="80" />
            <div>
              <h2>{hu ? 'Hétköznapi köszönések' : 'Everyday greetings'}</h2>
              <p>{hu ? '5 szókártya' : '5 flashcards'}</p>
            </div>
            <span>→</span>
          </a>
        </>
      )}
    </section>
  )
}
function Exercise({
  pid,
  lang,
  route,
  title,
}: {
  pid: string
  lang: Language
  route: string
  title: string
}) {
  const hu = lang === 'hu',
    l = hu ? 1 : 0
  const [s, set] = useState<Step>(),
    [answer, write] = useState(''),
    [err, fail] = useState(''),
    [working, lock] = useState(false),
    [voice, speaker] = useState('anna'),
    [saved, save] = useState(false)
  const pending = useRef<Record<string, unknown> | null>(null),
    input = useRef<HTMLInputElement>(null),
    audio = useRef<HTMLAudioElement | null>(null),
    alive = useRef(true)
  const exam = route.startsWith('check-'),
    placement = route === 'placement'
  function stop() {
    const a = audio.current
    if (a) {
      a.pause()
      URL.revokeObjectURL(a.src)
      audio.current = null
    }
  }
  async function start(repeat = false) {
    lock(true)
    fail('')
    pending.current = null
    stop()
    try {
      const d = await local<Step>('/lesson/' + pid, { route, repeat })
      if (alive.current) {
        set(d)
        speaker(d.voice)
        write('')
      }
    } catch {
      fail('start')
    } finally {
      lock(false)
    }
  }
  useEffect(() => {
    alive.current = true
    void start()
    return () => {
      alive.current = false
      stop()
    }
  }, [])
  async function act(op: string) {
    if (!s || working) return
    stop()
    lock(true)
    fail('')
    const data = pending.current || {
      id: uid(),
      token: s.token,
      revision: s.revision,
      step: s.step,
      turn: s.turn,
      op,
      answer,
    }
    pending.current = data
    try {
      const d = await local<Step>('/attempts/' + pid, data)
      if (!alive.current) return
      pending.current = null
      set(d)
      if (d.step !== s.step || data.op === 'flag') {
        write('')
        speaker(d.voice)
      }
    } catch (e) {
      fail(e instanceof Error && e.message === '409' ? 'stale' : 'resend')
    } finally {
      lock(false)
    }
  }
  async function play(s: Step, slow: boolean, part = 'main') {
    stop()
    fail('')
    lock(true)
    try {
      const r = await fetch(root + '/listen/' + pid, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: s.token,
          step: s.step,
          voice: part === 'lead' ? 'imre' : voice,
          part,
        }),
      })
      if (!r.ok) throw Error()
      const b = await r.blob()
      if (!alive.current) return
      set({ ...s, plays: Number(r.headers.get('X-Plays')) })
      const a = new Audio(URL.createObjectURL(b))
      audio.current = a
      a.playbackRate = slow ? 0.85 : 1
      a.preservesPitch = true
      a.onended = stop
      await a.play()
    } catch {
      fail('audio')
    } finally {
      lock(false)
    }
  }
  async function example(index: number) {
    stop()
    fail('')
    const player = new Audio(root + '/reference/bakery-' + index + '/' + voice)
    audio.current = player
    player.onended = stop
    try {
      await player.play()
    } catch {
      if (player === audio.current) fail('audio')
    }
  }
  function accent(c: string) {
    const e = input.current
    if (!e) return
    const i = e.selectionStart ?? answer.length
    const next = answer.slice(0, i) + c + answer.slice(e.selectionEnd ?? i)
    if (next.length > 350) return
    flushSync(() => write(next))
    e.focus()
    e.setSelectionRange(i + 1, i + 1)
  }
  const problems: Record<string, Pair> = {
    audio: [
      'Audio unavailable. You can reveal the transcript for practice.',
      'A hang nem érhető el. Gyakorláshoz megnyithatod a szöveget.',
    ],
    start: [
      'Could not open this activity.',
      'Nem sikerült megnyitni a feladatot.',
    ],
    resend: [
      'Save unconfirmed. Reconnect and resend the same answer.',
      'A mentés bizonytalan. Kapcsolódj újra, majd küldd el megint!',
    ],
    stale: [
      'This step changed. Reload the saved activity.',
      'A feladat megváltozott. Töltsd be újra!',
    ],
  }
  const error = err && (
    <p role="alert">
      {problems[err][l]}{' '}
      {err !== 'audio' && (
        <button
          className="text-button"
          disabled={working}
          onClick={() => (err === 'resend' ? act('submit') : start())}
        >
          {hu ? 'Újra' : 'Retry'}
        </button>
      )}
    </p>
  )
  if (!s) return <>{error}</>
  const blocked = working || !!pending.current
  const feedback = s.feedback && (
    <div className={s.correct ? 'positive' : 'fix'} role="status">
      <strong>
        {s.correct
          ? hu
            ? 'Helyes'
            : 'Correct'
          : hu
            ? 'Próbáld újra'
            : 'Try again'}
      </strong>{' '}
      {s.correct ? s.example : s.feedback[l]}
    </div>
  )
  if (s.done)
    return (
      <article className="panel task">
        <div className="kicker">
          {hu ? 'Elmentve' : 'Saved'} · {title}
        </div>
        <h2>
          {placement
            ? hu
              ? 'Javasolt kezdés'
              : 'Suggested start'
            : exam && !s.unscored
              ? s.passed
                ? hu
                  ? 'Sikerült!'
                  : 'Passed'
                : hu
                  ? 'Gyakorolj tovább!'
                  : 'More practice'
              : hu
                ? 'Készen vagy!'
                : 'Complete'}
        </h2>
        {route.startsWith('transfer-') && feedback}
        {placement ? (
          <a
            className="text-button"
            href={'#/lessons/' + Math.min(6, 1 + s.first) + '-1'}
          >
            {hu ? 'Egység' : 'Unit'} {Math.min(6, 1 + s.first)} →
          </a>
        ) : (
          <p>
            {hu ? 'Önállóan, elsőre' : 'Unaided first answers'} · {s.first}/
            {s.total}
          </p>
        )}
        {exam && (
          <p>
            {s.unscored
              ? hu
                ? 'Pontozás nélküli gyakorlás'
                : 'Unscored practice'
              : ['listening', 'spelling', 'writing']
                  .map((k, i) => domain(k, hu) + ' ' + s.score[i] + '/4')
                  .join(' · ')}
          </p>
        )}
        {s.model && (
          <>
            <blockquote lang="hu">{s.model}</blockquote>
            <p>{s.note[l]}</p>
            <strong lang="hu">{s.ending}</strong>
            <p>{s.activity[l]}</p>
            <div className="links">
              <button
                onClick={async () => {
                  await note(pid, 'word.' + route, s.model)
                  save(true)
                }}
              >
                {saved ? '✓' : hu ? 'Kifejezés mentése' : 'Save expression'}
              </button>
              {route === '2-1' && (
                <a href="#/cuisine/pogacsa">Sajtos pogácsa ↗</a>
              )}
            </div>
          </>
        )}
        <div className="links">
          <a className="action" href="#/lessons">
            {hu ? 'Vissza a leckékhez' : 'Back to lessons'}
          </a>
          <button
            onClick={() => {
              save(false)
              void start(true)
            }}
          >
            {hu ? 'Újabb gyakorlás' : 'Practise again'}
          </button>
        </div>
        {error}
      </article>
    )
  const needsPlay = exam && s.listen && !s.unscored && !s.plays
  const limit = exam && !s.unscored && s.plays >= 2
  return (
    <article className="panel task">
      <div className="task-line">
        <span className="kicker">
          {title} · {domain(s.domain, hu)}
        </span>
        <strong>
          {s.step + 1} / {s.total}
        </strong>
      </div>
      <progress value={s.step} max={s.total} />
      {feedback}
      {error}
      {exam && (
        <small>
          {s.unscored
            ? hu
              ? 'Gyakorlás'
              : 'Practice'
            : hu
              ? 'Próbafeladat · A szöveg megnyitása megszünteti a pontozást.'
              : 'Pilot check · Revealing the transcript switches this sitting to practice.'}
        </small>
      )}
      <h2>{s.prompt[l]}</h2>
      {s.listen && (
        <div className="links clip">
          {s.prelude && (
            <button disabled={blocked} onClick={() => play(s, false, 'lead')}>
              {hu ? 'Első beszélő' : 'First speaker'}
            </button>
          )}
          <button
            className="play"
            disabled={blocked || limit}
            onClick={() => play(s, false)}
          >
            ▶ {hu ? 'Lejátszás' : 'Listen'}
          </button>
          <button disabled={blocked || limit} onClick={() => play(s, true)}>
            {hu ? 'Lassan' : 'Slow replay'}
          </button>
          {exam && !s.unscored ? (
            <span>{s.plays} / 2</span>
          ) : (
            <select
              aria-label={hu ? 'Hang' : 'Voice'}
              value={voice}
              onChange={(e) => speaker(e.target.value)}
            >
              <option value="anna">Anna</option>
              <option value="imre">Imre</option>
            </select>
          )}
        </div>
      )}
      {route === '2-1' && s.kind === 'meaning' && (
        <div className="links">
          {['Egy pogácsa', 'Két pogácsa', 'Sajtos'].map((value, i) => (
            <button key={value} onClick={() => example(i)} lang="hu">
              ▶ {value}
            </button>
          ))}
          <p>
            {hu
              ? 'Számnév után egyes szám áll. A sajtos elején s hangot hallasz.'
              : 'After a number, keep the noun singular. Listen for the sh sound at the start of sajtos.'}
          </p>
        </div>
      )}
      {s.script && <blockquote lang="hu">{s.script}</blockquote>}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (answer.trim() && !blocked && !needsPlay) void act('submit')
        }}
      >
        {s.choices.length ? (
          <div className="answers">
            {s.choices.map((c) => (
              <button
                type="button"
                key={c}
                disabled={blocked}
                aria-pressed={answer === c}
                onClick={() => write(c)}
              >
                {c}
              </button>
            ))}
          </div>
        ) : (
          <>
            <input
              lang="hu"
              autoComplete="off"
              spellCheck={false}
              aria-label={hu ? 'Válasz' : 'Your answer'}
              disabled={blocked}
              ref={input}
              maxLength={350}
              value={answer}
              onChange={(e) => write(e.target.value)}
              placeholder={hu ? 'Írj magyarul…' : 'Write in Hungarian…'}
            />
            <div className="accents">
              {Array.from('áéíóöőúüű').map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={blocked}
                  onClick={(e) => accent(e.shiftKey ? c.toUpperCase() : c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </>
        )}
        {s.hint && <p>{s.hint[l]}</p>}
        {s.example && s.correct === undefined && <p lang="hu">{s.example}</p>}
        <div className="links">
          <button
            className="action"
            disabled={blocked || needsPlay || !answer.trim()}
          >
            {hu ? 'Ellenőrzés' : exam ? 'Submit answer' : 'Check answer'}
          </button>
          {s.canHint && (
            <button
              type="button"
              disabled={blocked}
              onClick={() => act('hint')}
            >
              {hu ? 'Segítség' : 'Hint'}
            </button>
          )}
          {s.listen && (
            <button
              type="button"
              disabled={blocked}
              onClick={() => act('script')}
            >
              {hu ? 'Szöveg' : 'Transcript'}
            </button>
          )}
          {s.correct === false && !exam && !placement && (
            <button
              type="button"
              disabled={blocked}
              onClick={() => act('solution')}
            >
              {hu ? 'Mutass egy példát' : 'Show an example'}
            </button>
          )}
          {s.replaceable && (
            <button
              type="button"
              disabled={blocked}
              onClick={() => act('flag')}
            >
              {hu ? 'Jelzés és csere' : 'Flag and replace'}
            </button>
          )}
        </div>
      </form>
      <div className="task-line">
        <small>
          {s.turn && !pending.current
            ? hu
              ? 'Mentve ezen a gépen'
              : 'Saved locally'
            : ''}
        </small>
        <a
          className="text-button"
          target="_blank"
          rel="noopener"
          href="#/lessons/reference"
        >
          {hu ? 'Kisokos' : 'Reference'} ↗
        </a>
      </div>
    </article>
  )
}
