# Career pages

Netlify routes the Portuguese homepage, /en and both résumé PDFs through `netlify/functions/career-profile.mjs`. A read-only request to the Career System website-profile function supplies the current public profile. The website never receives the raw database row. Netlify shares successful responses across edge locations for 60 seconds. For the next 10 minutes a visitor can receive the previous response while Netlify refreshes it in the background. Campaign query parameters share the same cache entry. Use a unique `?v=` value to test an uncached revision. The function shares a successful Knowledge read for up to 15 seconds across languages and formats in the same instance. A failed or timed-out read (1.6 seconds) serves the uncached snapshot. A slow read can finish in the background within 4.5 seconds total so the next request on that instance can use it.

Check `X-CV-Source` for `knowledge` or `fallback` and `Cache-Status` for edge and durable cache hits. `Server-Timing` reports the original function's profile lookup and rendering durations. A cache hit replays those values. Measure request time to first byte separately.

The approved fields include name, headline, summary, city, state, country, English proficiency, public professional links, a johnvitor.com address, the first N jobs, education entries, projects and skills in Knowledge order. Markdown emphasis is rendered as text and strong tags. Website and public PDF use their respective numeric limits; both follow Knowledge order. The website introduction uses a separately configured summary range so editing text cannot move content between sections. Skill and headline arrays reach the renderer intact. No phone, street address, arbitrary recruitment address, evidence notes or application records belong in this profile.

## Source and fallback

Keep `knowledge.mjs` and `publication.mjs` identical to `carreer-system/lib/website-knowledge.mjs` and `lib/publication.mjs`. The Career System badges and Supabase function both run this projection. Changes to the projection need a coordinated deployment. Ordinary edits in Knowledge are read automatically. If the profile request fails, the function renders the checked-in `src/content.json`. The static pages, social images and PDF fallback also use this snapshot.

Keep the random `CV_PROFILE_READ_TOKEN` in Netlify's environment. Only its digest belongs in the private Supabase function. Never put tokens or raw Knowledge in public files. The endpoint accepts no query parameters for selecting records.

## Development

Install the root package dependencies and run `pnpm install --frozen-lockfile` here with Node 24. To refresh the static fallback, set a short-lived `CAREER_OWNER_ACCESS_TOKEN` locally and run `pnpm run refresh`. Alternatively pipe an approved owner export into `node sync.mjs --stdin --required`. Inspect the resulting content diff. A normal build works offline.

Run `pnpm test`, then `pnpm run build`. Commit the generated pages, icon module, and PDFs. The same JSX and PDF functions render the live responses. Use `node preview.mjs` for the static preview on port 4173. Use `node cards.mjs` to regenerate share images and `node check.mjs` for browser checks. These require Playwright. Set CHANNEL=chrome for installed Chrome and CV_URL for a different preview. Deployed checks require live Knowledge responses.

## Optional video

Both entries in `src/video.json` are empty. Enter a YouTube watch URL for either language to enable playback inside the 16:9 photo area. A failed embed restores the portrait with an external link. No player loads until clicked.

