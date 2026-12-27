import { useEffect, useRef, useState } from 'react'
import type { Exchange, Settings } from './tutor'
import type { Language } from './navigation'

type Profile = { id: string; name: string; created: string }
type Session = { id: string; title: string; updated: string; revision: number }
type Saved = Session & { settings: Settings; exchanges: Exchange[] }
const root = '/api/v1/profiles'
const path = (id: string) => root + '/' + id + '/conversations'
const newId = () => crypto.randomUUID().replaceAll('-', '')

async function local<T>(
  url: string,
  method = 'GET',
  value?: unknown,
): Promise<T> {
  const r = await fetch(url, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    ...(value === undefined
      ? {}
      : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(value),
        }),
  })
  if (!r.ok) throw Error('storage')
  return (await r.json()) as T
}
export function useLearner() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [profile, setProfile] = useState('')
  const [sessions, setSessions] = useState<Session[]>([])
  const [session, setSession] = useState(newId)
  const [state, setState] = useState('')
  const [working, setWorking] = useState(false)
  const revision = useRef(0)
  const epoch = useRef(0)
  useEffect(() => {
    let alive = true
    local<Profile[]>(root)
      .then((p) => {
        if (alive) setProfiles(p)
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
      epoch.current++
    }
  }, [])
  function newSession() {
    epoch.current++
    setSession(newId())
    revision.current = 0
    setState('')
  }
  async function choose(id: string) {
    setWorking(true)
    newSession()
    setProfile(id)
    setSessions([])
    try {
      if (id) setSessions(await local<Session[]>(path(id)))
    } catch {
      setState('error')
    } finally {
      setWorking(false)
    }
  }
  async function create(name: string) {
    setWorking(true)
    try {
      const p = await local<Profile>(root, 'POST', { name })
      setProfiles((old) => [...old, p])
      await choose(p.id)
      return true
    } catch {
      setState('error')
      return false
    } finally {
      setWorking(false)
    }
  }
  async function load(id: string) {
    setWorking(true)
    try {
      const result = await local<Saved>(path(profile) + '/' + id)
      epoch.current++
      setSession(id)
      revision.current = result.revision
      setState('saved')
      return result
    } catch {
      setState('error')
      return undefined
    } finally {
      setWorking(false)
    }
  }
  async function save(settings: Settings, exchanges: Exchange[]) {
    if (!profile || !exchanges.length) return
    const ticket = epoch.current
    setState('saving')
    try {
      const result = await local<Session>(
        path(profile) + '/' + session,
        'PUT',
        { settings, exchanges, revision: revision.current },
      )
      if (ticket !== epoch.current) return
      revision.current = result.revision
      setSessions((old) => [result, ...old.filter((s) => s.id !== result.id)])
      setState('saved')
    } catch {
      if (ticket === epoch.current) setState('unsaved')
    }
  }
  async function saveGuest(
    target: string,
    name: string,
    settings: Settings,
    exchanges: Exchange[],
  ) {
    if (profile || !exchanges.length || (!target && !name.trim())) return false
    setWorking(true)
    try {
      if (!target) {
        const created = await local<Profile>(root, 'POST', {
          name: name.trim(),
        })
        setProfiles((old) => [...old, created])
        target = created.id
      }
      setProfile(target)
      setState('saving')
      const threads = await local<Session[]>(path(target))
      setSessions(threads)
      const result = await local<Session>(path(target) + '/' + session, 'PUT', {
        settings,
        exchanges,
        revision: 0,
      })
      revision.current = result.revision
      setSessions([result, ...threads.filter((s) => s.id !== result.id)])
      setState('saved')
      return true
    } catch {
      setState('unsaved')
      return false
    } finally {
      setWorking(false)
    }
  }
  async function removeProfile() {
    setWorking(true)
    try {
      await local(root + '/' + profile, 'DELETE')
      setProfiles((old) => old.filter((p) => p.id !== profile))
      await choose('')
      return true
    } catch {
      setState('error')
      return false
    } finally {
      setWorking(false)
    }
  }
  async function removeSession(id: string) {
    setWorking(true)
    try {
      await local(path(profile) + '/' + id, 'DELETE')
      setSessions((old) => old.filter((s) => s.id !== id))
      if (id === session) newSession()
      return true
    } catch {
      setState('error')
      return false
    } finally {
      setWorking(false)
    }
  }
  return {
    profiles,
    profile,
    sessions,
    session,
    state,
    working,
    choose,
    create,
    load,
    save,
    saveGuest,
    newSession,
    removeProfile,
    removeSession,
  }
}
export type Learner = ReturnType<typeof useLearner>

export function LearnerPanel({
  lang,
  learner: l,
  disabled,
  exchanges,
  settings,
  onSwitch,
  onLoad,
}: {
  lang: Language
  learner: Learner
  disabled: boolean
  exchanges: Exchange[]
  settings: Settings
  onSwitch: () => void
  onLoad: (saved: Saved) => void
}) {
  const hu = lang === 'hu'
  const [name, setName] = useState('')
  const [destination, chooseDestination] = useState('')
  const locked = disabled || l.working || l.state === 'saving'
  function discard() {
    return (
      (l.state !== 'unsaved' && (l.profile || !exchanges.length)) ||
      window.confirm(
        hu
          ? 'A nem mentett párbeszéd elvész. Folytatod?'
          : 'Discard the unsaved conversation? Download it first if needed.',
      )
    )
  }
  return (
    <details className="panel learner-panel">
      <summary>
        {hu ? 'Tanulói profil és előzmények' : 'Learner profile & history'}
        <span className="muted">
          {l.profile
            ? l.profiles.find((p) => p.id === l.profile)?.name
            : hu
              ? 'Vendég'
              : 'Guest'}
        </span>
      </summary>
      <div className="learner-body">
        <label className="tutor-setting">
          {hu ? 'Profil' : 'Profile'}
          <select
            aria-label={hu ? 'Profil' : 'Profile'}
            value={l.profile}
            disabled={locked}
            onChange={async (e) => {
              if (!discard()) return
              onSwitch()
              await l.choose(e.target.value)
            }}
          >
            <option value="">
              {hu ? 'Vendég (nincs mentés)' : 'Guest (no saving)'}
            </option>
            {l.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">
          {hu
            ? 'A profilok ezen a gépen tárolják a szöveges párbeszédeket. Aki belép, az összes profilt látja. Hangfelvételeket nem mentünk.'
            : 'Profiles save text conversations on this computer. Everyone with the household login can see all profiles. Audio recordings are not saved.'}
        </p>
        <div className="learner-create">
          <input
            aria-label={hu ? 'Új profil neve' : 'New profile name'}
            placeholder={hu ? 'Név' : 'Name'}
            maxLength={60}
            value={name}
            disabled={locked}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            type="button"
            className="action"
            disabled={locked || !name.trim()}
            onClick={async () => {
              if (!discard()) return
              if (await l.create(name.trim())) {
                onSwitch()
                setName('')
              }
            }}
          >
            {hu ? 'Profil létrehozása' : 'Create profile'}
          </button>
        </div>
        {!l.profile && exchanges.length > 0 && (
          <div className="history-actions">
            <label className="tutor-setting">
              {hu ? 'Mentés ide' : 'Save to'}
              <select
                disabled={locked}
                value={destination}
                onChange={(e) => chooseDestination(e.target.value)}
              >
                <option value="">
                  {hu ? 'Az új névvel' : 'New name entered above'}
                </option>
                {l.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="action"
              disabled={locked || (!destination && !name.trim())}
              onClick={async () => {
                if (await l.saveGuest(destination, name, settings, exchanges)) {
                  setName('')
                  chooseDestination('')
                }
              }}
            >
              {hu ? 'Beszélgetés mentése' : 'Save this chat'}
            </button>
          </div>
        )}
        {l.profile && (
          <>
            <div className="history-actions">
              <button
                type="button"
                className="text-button"
                disabled={locked || !exchanges.length}
                onClick={() => void l.save(settings, exchanges)}
              >
                {hu ? 'Mentés most' : 'Save now'}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={locked}
                onClick={async () => {
                  if (
                    window.confirm(
                      hu
                        ? 'Törlöd a profilt, az összes beszélgetést, jegyzetet és az elért eredményeket?'
                        : 'Delete this profile, all its conversations, notes and course progress?',
                    ) &&
                    (await l.removeProfile())
                  )
                    onSwitch()
                }}
              >
                {hu ? 'Profil törlése' : 'Delete profile'}
              </button>
            </div>
            <div role="status" className="muted">
              {l.state === 'saved'
                ? hu
                  ? 'Helyben mentve'
                  : 'Saved locally'
                : l.state === 'saving'
                  ? hu
                    ? 'Mentés…'
                    : 'Saving…'
                  : l.state === 'unsaved'
                    ? hu
                      ? 'A mentés sikertelen. Próbáld újra.'
                      : 'Save failed. Retry before leaving.'
                    : ''}
            </div>
            <h3>{hu ? 'Mentett párbeszédek' : 'Saved conversations'}</h3>
            {!l.sessions.length && (
              <p className="muted">
                {hu
                  ? 'Még nincs mentett párbeszéd.'
                  : 'No saved conversations yet.'}
              </p>
            )}
            <ul className="history-list">
              {l.sessions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={s.id === l.session ? 'true' : undefined}
                    disabled={locked}
                    onClick={async () => {
                      if (!discard()) return
                      const result = await l.load(s.id)
                      if (result) onLoad(result)
                    }}
                  >
                    {s.title}
                    <small>
                      {new Date(s.updated).toLocaleString(
                        hu ? 'hu-HU' : 'en-GB',
                      )}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    aria-label={(hu ? 'Törlés: ' : 'Delete: ') + s.title}
                    disabled={locked}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          hu
                            ? 'Törlöd ezt a párbeszédet?'
                            : 'Delete this conversation?',
                        )
                      )
                        return
                      if ((await l.removeSession(s.id)) && s.id === l.session)
                        onSwitch()
                    }}
                  >
                    {hu ? 'Törlés' : 'Delete'}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {l.state === 'error' && (
          <p role="alert">
            {hu
              ? 'A helyi tárhely nem elérhető.'
              : 'Local storage is unavailable.'}
          </p>
        )}
      </div>
    </details>
  )
}
