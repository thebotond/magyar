import { useState, useEffect, useRef } from 'react'
import { local, root } from './net'
import type { Language } from './navigation'
type Index = { letters: string[][]; rules: string[][] }
const plain = (v: string) =>
  v
    .toLocaleLowerCase('hu')
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
export function Reference({ lang }: { lang: Language }) {
  const hu = lang === 'hu'
  const [data, set] = useState<Index>(),
    [q, query] = useState(''),
    [active, choose] = useState(0),
    [voice, select] = useState('anna'),
    [failed, fail] = useState(false),
    [slow, speed] = useState(false),
    [quiz, start] = useState<number>(),
    [response, answer] = useState('')
  const a = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    local<Index>('/reference')
      .then(set)
      .catch(() => fail(true))
    return () => a.current?.pause()
  }, [])
  function play(key: string) {
    fail(false)
    a.current?.pause()
    const player = new Audio(root + '/reference/' + key + '/' + voice)
    a.current = player
    player.playbackRate = slow ? 0.85 : 1
    player.preservesPitch = true
    player.play().catch(() => {
      if (player === a.current) fail(true)
    })
  }
  if (!data) return <p role="status">{failed ? '… ×' : '…'}</p>
  const r = data.letters[active],
    pair = [active, data.letters.findIndex((v) => v[0] === r[7])].sort(
      (x, y) => x - y,
    )
  const matches = (s: string[]) => plain(s.join(' ')).includes(plain(q.trim()))
  return (
    <div className="reference">
      <div className="task-line">
        <input
          type="search"
          placeholder={hu ? 'Betű, szó vagy szabály' : 'Letter, word or rule'}
          aria-label={hu ? 'Keresés' : 'Search reference'}
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <select
          aria-label={hu ? 'Hang' : 'Voice'}
          value={voice}
          onChange={(e) => select(e.target.value)}
        >
          <option value="anna">Anna</option>
          <option value="imre">Imre</option>
        </select>
        <label>
          <input
            type="checkbox"
            checked={slow}
            onChange={(e) => speed(e.target.checked)}
          />{' '}
          0.85×
        </label>
      </div>
      <h2>{hu ? 'A magyar ábécé' : 'The Hungarian alphabet'}</h2>
      <div className="letter-grid">
        {data.letters.map(
          (v, i) =>
            matches(v.slice(0, 5)) && (
              <button
                key={i}
                lang="hu"
                aria-pressed={i === active}
                onClick={() => {
                  choose(i)
                  answer('')
                  start(undefined)
                }}
              >
                {v[0]}
              </button>
            ),
        )}
      </div>
      <section className="panel reference-card">
        <div className="big-letter" lang="hu">
          {r[0]}
        </div>
        <div>
          <div className="kicker">
            {'qwxy'.includes(r[0])
              ? hu
                ? 'Kiegészítő betű'
                : 'Extended alphabet'
              : hu
                ? 'Betűnév'
                : 'Letter name'}{' '}
            · {r[1]} · /{r[2]}/
          </div>
          <h3>
            <span lang="hu">{r[3]}</span> · {r[4]}
          </h3>
          <p>{r[hu ? 6 : 5]}</p>
          <div className="links">
            <button onClick={() => play('letter-' + active)}>▶ {r[3]}</button>
            <button
              onClick={() => {
                const i = pair[crypto.getRandomValues(new Uint8Array(1))[0] % 2]
                start(i)
                answer('')
                play('letter-' + i)
              }}
            >
              {hu ? 'Halláspróba' : 'Listening check'}
            </button>
          </div>
          {quiz !== undefined && (
            <div className="links">
              {pair.map((i) => (
                <button
                  key={i}
                  onClick={() =>
                    answer(
                      (i === quiz
                        ? hu
                          ? 'Helyes'
                          : 'Correct'
                        : hu
                          ? 'Ezt hallottad'
                          : 'You heard') +
                        ' · ' +
                        data.letters[quiz][3],
                    )
                  }
                >
                  {data.letters[i][3]}
                </button>
              ))}
              <span role="status">{response}</span>
            </div>
          )}
        </div>
      </section>
      {failed && (
        <p role="alert">
          {hu
            ? 'Ez a felvétel nem érhető el.'
            : 'Clip unavailable. The written examples are still available.'}
        </p>
      )}
      <h2>{hu ? 'Miért így mondjuk?' : 'Why do we say it this way?'}</h2>
      {data.rules.map(
        (rule, i) =>
          matches(rule) && (
            <details className="panel" key={i}>
              <summary>{rule[hu ? 1 : 0]}</summary>
              <p>{rule[hu ? 3 : 2]}</p>
              <div className="links">
                {[4, 5].map((k) => (
                  <button
                    key={k}
                    lang="hu"
                    onClick={() => play('rule-' + i + '-' + k)}
                  >
                    ▶ {rule[k]}
                  </button>
                ))}
                <a href={'#/lessons/' + rule[6]}>
                  {hu ? 'Gyakorlás' : 'Practise this'} →
                </a>
              </div>
            </details>
          ),
      )}
      <small>
        {hu
          ? 'Vázlat · A kiejtési példák ellenőrzésre várnak.'
          : 'Draft · English clues are approximate. Synthesised clips await native-speaker review.'}{' '}
        <a
          className="text-button"
          href="https://www.helyesiras.mta.hu/helyesiras/default/akh12"
          target="_blank"
          rel="noreferrer"
        >
          AkH. 12 ↗
        </a>
      </small>
    </div>
  )
}
