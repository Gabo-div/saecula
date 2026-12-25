# Text sources & licenses

Inventory of every scraped text, its edition, where it came from, and its
copyright status. **Licensing is not yet resolved** — this table is the record
of what we'd need to clear before shipping each text publicly.

Legend: **Have** = already scraped/seeded (`apps/cli/data/`). **Planned** =
recommended next, not yet scraped. Cross-language verse alignment keys on
`(book code, chapter, verse)`, so *versification* matters as much as the text.

## Bible

Scrape any of these with `saecula-cli scrape bible --source {cee|nova|web}`
(all three share the 73-book canon catalog in `libs/canon`, so entity IDs match
across languages).

| Lang | Edition (`translation_id`) | Source | Versification | License | Status |
|---|---|---|---|---|---|
| ES | CEE 2011 (`cee_2011`) | conferenciaepiscopal.es (`--source cee`) | modern (Hebrew) | © **Conferencia Episcopal Española / BAC** — all rights reserved | Scraped + seeded |
| EN | World English Bible, Catholic Edition (`web_ce`) | ebible.org USFM zip (`--source web`) | modern (Hebrew) → aligns with CEE | **Public domain** (PD dedication) | Scraped + seeded |
| LA | Nova Vulgata (`nova_vulgata`) | vatican.va/archive/bible/nova_vulgata (`--source nova`) | modern (Hebrew) → aligns with CEE | © **Libreria Editrice Vaticana** — no open license | Scraped + seeded |

**Book names** are scraped from each edition and persisted per translation
(`text_documents` rows keyed `BOOK.<code>`), so the reader shows each version's
own naming — e.g. Genesis is "Génesis" (CEE), "LIBER GENESIS" (Nova Vulgata),
"Genesis" (WEB) — instead of a shared catalog label. `/api/bible/books` and the
chapter endpoint return the name for the selected `translation`, falling back
to the `libs/canon` catalog when a source has none.

**Verse ids and printed numbers.** A verse has the same id
(`BOOK.CHAPTER.VERSE`) in every edition: the one of CEE and the lectionary. Each
edition still shows its own numbers. Where they differ from the id, the row keeps
the printed place in `metadata`: `{"chapter": 51, "verse": 1}` on `PSA.51.3`. The
columns `chapter` and `verse` of `text_documents` give the printed place of every
row. The API answers with those numbers, and links, saved verses and citations use
the id.

- NV and CEE agree on chapter counts for all 73 books. WEB-CE has the English
  splits of **Joel** (3 chapters vs 4) and **Malachi** (4 chapters vs 3), and
  starts or ends about a hundred other chapters at another verse, e.g. Isaiah 9:1
  (CEE) is 9:2 in WEB-CE. The table is `webMoves` in
  `apps/cli/internal/scrape/web_numbers.go`.
- **Psalms:** English Bibles leave a psalm's title out of the count, so 63 psalms
  run one or two verses behind. Their titles are stored with `"verse": 0` and shown
  without a number. A test compares all 150 with CEE.
- Psalm 13:5-6 of WEB-CE is one verse in CEE, so both are shown under 5. A few
  verses that only WEB-CE counts apart have a free id at the end of the chapter:
  `BAR.6.73` to `BAR.6.76`, `ISA.63.20`, `NEH.7.73`, `2CO.13.14` and `ACT.19.41`.
- **Not aligned:** **Tobit**, **Sirach** and the Hebrew part of **Esther** are
  translated from another ancient text in WEB-CE, so the same id can be another
  sentence there.
- **Greek parts of Esther:** CEE and NV print them with letters (4:17a, 4:17b…), not
  the same ones, and WEB-CE counts on after the last verse (4:18…). They share ids
  from 101 on: verse *n* of the prayers of chapter 4 is `EST.4.(100 + n)`. What only
  one edition has is numbered from 150. The tables are `estherCEE` and
  `estherNovaVulgata` in `apps/cli/internal/scrape/verse_marks.go`. WEB-CE has the
  parts of chapters 1, 3, 5 and 8 inside its long verses, and **CEE's page lacks the
  dream of Mordecai** (chapter 1).
- `metadata` also holds a `label` when an edition prints more than a number (`17a`,
  `30-31`), a `title` for a heading over the verse (the speakers of the Song of Songs,
  the books of the psalms) and the `position` of every verse in the chapters that are
  not printed in the order of their numbers (Isaiah 38 of CEE).
- Two verses of CEE's page have text pasted twice by mistake (Numbers 10:35 and Ruth
  2:2, with the whole chapter inside). The scraper takes the copy out.

**PD fallbacks for Latin/English** if LEV licensing can't be cleared: Vulgata
Clementina + Douay-Rheims (Challoner), both public domain (drbo.org). Caveat:
both use **old (LXX) versification** — Psalm numbering off-by-one vs CEE, plus
Esther/Daniel/Tobit differences — so they'd need a versification remap table to
align with the Spanish, or accept the Spanish sitting in its own numbering.

## Catechism (CCC, 2865 §§)

| Lang | Edition (`translation_id`) | Source | License | Status |
|---|---|---|---|---|
| EN | Vatican (`ccc_vatican_en`) | vatican.va | © **LEV / USCCB** | Have |
| ES | Vatican (`ccc_vatican_es`) | vatican.va | © **LEV** | Have |
| LA | Vatican (`ccc_vatican_la`) | vatican.va | © **LEV** | Have |
| EN | St. Charles Borromeo (`ccc_scborromeo_en`), 2848 §§ | scborromeo.org | © **LEV** (reproduced text) | Have (alt/partial, unused) |

## Daily readings

| Lang | Edition (`translation_id`) | Source | License | Status |
|---|---|---|---|---|
| EN | USCCB lectionary (`usccb_lectionary`), 351 days: 2025-11-30 → 2026-11-28 | bible.usccb.org | © **USCCB** (lectionary + NABRE text) | Have; the site now refuses automated access |
| ES | Vatican News / CEM (`vaticannews_cem`), 490 days: 2025-11-30 → 2027-04-03 | vaticannews.va | © **Vatican News / CEM** | Have; the psalm comes from the table below |

**Psalms** (`apps/cli/internal/scrape/lectionary_psalms.json`) — which psalm goes
with which readings, for the 932 Masses of the lectionary (Sundays A/B/C,
weekdays I/II, saints). Taken from the tables compiled by Rev. Felix Just, S.J.,
at <https://catholic-resources.org/Lectionary/1998USL.htm>. He asks for this
credit and allows free use only for non-profit purposes; a commercial release
needs his permission.

Only the citations are stored; the verses come from the seeded Bibles. Vatican
News publishes about three months ahead, so this file has to be extended a few
times a year (see the README).

## Other

- **Daily feasts** (`daily_feasts.json`, 17) — our own curated compilation.
- **Catechism citations** (`citations_catechism.json`) — derived cross-references, internal.
- **Daily content** (`daily_2027.json`, 212 days: 2027-01-01 → 2027-07-31) — our own choice of verse,
  Catechism paragraph and painting for each day. The verse comes from the day's readings or feast.
- **Names of the celebrations** (`apps/back/internal/calendar/data`) — from romcal. The `NAMES` table of
  `apps/back/internal/calendar/gen/gen.mjs` corrects the ones it has wrong in Spanish and Latin.
- **Prayers** (`packages/contracts/src/prayers.ts`) — common liturgical wording. Most come from the
  [Compendium of the Catechism](https://www.vatican.va/archive/compendium_ccc/documents/archive_2005_compendium-ccc_sp.html)
  (© **LEV**), the Mass texts from the Roman Missal (© **ICEL** in English) and the morning and night
  prayers from the Liturgy of the Hours. The **Latin of the Spiritual Communion is our own translation**: that
  prayer has no official text.
- **Confession and Communion guides** (`apps/mobile/src/data/guided.ts`) — the instructions and the examination
  of conscience are our own words; the absolution is the one in Catechism 1449.

## Summary

Almost everything seeded is **copyrighted** (CEE, LEV, USCCB, Vatican News).
The only public-domain text is the **WEB-CE** English
Bible. Latin (Nova Vulgata) and all Catechism/readings texts would need
permission — or a PD substitute — to redistribute publicly.
