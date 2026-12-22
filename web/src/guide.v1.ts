import type { Collection } from './navigation'

// Draft reference index, checked 22 December 2026. Names, dates, subject labels,
// vocabulary and source links form the brief for later independently reviewed editions.
// No article text, film stills, song recordings or recipe prose are reproduced.
export interface Topic {
  id: string
  name: string
  label: [string, string]
  word: [string, string]
  source: [string, string]
}

const unesco = (id: number): Topic['source'] => ['UNESCO', 'https://whc.unesco.org/en/list/' + id + '/']
const museum = (path: string): Topic['source'] =>
  ['Magyar Nemzeti Múzeum', 'https://mnm.hu/en/en/exhibitions/history-hungary-' + path]
const recipe = (slug: string): Topic['source'] => ['Mindmegette', 'https://www.mindmegette.hu/recept/' + slug]
const modern = museum('part-ii/rise-and-fall-communism-1945-1990')

export const topics: Record<Collection, Topic[]> = {
  explore: [
    { id: 'budapest', name: 'Budai Várnegyed', label: ['Budapest', 'Budapest'],
      word: ['folyó', 'river'], source: unesco(400) },
    { id: 'holloko', name: 'Hollókő', label: ['Old village', 'Ófalu'],
      word: ['falu', 'village'], source: unesco(401) },
    { id: 'hortobagy', name: 'Hortobágyi Nemzeti Park', label: ['Great Plain', 'Alföld'],
      word: ['pásztor', 'herder'], source: unesco(474) },
    { id: 'pannonhalma', name: 'Pannonhalmi Főapátság', label: ['Abbey', 'Apátság'],
      word: ['szerzetes', 'monk'], source: unesco(758) },
  ],
  history: [
    { id: 'kingdom', name: 'Az államalapítás', label: ['Around 1000', '1000 körül'],
      word: ['király', 'king'], source: museum('part-i/arpadian-period') },
    { id: '1848', name: 'A tizenkét pont', label: ['15 March 1848', '1848. március 15.'],
      word: ['sajtószabadság', 'freedom of the press'], source: museum('part-ii/1848-49-revolution-and-war-independence') },
    { id: '1956', name: 'Az 1956-os forradalom', label: ['23 October 1956', '1956. október 23.'],
      word: ['szobor', 'statue'], source: modern },
    { id: '1989', name: 'Határnyitás', label: ['1989', '1989'],
      word: ['határ', 'border'], source: modern },
  ],
  culture: [
    { id: 'buso', name: 'Busójárás', label: ['Mohács', 'Mohács'],
      word: ['álarc', 'mask'], source: ['UNESCO', 'https://ich.unesco.org/en/RL/busojaras-carnival-at-mohacs-00252'] },
    { id: 'tanchaz', name: 'Táncház', label: ['Folk dance', 'Néptánc'],
      word: ['lépés', 'step'], source: ['UNESCO', 'https://ich.unesco.org/en/BSP/tnchz-method-a-hungarian-model-for-the-transmission-of-intangible-cultural-heritage-00515'] },
    { id: 'matyo', name: 'Matyó hímzés', label: ['Mezőkövesd', 'Mezőkövesd'],
      word: ['virág', 'flower'], source: ['UNESCO', 'https://ich.unesco.org/en/RL/folk-art-of-the-matyo-embroidery-of-a-traditional-community-00633'] },
  ],
  arts: [
    { id: 'majalis', name: 'Majális', label: ['Painting · 1873', 'Festészet · 1873'],
      word: ['festő', 'painter'], source: ['Magyar Nemzeti Galéria', 'https://mng.hu/mutargyak/54300/'] },
    { id: 'nepdalok', name: 'Magyar népdalok', label: ['Music · 1906', 'Zene · 1906'],
      word: ['dal', 'song'], source: ['Budapest Music Center', 'https://info.bmc.hu/zenemuvek/1112892398-magyar-nepdalok'] },
    { id: 'vuk', name: 'Vuk', label: ['Animation · 1981', 'Rajzfilm · 1981'],
      word: ['róka', 'fox'], source: ['Nemzeti Filmintézet', 'https://nfi.hu/en/core-films-1/films-3/animations-1/vuk.html'] },
  ],
  cuisine: [
    { id: 'gulyas', name: 'Gulyásleves', label: ['Soup', 'Leves'],
      word: ['burgonya', 'potato'], source: ['Hungarikumok Gyűjteménye', 'https://www.hungarikum.hu/content/magyar-guly%C3%A1sleves'] },
    { id: 'paprikas', name: 'Paprikás csirke', label: ['Main course', 'Főétel'],
      word: ['tejföl', 'soured cream'], source: recipe('paprikas-csirke-nokedlivel') },
    { id: 'pogacsa', name: 'Sajtos pogácsa', label: ['Savoury baking', 'Sós sütemény'],
      word: ['sajt', 'cheese'], source: recipe('sajtos-pogacsa-ketfele-sajttal') },
    { id: 'palacsinta', name: 'Palacsinta', label: ['Dessert', 'Desszert'],
      word: ['lekvár', 'jam'], source: recipe('baracklekvaros-palacsinta') },
  ],
}
