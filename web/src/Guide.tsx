import { useState } from 'react'
import type { Collection, Language } from './navigation'
import { topics, type Topic } from './guide.v1'
import { notes } from './notes'

function Reading({ entry, lang }: { entry: Topic; lang: Language }) {
  const [show, setShow] = useState(false)
  const hu = lang === 'hu'
  return <article className="panel reading">
    <div aria-live="polite">
      <div className="kicker">{entry.label[hu ? 1 : 0]}</div>
      <h2 lang="hu">{entry.name}</h2>
      <p lang="en">{notes[entry.id]}</p>
    </div>
    <div className="vocabulary">
      <div>
        <span>{hu ? 'Kulcsszó' : 'Key word'}</span>
        <strong lang="hu">{entry.word[0]}</strong>
        {show && <span lang="en" role="status">{entry.word[1]}</span>}
      </div>
      <button className="text-button" onClick={() => setShow(!show)} aria-expanded={show}>
        {show ? (hu ? 'Elrejtés' : 'Hide meaning') : (hu ? 'Angolul' : 'Show meaning')}
      </button>
    </div>
    <footer>
      <span>{hu ? 'Angol jegyzet · Vázlat' : 'English note · Draft'}</span>
      <a href={entry.source[1]} rel="noopener noreferrer" target="_blank"
         aria-label={entry.source[0] + (hu ? ' (új lapon)' : ' (opens in a new tab)')}>
        {entry.source[0]} <span aria-hidden="true">↗</span>
      </a>
    </footer>
  </article>
}

export function Guide({ collection, item, lang }: { collection: Collection; item?: string; lang: Language }) {
  const list = topics[collection]
  const chosen = list.find(entry => entry.id === item) ?? list[0]
  return <div className="guide">
    <nav className="topics" aria-label={lang === 'hu' ? 'Témák' : 'Topics'}>
      {list.map(topic =>
        <a href={'#/' + collection + '/' + topic.id} key={topic.id}
          aria-current={topic === chosen ? 'true' : undefined}>
          <small>{topic.label[lang === 'hu' ? 1 : 0]}</small>
          <strong lang="hu">{topic.name}</strong>
        </a>)}
    </nav>
    <Reading entry={chosen} lang={lang} key={chosen.id} />
  </div>
}
