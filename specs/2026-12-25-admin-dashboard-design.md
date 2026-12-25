# Admin dashboard for the daily content

Status: built 2026-12-25.

## Why

Every day the app shows a verse, a Catechism paragraph, a picture and a
celebration. Until now they were changed with JSON files and the CLI, and nobody
could see when they run out. The panel at `/admin` becomes the place to see and
change them, together with the pictures and the saints they use.

## Pages

- **Inicio** (`/admin`): what the app shows today and the next six days, how far
  each kind of content reaches in the next twelve months, and the last comments.
- **Diario** (`/admin/diario`): a month at a glance. A day opens an editor with
  its verse, paragraphs, picture and celebration. "Guardar y seguir" goes on to
  the next day, so a month is filled in one go.
- **Imágenes** (`/admin/imagenes`): the catalogue, where each picture is used,
  its credits, and a form to upload a new one.
- **Santos** (`/admin/santos`): the people with a page in the app: dates,
  portrait, feast and names.
- Textos, Comentarios, Grafo and Nodos stay as they were.

## Decisions

- **One login for everybody.** The panel is one more part of the site: an admin
  signs in where everyone does and opens it from the menu, or from the profile on a
  phone. The site asks `GET /api/account` for the role each time it opens, so a
  promotion shows without signing in again. Hiding the link is only a courtesy; the
  backend checks the role on every request.
- **Its own module.** `internal/curation` serves `/api/curation`, behind the same
  `requireAdmin` as the rest of the panel.
- **A day is saved whole.** `PUT /api/curation/days/{date}` carries the verse, the
  paragraphs, the picture and the celebration. No verse means the app goes back to
  its built-in rotation for that day.
- **A verse has to exist in every language.** Editions number and divide the text
  differently; a verse that one of them lacks would leave an empty card for its
  readers. The server answers 422 and nothing is saved. The same holds for
  paragraphs.
- **References are read as the Spanish edition prints them.** The panel looks the
  verse up in the printed chapter and stores the ids it finds there, so what the
  admin reads in the preview is what is saved.
- **Celebrations keep coming from romcal.** The calendar is still embedded. A day
  can have a celebration of our own (table `own_celebrations`) that takes the first
  place, which is how a local solemnity displaces the day's. It needs a name in the
  three languages, a rank and a colour. If the table cannot be read, the calendar
  is served as it is.
- **Uploads go through the backend.** It makes the same 1200 and 600 pixel copies
  as the CLI and puts them in R2; the code is shared in `libs/images`. Without the
  R2 settings the endpoint answers 503 and the rest of the panel works. Every
  upload gets a new key: the copies are cached for a week, and a file that is in
  use must never change under a reader.
- **A picture in use cannot be deleted.** The foreign keys already say so; the
  panel says where it is used.
- **The database is the truth once the panel is used.** `saecula-cli daily`,
  `images seed` and the saints seed write over what the panel saved for the same
  dates and ids.

## Not included

- Prayers: they are part of the app's code, so they work offline.
- Loading Mass readings: they come from the scraper. The panel shows how far they
  reach.
- Celebrations of our own that repeat every year.
- User numbers.
