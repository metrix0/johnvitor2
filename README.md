# João Almeida’s portfolio and résumé

This repository contains my portfolio and bilingual software engineering résumé. A Netlify function renders the web pages and PDFs from the public Career System profile. If the profile is unavailable, the site uses a checked-in snapshot.

| Language | Web résumé | PDF |
| --- | --- | --- |
| Português | [johnvitor.com](https://johnvitor.com/) | [CV em português](https://johnvitor.com/cvbr.pdf) |
| English | [johnvitor.com/en](https://johnvitor.com/en) | [English CV](https://johnvitor.com/cven.pdf) |

## Repository layout

| Path | Purpose |
| --- | --- |
| [`cv-site/`](cv-site/) | Astro source, shared page and PDF renderers, tests, and fallback snapshot. |
| [`career/`](career/) | Styles, scripts, fonts, and images served with the résumé. |
| [`netlify/functions/career-profile.mjs`](netlify/functions/career-profile.mjs) | Netlify entry point for the live résumé pages and PDFs. |
| `index.html`, `en.html`, `cvbr.pdf`, `cven.pdf` | Generated static versions of the résumé. Regenerate these from `cv-site/`. |

## Local development

See the [CV development guide](cv-site/README.md) for setup, tests, builds, local preview, and refreshing the fallback snapshot. Netlify routing and response headers are defined in [`_redirects`](_redirects) and [`_headers`](_headers). Other apps share this deployment and have their own routes and functions.
