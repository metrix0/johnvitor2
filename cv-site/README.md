# Career pages

The public homepage is in Portuguese. The English CV is at /en. Netlify publishes the existing static root along with unrelated tools and functions. No change to its build process is necessary.

## Update the CV

Use Node 24 and pnpm 11 in this directory. Run `pnpm install --frozen-lockfile`. Netlify serves the checked-in HTML, so readers and crawlers never wait for an API.

### Career System Knowledge

- `pnpm run refresh` reads the owner-only `get_cv_source()` RPC using a short-lived session in `CAREER_OWNER_ACCESS_TOKEN`. Only set that variable in a trusted local shell. Keep tokens, raw API responses and database exports out of the repository and out of public builds. The Supabase publishable key alone cannot read Knowledge.
- Alternatively feed an authorized source projection directly into `node sync.mjs --stdin --required` as a JSON object with a `source` property. This is also the entry point for a connected database export.
- `knowledge.mjs` selects background, skills, employment, iMenu technologies, languages, country and education. It matches translated text to the original fingerprint using the Career System algorithm. The current introduction and job descriptions have shorter website edits keyed to the original wording. A revised source replaces those edits. Missing fields use local copy in `defaults.json`. The public email, display name, verified iMenu volume and opening proof line are maintained there or in the page, separately from private application details.
- Check the diff of `src/content.json` before publication. Only publish facts approved for the public site. The public snapshot is shared by the site and PDFs. If the source is unavailable, a normal build keeps the last snapshot. A required refresh reports failure.
- Run `pnpm run build`. If an owner session is set the prebuild refreshes the snapshot. Regenerate both PDFs with `python resumes.py` using ReportLab. Verify page fit and selectable text, regenerate social cards, and commit the snapshot and generated files. Live changes require a new deployment.

### Website badges in Knowledge

`websiteUsedPaths()` runs the same projection in both languages to label fields used on the next refresh. Keep `knowledge.mjs` and Career System's `lib/website-knowledge.mjs` identical when changing this mapping. The badges indicate source usage, including reviewed edits. They do not confirm a deployment.

### Optional video

Both entries in `src/video.json` are empty by default, leaving a 16:9 photograph with no player or YouTube request. To activate a locale, enter its YouTube watch or share URL and rebuild. With JavaScript, a click replaces the portrait with the embedded player. Unavailable embeds restore the portrait and expose a direct link. Without JavaScript the poster links directly to YouTube.

## Contact and résumé

The main résumé link opens the matching PDF in a new tab. Netlify's `_headers` requests inline viewing. Browser settings may still force downloads. The email action copies the displayed address and selects the address on clipboard failure. Confirm any new alias receives mail before updating the address in the page and PDF source.

## Preview and test

Run `node preview.mjs` to start a loopback-only static preview on port 4173. Set PORT to override. With the root package's Playwright installed and a Chromium browser available, run `node check.mjs` for the two-language smoke test. Use CHANNEL=chrome for installed Chrome and CV_URL to select a different preview URL. Run `node cards.mjs` to update social images.

Analytics only run on the production domain. The cv_ events cover email copies, PDF clicks, profile links, video starts and completions. These are engagement indicators. Track actual interviews separately.

Run `pnpm test` for mapping and URL validation. The smoke test also simulates an embed and a failed player without contacting YouTube.
