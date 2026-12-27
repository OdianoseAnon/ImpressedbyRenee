# worker/ — booking relay (Cloudflare Worker + Resend)

The site is static, so the browser cannot send email on its own. This Worker is
the tiny backend that makes the booking form send in the background: the form
POSTs JSON, the Worker checks it, and Resend delivers it to the studio inbox.
No mail key ever reaches the browser, and the recipient is chosen here instead
of by the visitor.

```text
browser ──POST JSON──► worker (holds RESEND_API_KEY) ──► Resend ──► MAIL_TO inbox
```

## Files

| File             | Purpose                                                       |
| ---------------- | ------------------------------------------------------------- |
| `src/index.js`   | The whole Worker: CORS, validation, honeypot, Resend request   |
| `wrangler.toml`  | Worker name, compatibility date, and the three plain `[vars]`  |

## What it accepts

```text
POST <worker url>
Content-Type: application/json
{ "studio": "Impressed by Renee", "name": "...", "contact": "...",
  "date": "2026-12-29", "dateLabel": "Tuesday, December 29, 2026",
  "time": "2 PM", "whenLabel": "Tuesday, December 29, 2026 at 2 PM",
  "serviceId": "gel-x-extensions", "serviceName": "Gel-X / Soft Gel Extensions",
  "servicePrice": "$95", "deposit": 24, "notes": "...",
  "payMode": "arrival", "paymentLabel": "Pay on arrival",
  "company": "", "submittedAt": "2026-12-27T18:04:11.000Z" }
```

- `name`, `contact`, `date`, `time`, and `serviceName` are required.
- `date` must look like `2026-12-29` and `time` must be a 12-hour label (`2 PM`,
  `10:30 AM`) — a 24-hour value is rejected with HTTP 400.
- `company` is a honeypot. If it has any value the Worker answers `200` and
  sends nothing, so bots get a silent success.
- Every field is trimmed, stripped of control characters, and length-capped
  before it reaches the email template.

Answers: `200 { "ok": true }` (or `{ "ok": true, "skipped": true }` for a
honeypot hit) · `400` bad body · `403` origin not on the allowlist · `405`
wrong method · `413` body too large · `500` missing secret · `502` Resend
refused or was unreachable. The client treats any non-2xx as a failed send and
shows the studio's text/phone fallback.

`time` must be a 12-hour label — `10 AM`, `2 PM`, `10:30 AM` — and a 24-hour
value such as `14:00` is rejected with `400`, so a hand-edited `site.json`
cannot sneak one through.

## Deploy (one time, about five minutes)

1. Create a free Resend account and an API key (`re_…`).
2. Sign in to Cloudflare and deploy:

   ```powershell
   cd worker
   npx wrangler deploy
   npx wrangler secret put RESEND_API_KEY
   ```

   Wrangler prints the Worker URL, for example
   `https://impressedbyrenee-booking.<your-subdomain>.workers.dev`.
3. Paste that URL into `content/site.json` → `booking.formEndpoint` and commit.

Until `formEndpoint` is set, the form still validates, and on submit it shows
`booking.notConnectedMessage` (text the studio) instead of sending.

## Test recipient and going live

- `MAIL_TO` is `ymmsw1@gmail.com` — the test inbox. Everything the form sends
  lands there while the studio address is still being set up.
- `MAIL_FROM` is `Impressed by Renee <onboarding@resend.dev>`, Resend's sandbox
  sender. Resend only delivers sandbox mail to the Resend account owner's own
  address, which is exactly the test recipient above.
- To go live: verify the studio domain in Resend, change `MAIL_FROM` to a
  sender on that domain, change `MAIL_TO` to the studio inbox (or add both,
  comma-separated), and drop the `localhost` entries from `ALLOWED_ORIGIN` if no
  local preview should reach production mail. Then `npx wrangler deploy` again.
  Nothing in the static bundle changes: `booking.formEndpoint` keeps the same
  Worker URL.

## CORS and the origin lock

`ALLOWED_ORIGIN` is a comma-separated list of origins (origins only, no paths),
or `*` / unset to switch the check off. When a list is set:

- a listed origin is echoed in `Access-Control-Allow-Origin` and allowed
  through (`POST`, and a `204` for the `OPTIONS` preflight);
- any other request — including a scripted `curl` POST with no `Origin` header
  — gets `403 { "ok": false, "error": "Origin not allowed." }` before the body
  is read, and no `Access-Control-Allow-Origin` header at all.

CORS headers alone only make a browser hide the response, which is why the
Worker checks the header itself: without that, a bot could still post to the
relay and fill the studio inbox. Origins are compared lower-cased with trailing
slashes stripped. `wrangler.toml` lists the production sites
(`impressedbyrenee.com` and `www`, `faeprime.com` and `www`, the GitHub Pages
origin) plus `http://localhost:5173` and `http://127.0.0.1:5173` so a local
preview can test against the deployed Worker.

## Local smoke test without deploying

`src/index.js` is a plain ES module, so Node 18+ can run it directly:

```powershell
# copy to a .mjs file, stub the Resend fetch, call the default export
node --input-type=module -e "import('file:///.../worker/src/index.js')"
```

A live POST needs an allowlisted `Origin` header once `ALLOWED_ORIGIN` is set,
for example
`curl.exe -i -X POST "<worker url>" -H "Origin: https://faeprime.com" -H "Content-Type: application/json" --data "{}"`
(which answers `400` about the missing fields, proving the origin passed) —
the same request without the header answers `403`.

Or run the site locally with a small stand-in server on `http://127.0.0.1:5180`
that answers `{ "ok": true }`, point `booking.formEndpoint` at it in a throwaway
`site.json`, and submit the form in a browser — the exact same JSON body arrives.
