# Kiruna Archive

A geographic archive with Map, Time, Gallery, Discourse, and Chat views. Chat answers from the local archive first. An optional Express backend provides Ark answers and web search only when no reliable local match is found.

## Start locally

Requires Node.js 20 or newer.

```sh
npm ci
npm test
npm start
```

Open `http://localhost:3000/`. No API key is required. To enable AI answers, copy `.env.example` to `.env` and set `ARK_API_KEY` plus `ARK_MODEL` or `ARK_ENDPOINT_ID`. Never commit `.env`.

## Maintain data

**Edit `data/*.json`, not generated JavaScript.** Read [Data maintenance](docs/DATA.md) for field definitions, examples, image naming, validation, and safe updates.

```sh
npm run data -- validate
npm run data -- list inside --query church
npm run data -- show outside 4
npm run data -- add inside --file /tmp/new-record.json
npm run data -- update outside 4 --file /tmp/changes.json
npm run data -- delete inside 122 --confirm
```

Use the actual ID printed by `add` when updating or deleting. IDs are permanent and are never reused by the maintenance commands. All help, validation messages, and maintenance documentation are in English.

| Source | Purpose |
| --- | --- |
| `data/inside.json` | Inside events/documents and their coordinates |
| `data/outside.json` | Outside documents and field metadata |
| `data/discourse.json` | Chart values, keywords, rankings, and topic tables |
| `src/index.html` | Main page template and authored narrative |
| `src/js/` | Ordered source fragments for the existing views |
| `public/js/` | Shared browser utilities and independent components |
| `public/css/` | Existing component and device-specific styles |
| `lib/` | Data validation/normalization and the server/build route adapter |
| `server/`, `server.js` | Optional API, retrieval, model answers, and server routes |
| `scripts/` | Builds and maintenance commands |
| `tests/` | Data-write safety, route, chat, API, and UI regressions |

`npm run build:js` generates browser data, JavaScript bundles, page statistics, and the offline chat index. `public/index.html`, `public/js/generated/`, and legacy data compatibility scripts are ignored build output. Build before serving `public/` directly. `npm start` and `npm test` build automatically.

## Chat behavior

Chat searches page text/statistics, all Inside/Outside records, and Discourse chart/table data. Browser and server share the search and excerpt logic in `public/js/archive-search.js`. Source cards locate and highlight the matching event, document, section, or chart.

Queries support keywords, years, common word forms, and limited Chinese/Italian topic mappings. Local answers quote the original archive language and require a supported location target. When no locatable local answer is available, chat first requests an AI answer, then asks whether to search Google for the original question. AI replies are shown even without source cards. The old external-source and weak-web disclosure prompts are removed. Google opens in a new tab only after consent; results are viewed on Google and are not scraped back into chat.

Local matches return archive excerpts and source links immediately, without an API health check or AI request. Only a question without a locatable local answer triggers the same-origin API health check (cached for the page load) and, when available, an AI request. The server also returns locatable local matches without invoking AI; the legacy `/api/archive-answer` endpoint returns excerpts only. If AI is unavailable or cannot answer, chat offers the same Google search choice without claiming an AI answer. Refresh after changing API settings. Already-loaded local chat can work with the network disconnected; cold offline loading of the entire site, CDN resources, and map tiles is outside this feature.

## URLs and deployment

See [URL conventions](docs/URLS.md) for canonical paths, stable IDs, base paths, and compatibility behavior.

### GitHub Pages

Push reviewed source changes, then run **Publish GitHub Pages** from GitHub Actions. The workflow installs locked dependencies, runs tests, and builds `dist/` with direct-entry pages for supported routes. Generated assets do not need to be committed.

### Netlify

The included `netlify.toml` runs `npm run netlify:prepare` and publishes `public/`. Static archive chat works without environment variables. To enable the optional backend proxy, set `NETLIFY_RAILWAY_API_ORIGIN` to the public API origin, such as `https://your-api.up.railway.app`.

### Railway / Express

Deploy the repository with `npm start`. Set the optional Ark environment variables to enable model answers. The backend loads the same validated JSON and needs a restart/redeploy after data changes.

API endpoints: `GET /api/health`, `POST /api/chat`, `POST /api/archive-answer`, and `POST /api/weak-web-search`. Questions must be non-empty strings up to 4,000 characters; invalid inputs and unknown API routes return JSON errors.

## Review notes

See [Maintenance review](docs/REVIEW.md) for the concrete problems fixed, checks performed, and remaining limitations. Historical image catalogues in `event_data/` and the diagram in `diagram/` remain reference material; they are not editable application data sources.
