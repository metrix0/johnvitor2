# Career pages

The public homepage is in Portuguese. The English CV is at /en. Netlify publishes the existing static root along with unrelated tools and functions. No change to its build process is necessary.

## Update the CV

Use Node 24 and pnpm 11. From this directory run `pnpm install --frozen-lockfile`, then `pnpm run build`. Edit the source in src, then commit the two generated HTML pages with the changes. Styles, scripts and videos live directly in ../career. The static publish step only updates the homepages and self-hosted fonts.

Edit src/content.json for the work history, skills and education. When updating metrics also review the highlighted introduction in src/CV.astro, social cards, video and transcript. The December 2026 figures represent aggregate completed order totals in Brazilian reais, including table orders. Do not use production data in browser code.

Run `python resumes.py` with ReportLab installed to regenerate both one-page PDFs. Check layout and selectable text after editing. The download links use the existing lowercase filenames.

## Preview and test

Run `node preview.mjs` to start a loopback-only static preview on port 4173. Set PORT to override. With the root package's Playwright installed and a Chromium browser available, run `node check.mjs` for the two-language smoke test. Use CHANNEL=chrome for installed Chrome and CV_URL to select a different preview URL. Run `node cards.mjs` to update social images.

Analytics only run on the production domain. The cv_ events cover email clicks and copies, PDF clicks, profile links, demo completion, video starts and completions, and case views and shares. These are engagement indicators. Track actual interviews separately.

The silent video links open directly without JavaScript. To replace them, update both MP4 files, the poster, duration, labels and transcript. Include a captions track if the new video has spoken audio.
