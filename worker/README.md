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

Answers: `200 { "ok": true }` · `400` bad body · `405` wrong method ·
`413` body too large · `500` missing secret · `502` Resend refused or was
unreachable. The client treats any non-2xx as a failed send and shows the
studio's text/phone fallback.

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
- To go live: verify `impressedbyrenee.com` in Resend, change `MAIL_FROM` to a
  sender on that domain, change `MAIL_TO` to the studio inbox (or add both,
  comma-separated), and tighten `ALLOWED_ORIGIN` to the production origin(s).
  Then `npx wrangler deploy` again.

## CORS

`ALLOWED_ORIGIN` is a comma-separated list of origins, or `*`. The Worker
echoes the request's `Origin` when it is on the list and answers with the
first listed origin otherwise, which makes a browser drop the response.

## Local smoke test without deploying

`src/index.js` is a plain ES module, so Node 18+ can run it directly:

```powershell
# copy to a .mjs file, stub the Resend fetch, call the default export
node --input-type=module -e "import('file:///.../worker/src/index.js')"
```

Or run the site locally with a small stand-in server on `http://127.0.0.1:5180`
that answers `{ "ok": true }`, point `booking.formEndpoint` at it in a throwaway
`site.json`, and submit the form in a browser — the exact same JSON body arrives.
