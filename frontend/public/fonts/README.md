# Self-hosted fonts (audit #136)

| File | Font | Covers |
|---|---|---|
| `dm-sans-latin.<hash>.woff2` | **DM Sans**, variable (weight axis 100–1000 as served by Google; the site uses 400–700) | the Latin subset: U+0000–00FF (all of Latin‑1: English, Swahili, accented names), typographic quotes and dashes, €, ™ |

| `cormorant-garamond-latin.<hash>.woff2` | **Cormorant Garamond**, variable (site headings; weights 600 and 700 are used) | the same Latin subset |

**Source:** Google Fonts (`fonts.gstatic.com`, DM Sans v17), downloaded unmodified, so the site renders
exactly as it did when the file came from Google.

**Licences:** both fonts are under the **SIL Open Font License, Version 1.1**
(<https://openfontlicense.org>), which permits self-hosting and redistribution with this notice; neither is
sold on its own or renamed.
- **DM Sans** — © 2014 The DM Sans Project Authors (<https://github.com/googlefonts/dm-fonts>).
- **Cormorant Garamond** — © 2015 The Cormorant Project Authors (<https://github.com/CatharsisFonts/Cormorant>).

**Changing it:** the hash in the filename is what lets Vercel cache it for a year. If you replace the font,
save it under a NEW hashed name and update the `@font-face` in `src/styles/index.css` and the `<link rel="preload">`
in `index.html` (a test in `backend/tests/selfHostedFonts.test.js` fails if they disagree).

**Not included:** `latin-ext` (Central/Eastern European and Vietnamese letters). Any such character falls back to
the system font rather than failing. Add a second file and `@font-face` block if the site ever needs them.
