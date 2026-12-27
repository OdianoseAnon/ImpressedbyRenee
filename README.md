# Impressed by Renee

Static marketing and portfolio site for **Impressed by Renee**, a by-appointment nail
studio. The build is a plain HTML/CSS/JS bundle with all studio copy, the service menu,
gallery metadata, opening hours, and booking rules loaded from `content/site.json`, so a
future CMS or payment API can be attached without rewriting the page markup.

- No build step, no framework, no bundler.
- No generated imagery: every photo slot points at a real file the owner drops into `public/`.
- Booking is a calendar + time-slot request form that POSTs to a tiny Cloudflare Worker
  (`worker/`) which relays the request to the studio inbox. Nothing opens a mail client,
  and no secret key lives in the browser.
- "Pay now" hands off to Stripe (Payment Links or a serverless checkout endpoint).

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
  worker/            # Cloudflare Worker booking relay (see worker/README.md)
  docs/user-stories.md
```

Locally ignored working notes (present on disk, never committed):

```text
docs/prompts/impressed-by-renee-spec.md
docs/prompts/renee-site-overhaul.md
docs/prompts/renee-hard-cleanup.md
docs/reports/decision-log.md
docs/reports/ethics-and-rights.md
docs/reports/form-relay-contract.md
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

| Key        | What it controls                                                              |
| ---------- | ----------------------------------------------------------------------------- |
| `studio`   | Name, city, phone/text numbers, socials (Instagram, TikTok, text), hours       |
| `hero`     | Headline, city line, "Book this set" button, hero photo                       |
| `about`    | About Me copy, second Polaroid (no caption), "Book this set" button           |
| `services` | Index cards: six items with `id`, `name`, `price`, `deposit`                   |
| `gallery`  | The `Gallery` heading plus tiles: `src`, `alt`, `caption`, `tags`              |
| `booking`  | Contact section: calendar rules, slot length, form endpoint, channels, copy   |
| `payment`  | Pay Now config: `enabled`, `links`, `checkoutEndpoint`, labels, deposit split |
| `footer`   | Centered closing line under the footer nav: `Made in Muncie with love ❤️`     |

Prices are display strings (for example `"$65"`), so they read exactly the way the
studio wants to advertise them. `services.items[].deposit` is the numeric deposit
(USD) that travels with a Pay Now request.

`services.items[].id` is the canonical key for a set. The same list feeds the service
cards (`data-service`), the "Choose your set" `<option value>`s, and the
`serviceId` in a booking request, so the menu and the form cannot drift apart.
`booking.serviceAliases` adds shorthand keys for shared links — for example `gel-x`
resolves to `gel-x-extensions`, and a set's name also resolves to its key.

`studio.hours` is the single source of truth for opening times, written in 12-hour
time, and the booking form builds its time slots from it:

```json
{ "day": "Tuesday – Thursday", "time": "10 AM – 6 PM",
  "weekdays": [2, 3, 4], "open": "10:00 AM", "close": "6:00 PM" }
```

- `time` is what the contact card shows visitors.
- `weekdays` are JavaScript weekday numbers (0 = Sunday) used to match a chosen date.
- `open` and `close` are 12-hour strings. `booking.slotMinutes` (default 60) sets each
  slot's length and the last slot always finishes by `close`, so Tuesday offers 10 AM
  through 5 PM and Saturday 9 AM through 2 PM.
- A closed row carries `"closed": true` and no open times are offered.

There are no 24-hour times anywhere in the site: `app.js` parses and prints only
12-hour `AM`/`PM` labels, and the Worker rejects anything else.

## Booking form

The contact section renders five steps: a month calendar (past days and
`booking.closedWeekdays` disabled, navigation capped at `booking.monthsAhead`),
time-slot chips for the chosen day, a nail-set selector built from `services.items`,
name / contact / notes ("Anything the nail tech should know?"), and the Pay Now / Pay on
arrival choice.

### Click a service, land on that set

Every service card is a single `<button>` labelled "Book <set>, <price>". Clicking it
(or pressing Enter/Space on it) records the set, scrolls to `#booking` — the anchor on
the booking wrap, smooth unless `prefers-reduced-motion` is set — fills the dropdown
with that exact `<option value>`, and moves focus to the form. The buttons carry the
same `services.items[].id` the dropdown uses.

- The chosen set is announced under the dropdown ("Chosen: Gel-X / Soft Gel Extensions
  — $95") and its card takes an accent border, so both the card and the form show what
  was picked.
- Choosing a set from a card or the About button writes it to the address bar as
  `#booking?set=<id>` with `history.replaceState`, so the link can be shared or
  reloaded. `#booking?set=gel-x` (alias) and `#booking?set=Nail%20Art` (name) resolve
  to the same option, `?service=` works as well, and opening such a link — or changing
  the hash while the page is open — preselects that option and lands on `#booking`
  (instantly on load, smoothly afterwards). Unknown or malformed `set` values leave the
  selection alone.
- Picking from the dropdown yourself updates the selected set, the label, and the card
  mark; the dropdown is never rewritten under the visitor's own edit. Clearing it back
  to "Choose a set…" clears the selection.
- A plain `#contact` link keeps the browser's native anchor behaviour.

On submit, `app.js` collects every field and posts it to `booking.formEndpoint`:

```text
POST <booking.formEndpoint>
Content-Type: application/json
{ "studio": "Impressed by Renee", "name": "...", "contact": "...",
  "date": "2026-12-29", "dateLabel": "Tuesday, December 29, 2026",
  "time": "2 PM", "whenLabel": "Tuesday, December 29, 2026 at 2 PM",
  "serviceId": "gel-x-extensions", "serviceName": "Gel-X / Soft Gel Extensions",
  "servicePrice": "$95", "deposit": 24, "notes": "...",
  "payMode": "arrival", "paymentLabel": "Pay on arrival",
  "company": "", "submittedAt": "2026-12-27T18:04:11.000Z" }
```

Any 2xx answer counts as sent and `booking.sentMessage` appears under the button. The
site has no `mailto:` link and never opens a mail client. While `booking.formEndpoint`
is empty the form answers with `booking.notConnectedMessage`; a failed request shows
`booking.errorMessage`. Both messages point the visitor at text or phone using the
`{phone}` token, which `app.js` fills from `studio.phoneLabel`. `company` is a
honeypot: it is hidden from people, and the Worker silently discards a submission when
a bot fills it.

While a request is in flight the send button is disabled and reads "Sending…" (label
restored from `booking.submitLabel`) and a second submit is ignored, so a double click
or repeated Enter posts once. A relay failure has no single field to blame, so focus
moves to the `#bookError` alert; a missing field still focuses that field.

## Background booking relay (`worker/`)

`worker/src/index.js` is a dependency-free Cloudflare Worker that validates the payload,
drops honeypot hits, and sends the request through Resend with `RESEND_API_KEY` stored as
a Worker secret. `booking.formEndpoint` is the only place the browser reads the Worker
URL, and no SMTP host, API key, or app password appears anywhere in the static bundle.
`worker/wrangler.toml` keeps the plain variables: `MAIL_TO` (`ymmsw1@gmail.com` while
testing), `MAIL_FROM` (Resend's `onboarding@resend.dev` sandbox sender while testing)
and `ALLOWED_ORIGIN` — the site origins allowed to post:
`impressedbyrenee.com`, `faeprime.com` (both with and without `www`), the GitHub Pages
origin, and the two local preview origins for testing. Requests from anywhere else,
including a scripted POST with no `Origin` header, get `403` before the body is read,
so the inbox is not left open to bots; `ALLOWED_ORIGIN = "*"` turns the check off. Deploy
steps, the production recipient swap, and the full request/response contract live in
`worker/README.md`.

`booking.notifyEmail` records the test recipient for anyone reading `site.json`; the
Worker decides where mail actually goes, so a visitor can never choose a recipient.

## Payments (Pay Now)

`payment.enabled` is `false`, so the Payment step offers "Pay on arrival" only — there is
no dead Stripe option and no explanatory line in the form. Set `enabled: true` to show
the "Pay now with Stripe" choice. Two routes keep hosting static and secret-free:

1. **Payment Links** — set `enabled: true` and paste a Stripe Payment Link per service
   into `payment.links`, for example
   `{ "gel-x-extensions": "https://buy.stripe.com/..." }`, with `payment.links._default`
   as the fallback. `app.js` redirects the browser to that link after the request is
   dispatched.
2. **Checkout endpoint** — set `payment.checkoutEndpoint` to a tiny serverless function
   (for example a Cloudflare Worker) that creates a Checkout Session with the Stripe
   **secret** key stored as a Worker secret and answers with `{ "url": "..." }`:

```text
POST <payment.checkoutEndpoint>
Content-Type: application/json
{ "serviceId": "gel-x-extensions", "serviceName": "Gel-X / Soft Gel Extensions",
  "amount": 24, "currency": "USD", "studio": "Impressed by Renee",
  "date": "2026-12-29", "time": "2 PM", "name": "...", "contact": "..." }

200 OK -> { "url": "https://checkout.stripe.com/c/pay/cs_..." }
```

Failures surface as a toast, never a dead button. The Pay Now handoff starts only after
the booking POST has resolved, so closing or cancelling Stripe — or a checkout endpoint
that fails to answer — never drops the booking notification. Stripe secret keys
(`sk_live_…`) never belong in `content/site.json`, `app.js`, or any file in this repo;
`.gitignore` already blocks `.env`, `.env.*`, and `*.local`. Amounts are created
server-side (or fixed inside a Payment Link) so a visitor cannot edit the price in the
page.

## Motion and stickers

Taped Polaroid photo cards, editorial index-style service cards, gallery tiles, and the
booking panel animate in with `animation-timeline: view()`. Each section carries three
drifting star stickers, and the section headings carry a twinkling star; the top progress
bar uses
`animation-timeline: scroll(root block)`. Everything sits inside
`@supports (animation-timeline: …)` plus `prefers-reduced-motion: no-preference`, so older
browsers and reduced-motion visitors get the same layout with no motion. Clicking
"Book this set" or any service card scrolls to the booking panel, pre-selects the set,
and plays a one-shot "punch" animation before moving focus to the form.

## Deploying

The site is plain static files and publishes to GitHub Pages or Cloudflare Pages with no
build command. The booking form additionally needs the Worker deployed and its URL stored
in `booking.formEndpoint`. See `docs/hosting-guide.md` (kept local to your machine) for
the manual runbook, including the `impressedbyrenee.com` DNS steps.

## Image rights

Only publish photos the studio owns, that clients have approved in writing, or that
are properly licensed. Details live in `docs/reports/ethics-and-rights.md`.

## Versioning

Tags follow `v<MAJOR>.<MINOR>.<PATCH>`:

- `v0.1.0-demo` — Red Elephant Digital Media preview build.
- `v0.2.0` — Polaroid overhaul: trimmed hero and About Me, index-style service cards, richer
  palette, scroll-driven motion, 12-hour booking slots, and the background email relay.
- `v1.0.0` — static launch.
