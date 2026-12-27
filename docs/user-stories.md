# Impressed by Renee — User Stories

Tracked in Git. Every story below is written for the V1 static release; payment
processing stays out of scope until V2.

Status legend: `[x]` done in V1 · `[ ]` planned

---

## US-01 — Portfolio Demo

**As a** studio owner or agency reviewer, **I can** open a fast static site
showcasing Impressed by Renee, an About Me section, service pricing, and nail
photography.

- [x] `index.html` loads `styles.css`, `app.js`, and `content/site.json` with no
      build step and no framework.
- [x] Above-the-fold hero names the studio, states the appointment model, and
      offers a primary contact action.
- [x] About section carries Renee's voice plus studio facts (booking route,
      deposit, reschedule window).
- [x] Price list shows service tiers with starting prices, durations, and
      short descriptions.
- [x] Gallery section renders every entry from `content/site.json`.
- [x] Page weight stays small: system font stacks, no tracking scripts, no
      generated imagery.

## US-02 — Photo & Asset Handoff

**As the** site owner, **I can** place real nail photos inside `public/` and map
them in `content/site.json` without regenerating images.

- [x] `public/` exists in the initial commit with `public/README.md` listing the
      expected filenames.
- [x] Every image slot reads `src`, `alt`, and `caption` from
      `content/site.json`.
- [x] A missing photo never shows a broken image: the slot renders a labelled
      placeholder naming the exact file to add.
- [x] No synthetic or AI-generated nail imagery ships with the repository.

## US-03 — Accessibility & Mobile Layout

**As a** mobile visitor, **I can** read menus, inspect gallery items with
descriptive alt text, and tap contact actions without horizontal overflow.

- [x] Phone-first grid with a single column under 736 px and `overflow-x: hidden`
      on the body so rotated trinket cards never cause sideways scroll.
- [x] Every button and contact row clears a 44–46 px tap target.
- [x] Skip link, landmark elements, ordered heading levels, and visible
      `:focus-visible` rings.
- [x] Gallery images take their alt text from `content/site.json`; captions are
      real `<figcaption>` text, not baked into images.
- [x] `prefers-reduced-motion` removes rotations and transitions;
      `prefers-contrast: more` darkens the rule and body tones.
- [x] Contact actions are `sms:`, `mailto:`, and `https:` links only — no
      scripts to tap through.

## US-04 — Future Payment Hook

**As a** developer, **I can** attach a payment API integration later without
redesigning the core layout.

- [x] `content/site.json` reserves a `payment` block
      (`enabled`, `provider`, `checkoutEndpoint`, `currency`, `depositPercent`,
      `buttonLabel`, `disabledNote`).
- [x] `app.js` exposes `window.IBR.openCheckout({ serviceId, amount })` and
      gates it on `payment.enabled`.
- [x] Service cards render "Book this tier" links while payments are disabled
      and deposit buttons once `payment.enabled` is `true`.
- [x] Checkout contract is documented in `README.md`
      (`POST` → `{ "url": "..." }` redirect) so a provider can be fitted
      server-side.
- [x] Disabled state explains the current deposit route in plain language
      instead of showing a dead button.
