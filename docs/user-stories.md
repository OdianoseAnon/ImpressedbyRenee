# Impressed by Renee — User Stories

Tracked in Git. Every story below is written for the static release; payment
processing stays limited to a hand-off (Stripe Payment Link or serverless
checkout endpoint) and booking email is relayed by the small Worker in
`worker/`, so no secret key ever reaches the browser.

Status legend: `[x]` done · `[ ]` planned

---

## US-01 — Portfolio Demo

**As a** studio owner or agency reviewer, **I can** open a fast static site
showcasing Impressed by Renee, an About Me section, the service menu, and nail
photography.

- [x] `index.html` loads `styles.css`, `app.js`, and `content/site.json` with no
      build step and no framework.
- [x] Header keeps the studio name only (no subtitle) and links to exactly Intro,
      About Me, Services, Gallery, and Contact Us, plus icon-only Instagram,
      TikTok, and text links.
- [x] Instagram and TikTok icons open in a new tab with
      `target="_blank" rel="noopener noreferrer"`.
- [x] Above-the-fold hero reads "Get your nails done by Renee, we promise you'll
      be impressed." with "Muncie, IN 47303" and a single "Book this set" action.
- [x] About Me carries Renee's voice and its own Polaroid photo, with no caption
      under it and no booking/deposit/reschedule metadata block.
- [x] Services presents the six salon services (Gel Manicure through Fill /
      Soak-Off Removal) as index-style cards — number, name, crisp mono price —
      with no tape, swatches, starburst badges, extra descriptions, or tax note.
- [x] Gallery renders the `Gallery` heading and the photos from
      `content/site.json` — no helper subcopy above the grid.
- [x] There is no Testimonials section, anchor, or nav item anywhere in the site.
- [x] Page weight stays small: system font stacks, inline SVG icons, no tracking
      scripts, no generated imagery.

## US-02 — Photo & Asset Handoff

**As the** site owner, **I can** place real nail photos inside `public/` and map
them in `content/site.json` without regenerating images.

- [x] `public/` exists in the initial commit, with a `public/README.md` kept local
      (untracked) that lists the expected filenames and where each one is used.
- [x] Every image slot reads `src` and `alt` from `content/site.json`, plus an
      optional `caption` that only the hero photo and gallery tiles render.
- [x] A missing photo never shows a broken image: the slot renders a labelled
      placeholder naming the exact file to add.
- [x] Every photo slot names its own file: the hero, the About Polaroid, and each
      gallery tile point at different images, so no file is reused to pad the grid.
- [x] No synthetic or AI-generated nail imagery ships with the repository.

## US-03 — Accessibility & Mobile Layout

**As a** mobile visitor, **I can** read menus, inspect gallery items with
descriptive alt text, and tap contact actions without horizontal overflow.

- [x] Phone-first grid with a single column under 736 px and `overflow-x: hidden`
      on the body so rotated cards never cause sideways scroll.
- [x] Every button, slot chip, calendar day, and contact row clears a 44–46 px
      tap target.
- [x] Skip link, landmark elements, ordered heading levels, and visible
      `:focus-visible` rings.
- [x] Gallery images take their alt text from `content/site.json`; captions are
      real `<figcaption>` text, not baked into images, and the About Polaroid has
      no caption at all.
- [x] Calendar days and time slots are real `<button>`s with `aria-pressed` and
      spoken labels; past and closed days are `disabled`, not hidden.
- [x] Service cards are real `<button>`s named "Book <set>, <price>" with a
      visible `:focus-visible` ring, so keyboard and screen-reader visitors get
      the same click-to-book as a mouse tap.
- [x] Form problems are announced with `role="alert"` and focus moves to the
      field that needs attention, including the slot group.
- [x] Decorative star stickers are `aria-hidden` and sit behind the copy; they are
      hidden on phones where the text needs the whole column.
- [x] Contact actions are `sms:`, `tel:`, and `https:` links only — no `mailto:`
      links and no scripts to tap through.
- [x] `prefers-reduced-motion` removes rotations, transitions, scroll-driven
      animation, and the booking "punch"; `prefers-contrast: more` darkens the
      rule and body tones.

## US-04 — Pay Now Hand-off

**As the** studio owner, **I can** take a deposit through Stripe without giving
the static site a backend or a secret key.

- [x] `content/site.json` keeps a `payment` block (`enabled`, `links`,
      `checkoutEndpoint`, `payNowLabel`, `payArrivalLabel`, `currency`,
      `depositPercent`).
- [x] `app.js` exposes `window.IBR.openCheckout({ serviceId, serviceName,
      amount, ... })` and gates every redirect on `payment.enabled`.
- [x] With `enabled: true`, a per-service Stripe Payment Link (`links.<id>`, or
      `links._default`) redirects the browser after the booking request is
      dispatched.
- [x] With a `checkoutEndpoint`, the browser POSTs the request and follows the
      returned `{ "url": "..." }`, so a Cloudflare Worker can create the Checkout
      Session with the secret key kept server-side.
- [x] While `enabled` is false the Payment step shows "Pay on arrival" only, so no
      dead Stripe choice or placeholder copy appears; turning `enabled` on reveals
      the "Pay now with Stripe" option.

## US-05 — Booking Calendar, 12-Hour Slots & Background Dispatch

**As a** client, **I can** pick an open day and time, choose my set, leave notes,
and send Renee the request without leaving the page or opening an email app.

- [x] Contact section renders a month calendar: past days and
      `booking.closedWeekdays` are disabled, and navigation stops at
      `booking.monthsAhead`.
- [x] Every opening time in `content/site.json` and on the page is 12-hour
      `AM`/`PM`; zero 24-hour times exist in the data, the markup, or the Worker.
- [x] Choosing a day fills the slot chips from `studio.hours` (`weekdays`,
      `open`, `close`) at `booking.slotMinutes` each, with the last slot finishing
      by closing time; closed days offer no slots.
- [x] Nail set selector is built from `services.items` so the menu and the form
      never drift apart.
- [x] Each service card is a single `<button>` carrying its `services.items[].id`;
      clicking it (or pressing Enter/Space) records the set, scrolls to `#booking`
      (instant under `prefers-reduced-motion`), pre-selects that exact
      `<option value>` in "Choose your set", and moves focus to the form.
- [x] The chosen set is stated under the dropdown and its card takes an accent
      border, so the card and the form agree on what was picked.
- [x] The choice is shareable as `#booking?set=<key>` (aliases in
      `booking.serviceAliases`, e.g. `gel-x`, and set names resolve too); opening
      or changing to that hash preselects the same option.
- [x] Picking from the dropdown updates the selected set without the dropdown
      being rewritten under the visitor's own edit, and clearing it clears the
      selection. A plain `#contact` link keeps its native anchor behaviour.
- [x] The notes field is labelled "Anything the nail tech should know?" and captures
      inspo, length, colour, and anything else.
- [x] Submit sends `fetch` POST JSON (studio, name, contact, date, dateLabel,
      time, whenLabel, set, price, deposit, notes, payment choice, honeypot,
      timestamp) to `booking.formEndpoint` in the background.
- [x] No `mailto:` or Outlook deep link exists anywhere: `safeHref` no longer
      accepts `mailto:`, the old email-draft fallback button is gone, and the
      contact card offers text, call, and Instagram instead.
- [x] `worker/src/index.js` validates the payload, requires a 12-hour `time`,
      drops honeypot hits, and relays the request through Resend to `MAIL_TO`
      (test recipient `ymmsw1@gmail.com`) with `RESEND_API_KEY` kept as a Worker
      secret.
- [x] With no endpoint configured the form explains that online booking is off
      and points at the studio phone number; failures do the same instead of
      silently losing the request.

## US-06 — Stickers & Scroll Motion

**As a** visitor, **I can** see Polaroid frames, index-style service cards, star
stickers, and the booking panel move with the scroll without the page ever feeling
busy.

- [x] `animation-timeline: view()` lifts photo cards, gallery tiles, and service
      cards into place as they enter the viewport.
- [x] Every section carries three drifting star stickers and each section heading
      carries a twinkling star; no flower stickers, jagged seals, or starburst
      price badges exist anywhere.
- [x] `animation-timeline: scroll(root block)` drives the top progress bar.
- [x] Every scroll animation sits inside `@supports (animation-timeline: …)` and
      `prefers-reduced-motion: no-preference`, so unsupported browsers and
      reduced-motion visitors get the identical layout with no motion.
- [x] Tilt and sticker angles come from `--tilt` and `--rot` custom properties so
      the animated rest state matches the static rotation exactly (no jump at the
      end of the range).
