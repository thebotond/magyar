# Nyelvtan és olvasmányok · Grammar and reading

The Grammar tab has 40 searchable chapters. The guide starts with word forms, then covers nouns, conjugation, sentence structure and connected writing. Select a verb inside a chapter to compare six persons. The 42 tables give representative patterns. Many uncommon stems have their own forms. The guide does not generate arbitrary verb forms.

The separate short reference under Lessons still contains the alphabet, listening contrasts and twelve short explanations. The 24 assessed lessons and their answer keys are independent of the reader.

## Coverage

| Section | Contents |
| --- | --- |
| Explore Hungary | 12 places across cities, historic sites and landscapes |
| History | 24 articles from the Honfoglalás to the 2026 election, sorted chronologically |
| Culture | 14 articles on traditions, folklore, craft and community life |
| Arts | 20 articles on music, film, painting and drawing |
| Cuisine | 13 articles with ingredients, method, portions, timings and shopping lists |

Article language, controls and tutor support can be chosen separately. The two reading editions draw on a shared factual brief. English and Hungarian texts are original drafts. Historical accounts distinguish the evidence of archaeology from later chronicles. Folklore entries describe versions of a story or custom. Film and music criticism includes editorial interpretation. Recipes are original home versions and still need kitchen trials.

## Editorial references

Each entry in [topics.json](../content/topics.json) has an ID, factual brief, source, rights statement and two editions. These references stay in the editorial record. The reading page serves the complete article locally. No lyrics, film clips, protected illustrations or reproductions of artworks are included.

- Grammar references include Kenesei, Vago and Fenyvesi, [Hungarian](https://www.routledge.com/Hungarian/Fenyvesi-Kenesei-Vago/p/book/9780415021395), the [Hungarian Academy spelling rules](https://www.helyesiras.mta.hu/helyesiras/default/akh12), and the HungarianReference summaries of [conjugation](https://www.hungarianreference.com/Verbs/conjugation/), [possession](https://hungarianreference.com/Possession/singleObjects.aspx) and [syntax](https://www.hungarianreference.com/Misc_Grammar/syntax-sentences-word-order.aspx). Examples and teaching prose were written for Magyarul.
- The Hungarian National Museum documents the [conquest period](https://mnm.hu/en/en/exhibitions/border-between-east-and-west/age-hungarian-conquest), [medieval and early modern history](https://mnm.hu/en/exhibitions/history-hungary-part-i) and the [period from 1703](https://mnm.hu/en/exhibitions/history-hungary-part-ii). Further records include the [Edict of Toleration](https://rubicon.hu/hu/kalendarium/1781-oktober-25-ii-jozsef-kiadja-turelmi-rendeletet) and the US Holocaust Memorial Museum account of [deportations in 1944](https://encyclopedia.ushmm.org/content/en/timeline-event/holocaust/1942-1945/deportation-of-hungarian-jews).
- Modern history draws on [NATO](https://www.nato.int/en/news-and-events/articles/news/2000/03/12/first-anniversary-of-membership), the [European Union](https://european-union.europa.eu/principles-countries-history/eu-countries/hungary_en), the [OSCE election report](https://cdn.osce.org/sites/default/files/f/documents/c/0/121098.pdf), the [Hungarian National Election Office](https://vtr.valasztas.hu/ogy2026) and [Parliament’s resolution of 9 May 2026](https://njt.jog.gov.hu/jogszabaly/2026-18-30-41).
- Places and traditions draw on [UNESCO World Heritage](https://whc.unesco.org/en/statesparties/hu), [intangible heritage](https://ich.unesco.org/en/state/hungary-HU), local museums and the [Magyar néprajzi lexikon](https://mek.oszk.hu/02100/02115/cimkes.html).
- Arts sources include the [Hungarian National Gallery](https://mng.hu/), the [National Film Institute](https://nfi.hu/en) and the [Budapest Music Center](https://info.bmc.hu/en). The editorial notes describe artworks without reproducing them.
- Cookery records include source dishes in [Mindmegette](https://www.mindmegette.hu/) and the [Hungarikum collection](https://www.hungarikum.hu/). The cooking temperature reminder follows [UK food safety guidance](https://www.gov.uk/food-hygiene-businesses/cooking). Recheck allergens against the products used.

## Maintaining the material

Keep the pipe-delimited [grammar chapters](../content/grammar.psv) and [paradigms](../content/paradigms.psv) in NFC. A chapter row has an ID, section, two titles, two explanations and paired examples separated by a tilde. A paradigm links a chapter to a verb, gloss and six forms per available series in personal-pronoun order. The reference tables and labels live in [Grammar.tsx](../web/src/Grammar.tsx).

Run `make content`, then preview the record with `.venv/bin/python -m scripts.editor preview grammar-focus` or an article ID. Rebuild changed recordings with `make audio` and run `make verify-audio`. Review language, claims, rights and the independence of both drafts before recording approval. Grammar chapters remain outside tutor retrieval. Article and rule retrieval requires a matching review hash. No approval has been granted by these checks.
