# Team photos

Files here are served from the site root, so `sophy.jpeg` is `/images/team/sophy.jpeg`.

The About page expects these exact names (see `TEAM` in `src/pages/AboutPage.jsx`):

| File           | Person           | Role                 |
|----------------|------------------|----------------------|
| fredrick.jpeg   | Fredrick Omondi  | Director and Founder |
| sophy.jpeg      | Sophy Adhiambo   | Finance              |
| everlin.jpeg    | Everlin Ganda    | Marketer             |
| kennedy.jpeg    | Kennedy Olang    | Team Leader          |

- Displayed in a 96px circle and centre-cropped, so **square images work best**.
- Extension must match `TEAM` in AboutPage.jsx exactly. These are `.jpeg`;
  a `.jpg` file here would silently fall back to the silhouette.
- Keep under ~300KB each. These are served from the site, not Cloudinary, and
  load on every About page visit.
- A missing or misnamed file falls back to a generic silhouette rather than
  showing a broken image, so the page never looks broken — but it also will not
  tell you the photo is missing. Check the page after adding them.
