import { useEffect, useState } from 'react'
import { loadCards, move, start, type Card } from './deck'
import type { Language } from './navigation'
import './greetings.css'

const labels = {
  en: {
    heading: 'Everyday greetings',
    front: 'Hungarian', back: 'English meaning', show: 'Show meaning', hide: 'Show Hungarian',
    next: 'Next', previous: 'Previous', of: 'of', card: 'Card', deck: 'Choose a card',
    draft: 'Draft set · No scores are saved', retry: 'Try again', wait: 'Loading cards…',
    error: 'The cards could not be loaded. Check the local connection and try again.',
  },
  hu: {
    heading: 'Hétköznapi köszönések',
    front: 'Magyarul', back: 'Angol jelentés', show: 'Mutasd a jelentést', hide: 'Vissza a magyarhoz',
    next: 'Következő', previous: 'Előző', of: '/', card: 'Kártya', deck: 'Kártyaválasztás',
    draft: 'Próbakártyák · Nincs pontozás', retry: 'Újra', wait: 'Kártyák betöltése…',
    error: 'Nem sikerült betölteni a kártyákat. Ellenőrizd a helyi kapcsolatot, és próbáld újra.',
  },
}

function Icon({ name }: { name: 'back' | 'next' | 'turn' }) {
  const paths = {
    back: 'M20 12H4m7-7-7 7 7 7',
    next: 'M4 12h16m-7-7 7 7-7 7',
    turn: 'M3 10a9 9 0 0 1 15-4l3 3m0-6v6h-6M21 14a9 9 0 0 1-15 4l-3-3m0 6v-6h6',
  }
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}

export function Greetings({ language }: { language: Language }) {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [failure, setFailure] = useState(false)
  const [{ index, revealed }, setPosition] = useState(start)
  const t = labels[language]

  function reload() {
    setFailure(false)
    loadCards().then(setCards).catch(() => setFailure(true))
  }
  useEffect(reload, [])
  const count = cards?.length ?? 0
  const card = cards?.[index]
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (event.target instanceof Element && event.target.closest('header')) return
      if (!count || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const delta = event.key === 'ArrowLeft' ? -1 : 1
        setPosition(p => move(p.index + delta, count))
      }
    }
    window.addEventListener('keydown', navigate)
    return () => window.removeEventListener('keydown', navigate)
  }, [count])

  return <div className="deck">
    <a className="back" href="#/lessons"><Icon name="back" />{language === 'hu' ? 'Leckék' : 'Lessons'}</a>
    <div className="intro">
      <h1>{t.heading}</h1>
      {card && <span className="count">{index + 1} {t.of} {count}</span>}
    </div>
    {!card ? <div role="status" className="waiting">
      {failure ? <><p>{t.error}</p><button className="action" onClick={reload}>{t.retry}</button></> : t.wait}
    </div> : <>
      <section className="paper" aria-label={t.card + ' ' + (index + 1)}>
        <div className="art" aria-hidden="true"><img alt="" src="/folk.svg" /></div>
        <div className="study">
          <div className="copy" aria-live="polite" aria-atomic="true">
            <div className="face">{revealed ? t.back : t.front}</div>
            <h2 lang={revealed ? 'en' : 'hu'}>{revealed ? card.en : card.hu}</h2>
            {revealed && <p lang="en">{card.note}</p>}
          </div>
          <button className="action" onClick={() => setPosition({ index, revealed: !revealed })}>
            <Icon name="turn" />{revealed ? t.hide : t.show}
          </button>
        </div>
      </section>
      <nav aria-label={t.deck}>
        <button onClick={() => setPosition(move(index - 1, count))}><Icon name="back" />{t.previous}</button>
        <div className="dots">
          {cards?.map((item, i) => <button key={item.hu}
            aria-label={t.card + ' ' + (i + 1)} aria-current={i === index ? 'step' : undefined}
            onClick={() => setPosition(move(i, count))} />)}
        </div>
        <button onClick={() => setPosition(move(index + 1, count))}>{t.next}<Icon name="next" /></button>
      </nav>
      <footer>{t.draft}</footer>
    </>}
  </div>
}
