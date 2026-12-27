# public/ — photo drop folder

Drop the studio's real nail photographs into this folder. Nothing here is generated
or downloaded by tooling: every image on the site is a file you supply.

## Current files

The studio photos currently in this folder are `nails1.jpg` – `nails6.jpg`.
`content/site.json` is the single source of truth for which photo appears where:

| File         | Used for                                                          |
| ------------ | ----------------------------------------------------------------- |
| `nails5.jpg` | Hero photo, the About "Chair of the Week" Polaroid, gallery item 3 |
| `nails1.jpg` | Gallery item 1 — retro pop stripes and swirls                     |
| `nails3.jpg` | Gallery item 2 — goth chrome and liquid metal                     |
| `nails4.jpg` | Gallery item 4 — cartoon pop art with 3D charms                  |
| `nails2.jpg` | Gallery item 5 — candy-shop sculpted mix                          |
| `nails6.jpg` | Gallery item 6 — close-up of the retro pop set                    |

To swap a photo, either replace a file keeping its name, or change the `src` value
of the matching slot in `content/site.json` (it is a plain text file). Gallery
tiles crop to a square and the hero/About cards crop to 4:5, so keep the nails
near the centre of the frame.

## Photo tips

- The files here are 1080–1440 px on the long edge, JPEG, 88–289 KB each. Aim for
  roughly that or smaller so the page stays fast on phones.
- Use `.jpg` or `.png`; if you prefer `.webp` or `.heic`-converted files, change the
  `src` values in `content/site.json` to match.
- Missing photos are safe: the page shows a labelled placeholder card naming the
  exact file it expects, so the layout never breaks before the shoot is ready.

## Rights check before you upload

Only add photos that Renee owns, that clients have given written permission to
publish, or that carry a licence allowing commercial use. Do not re-upload images
from Pinterest, private Instagram accounts, or other artists' portfolios.
