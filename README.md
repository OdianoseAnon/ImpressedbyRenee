# Impressed by Renee

Static marketing and portfolio site for **Impressed by Renee**, a by-appointment nail
studio. The build is a plain HTML/CSS/JS bundle with all studio copy, service tiers,
pricing, and gallery metadata loaded from `content/site.json`, so a future CMS or
payment API can be attached without rewriting the page markup.

- No build step, no framework, no bundler.
- No generated imagery: every photo slot points at a real file the owner drops into `public/`.
- Payment processing is intentionally out of scope for V1; a reserved hook lives in
  `content/site.json` and `app.js`.

## Repository layout

```text
impressedbyrenee/
  .gitignore
  README.md
  index.html
  styles.css
  app.js
  content/site.json
  public/            # owner-supplied photos (see public/README.md)
  docs/user-stories.md
```

Locally ignored working notes (present on disk, never committed):

```text
docs/prompts/impressed-by-renee-spec.md
docs/reports/decision-log.md
docs/reports/ethics-and-rights.md
docs/hosting-guide.md
```

## Preview locally

`content/site.json` is fetched at runtime, so preview through a small static server
rather than opening `index.html` from the file system.

```powershell
# Python
python -m http.server 5173

# or Node
npx --yes serve -l 5173
```

Then open <http://localhost:5173>.

## Editing content

Everything a non-technical owner would want to change lives in `content/site.json`:

| Key               | What it controls                                              |
| ----------------- | ------------------------------------------------------------- |
| `studio`          | Name, tagline, city, email, phone, Instagram, opening hours   |
| `hero`            | Headline, sub-headline, buttons, hero photo, sticker labels   |
| `about`           | About Me copy, facts list, studio photo                       |
| `services`        | Service tiers, descriptions, prices, durations, tags          |
| `gallery`         | Gallery items: `src`, `alt`, `caption`, `tags`                |
| `booking`         | Booking steps, deposit note, contact channels                 |
| `payment`         | Reserved integration hook (disabled in V1)                    |

Prices are display strings (for example `"$65"`), so they read exactly the way the
studio wants to advertise them.

## Payments (reserved for V2)

`payment.enabled` is `false`. When an integration is chosen, set `enabled: true`,
fill in `provider` and `checkoutEndpoint`, and the service cards switch from
"Book this tier" links to deposit buttons wired to `window.IBR.openCheckout`.

Contract expected from the endpoint:

```text
POST <payment.checkoutEndpoint>
Content-Type: application/json
{ "serviceId": "full-set", "serviceName": "Full Set Extensions",
  "amount": 21, "currency": "USD", "studio": "Impressed by Renee" }

200 OK -> { "url": "https://provider.example/checkout/session/abc123" }
```

`app.js` redirects the browser to the returned `url`; any failure surfaces as a
toast instead of a broken button. Nothing else on the page needs to change.

## Deploying

The site is plain static files and publishes to GitHub Pages or Cloudflare Pages
with no build command. See `docs/hosting-guide.md` (kept local to your machine) for
the manual runbook, including the `impressedbyrenee.com` DNS steps.

## Image rights

Only publish photos the studio owns, that clients have approved in writing, or that
are properly licensed. Details live in `docs/reports/ethics-and-rights.md`.

## Versioning

Tags follow `v<MAJOR>.<MINOR>.<PATCH>`:

- `v0.1.0-demo` — Red Elephant Digital Media preview build.
- `v1.0.0` — static launch.
