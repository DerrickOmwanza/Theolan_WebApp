# Security headers (`vercel.json`)

Why each header is there, and — more importantly — **which parts you must not
tighten without testing**, because the failure mode is a blank page.

The backend sets its own headers via `helmet`, but those only cover **API JSON
responses**. The pages people actually load and log into are served by Vercel,
and until now they carried no security headers at all. Audit log #61.

## The headers

| Header | Protects against |
|---|---|
| `X-Frame-Options: DENY` | **Clickjacking** — the site being loaded in an invisible iframe on an attacker's page, so a customer thinks they are clicking one thing while actually clicking "Pay". This is the most valuable header here, because customers log in and authorise M-Pesa payments. |
| `X-Content-Type-Options: nosniff` | Browsers guessing that an uploaded file is a script and executing it |
| `Referrer-Policy` | Leaking full URLs (which can contain order references) to third-party sites |
| `Permissions-Policy` | Camera, microphone, geolocation, payment and USB APIs — none are used, so all are switched off |
| `Strict-Transport-Security` | Downgrade to plain HTTP. **One year, includes subdomains** |
| `Content-Security-Policy` | Cross-site scripting — see below |

## Content-Security-Policy — the parts that matter

```
default-src 'self'
script-src  'self'
style-src   'self' 'unsafe-inline' https://fonts.googleapis.com
font-src    'self' data: https://fonts.gstatic.com
img-src     'self' data: blob: https:
media-src   'self' blob: https:
connect-src 'self' https:
frame-ancestors 'none'
base-uri 'self'; form-action 'self'; object-src 'none'
upgrade-insecure-requests
```

**`script-src 'self'` is the valuable line.** No inline scripts, no external
scripts. Vite bundles everything to files served from our own origin, so if an
attacker ever injects a `<script>` tag it will not execute. **Do not add
`'unsafe-inline'` here** — that would undo most of the protection.

**`style-src` needs `'unsafe-inline'`, unavoidably.** The app sets inline styles
in a few places — the technician colour swatches (`style={{ backgroundColor }}`)
and the team photo crop position. Removing it breaks those.

**`img-src` allows any HTTPS source deliberately.** Product and gallery images
come from Cloudinary, but admins may also paste an image URL from anywhere, and
product images are served as local paths (audit #53). Restricting this to
Cloudinary would break the catalogue.

**`media-src` — added late, and its absence was a real bug (audit #101/#102).**
`<video>`/`<audio>` are governed by `media-src`, NOT `img-src` — a separate
directive with its own fallback to `default-src` when unset. Gallery videos
were live and correctly uploaded for weeks with this directive simply missing,
so every video silently fell back to `default-src 'self'` (same-origin only)
and could never play — Cloudinary is a different origin, and even the admin's
own local-file preview (a `blob:` URL) was blocked. The browser console showed
this exactly: *"Loading media from '...' violates ... default-src 'self'.
Note that 'media-src' was not explicitly set, so 'default-src' is used as a
fallback."* Matches `img-src`'s policy exactly (`'self' blob: https:`) for the
same reason — gallery media comes from Cloudinary and admins may paste a URL
from anywhere.

**Lesson for next time a new media type is added:** each CSP fetch directive
(`img-src`, `media-src`, `font-src`, `connect-src`, `script-src`, …) governs
only its own resource type and falls back to `default-src` — silently — if
never set. Adding a new kind of embedded content (video, audio, iframes,
worker scripts) means checking whether its directive exists here, not
assuming `img-src`'s permissiveness covers it.

**`connect-src` allows any HTTPS origin deliberately.** The obvious alternative
is to name the backend explicitly:

```
connect-src 'self' https://olan-backend-alsj.onrender.com
```

That is stricter — but **when the backend moves to a different host, every API
call fails and the whole application goes blank** with only a console error to
explain it. Given the plan to change hosting providers, that is a trap waiting
for whoever deploys next. `https:` still blocks plain-HTTP exfiltration, and the
main XSS protection comes from `script-src` regardless.

If the backend URL is ever settled permanently, tightening this to the explicit
origin is a genuine improvement — just test the site afterwards.

## Testing after any change

Deploy, then open the site and check the browser console. CSP violations appear
as explicit errors naming the blocked resource and the directive that blocked it.
Walk through: home page, log in, view the gallery, open the payment modal.

To confirm the headers are actually being served:

```powershell
curl -I https://<your-domain>/ | Select-String -Pattern "content-security|x-frame|strict-transport"
```
