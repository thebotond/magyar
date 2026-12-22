import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Language } from './navigation'

type Line = { text: string; english?: string }
type Prompt = Line & { choices: string[] }
const first: Prompt = {
  text: 'Szia! Hogy vagy?', english: 'Hi! How are you?',
  choices: ['Jól vagyok, köszönöm.', 'Kicsit fáradt vagyok.', 'És te?'],
}
const plans = ['Sétálok egyet.', 'Olvasok.', 'Zenét hallgatok.']
const goodbye: Prompt = {
  text: 'Jó volt beszélgetni. Szia!', english: 'It was nice chatting. Bye!', choices: [],
}

// A small, explicitly scripted exchange. Unrecognised replies never receive a mark.
function respond(input: string, current: Prompt): Prompt {
  const value = input.normalize('NFC').toLocaleLowerCase('hu').replace(/[!,.?]/g, '').trim()
  if (/^(viszlát|szia szia|mennem kell|sziasztok|szép napot)/.test(value)) return goodbye
  if (value === 'szia' || value === 'helló') return current.choices[0] === 'Szia!' ? goodbye : first
  if (value === 'és te' || value === 'hogy vagy') {
    return { text: 'Köszönöm, jól! Mit csinálsz ma?', english: 'I’m well, thanks! What are you doing today?', choices: plans }
  }
  if (['jól', 'jól vagyok', 'jól vagyok köszönöm', 'nagyon jól', 'nagyon jól vagyok'].includes(value)) {
    return { text: 'Ennek örülök! Mit csinálsz ma?', english: 'Glad to hear it! What are you doing today?', choices: plans }
  }
  if (['kicsit fáradt vagyok', 'fáradt vagyok', 'rosszul', 'nem jól'].includes(value)) {
    return { text: 'Sajnálom. Pihensz egy kicsit?', english: 'Sorry to hear that. Are you going to rest a bit?', choices: ['Igen, pihenek.', 'Inkább olvasok.'] }
  }
  const farewell = (text: string, english: string) => ({ text, english, choices: ['Szia!'] })
  if (['olvasok', 'inkább olvasok'].includes(value)) return farewell('Jó olvasást!', 'Enjoy your book!')
  if (['sétálok', 'sétálok egyet'].includes(value)) return farewell('Jó sétát!', 'Enjoy your walk!')
  if (value === 'zenét hallgatok') return farewell('Jó zenehallgatást!', 'Enjoy the music!')
  if (['pihenek', 'igen pihenek'].includes(value) || (value === 'igen' && current.choices.includes('Igen, pihenek.'))) return farewell('Pihenj egy jót!', 'Have a good rest!')
  return {
    text: 'Próbáljuk meg az egyik lenti választ!',
    english: 'Let’s try one of the replies below.', choices: current.choices,
  }
}

export function ScriptedChat({ lang }: { lang: Language }) {
  const hu = lang === 'hu'
  const [prompt, setPrompt] = useState<Prompt>(first)
  const [history, setHistory] = useState<Line[]>([])
  const [draft, setDraft] = useState('')
  const [help, setHelp] = useState(true)
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const reset = useRef<HTMLButtonElement>(null)
  const done = !prompt.choices.length
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [prompt, history, help])

  function send(text: string) {
    const reply = text.trim()
    if (!reply || done) return
    const next = respond(reply, prompt)
    setHistory(old => [...old, prompt, { text: reply }])
    setDraft('')
    setPrompt(next)
    if (!next.choices.length) reset.current?.focus()
    else if (document.activeElement?.matches(':focus-visible')) input.current?.focus()
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    send(draft)
  }
  function restart() {
    setHistory([]); setDraft(''); setPrompt(first)
    requestAnimationFrame(() => input.current?.focus())
  }

  return <section className="conversation panel">
    <div className="bar">
      <strong>{hu ? 'Irányított beszélgetés · Vázlat' : 'Guided conversation · Draft'}</strong>
      <button className="text-button" ref={reset} onClick={restart}>{hu ? 'Újrakezdés' : 'Start over'}</button>
    </div>
    <p className="muted">{hu ? 'Előre megírt válaszokkal gyakorolhatsz. A beszélgetés nem lesz elmentve.'
      : 'Practise with scripted replies. This conversation disappears when you leave.'}</p>
    <div className="messages" role="log" aria-label={hu ? 'Üzenetek' : 'Conversation'} ref={log}>
      {[...history, prompt].map((line, i) =>
        <div className={i % 2 ? 'mine' : 'theirs'} key={i}>
          <span lang="hu">{line.text}</span>
          {help && line.english && <small lang="en">{line.english}</small>}
        </div>)}
    </div>
    <label className="translation"><input type="checkbox" checked={help} onChange={() => setHelp(!help)} />
      {hu ? 'Angol segítség' : 'English help'}</label>
    {!done ? <>
      <div className="suggestions">{prompt.choices.map(choice =>
        <button key={choice} lang="hu" onClick={() => send(choice)}>{choice}</button>)}</div>
      <form onSubmit={submit}>
        <input ref={input} type="text" autoComplete="off" spellCheck={false} maxLength={200}
          value={draft} onChange={e => setDraft(e.target.value)}
          aria-label={hu ? 'Üzenet' : 'Message'} placeholder={hu ? 'Írj magyarul…' : 'Type in Hungarian…'} />
        <button className="action" disabled={!draft.trim()}>{hu ? 'Küldés' : 'Send'}</button>
      </form>
    </> : <p className="muted">{hu ? 'Véget ért a beszélgetés.' : 'End of conversation.'}</p>}
  </section>
}
