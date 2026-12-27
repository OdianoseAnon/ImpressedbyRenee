# public/ — photo drop folder

Drop the studio's real nail photographs into this folder. Nothing here is generated
or downloaded by tooling: every image on the site is a file you supply.

## Naming convention

Keep the filenames below so they match `content/site.json` as-is. If you rename a
file, update the matching `src` value in `content/site.json` (it is a plain text file).

| File                        | Used for                                  |
| --------------------------- | ----------------------------------------- |
| `hero-set.jpg`              | Large hero photo on the landing card      |
| `about-studio.jpg`          | Photo beside the About Me copy            |
| `gallery-01-french.jpg`     | Gallery item 1                            |
| `gallery-02-ombre.jpg`      | Gallery item 2                            |
| `gallery-03-chrome.jpg`     | Gallery item 3                            |
| `gallery-04-art.jpg`        | Gallery item 4                            |
| `gallery-05-builder.jpg`    | Gallery item 5                            |
| `gallery-06-press-on.jpg`   | Gallery item 6                            |

## Photo tips

- Shoot or export at roughly 1200 px on the long edge, JPEG, under ~400 KB each, so
  the page stays fast on phones.
- Use `.jpg` or `.png`; if you prefer `.webp` or `.heic`-converted files, change the
  `src` values in `content/site.json` to match.
- Missing photos are safe: the page shows a labelled placeholder card naming the
  exact file it expects, so the layout never breaks before the shoot is ready.

## Rights check before you upload

Only add photos that Renee owns, that clients have given written permission to
publish, or that carry a licence allowing commercial use. Do not re-upload images
from Pinterest, private Instagram accounts, or other artists' portfolios.
