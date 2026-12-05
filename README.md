# libXp — Library Resource Harvester

libXp is an Express web application and HTTP API that collects supported file
links from one public library or resource page. It downloads the available
files, packages them into a ZIP archive, and streams the archive to the browser.

The current application exposes:

- `GET /` — libXp web interface
- `GET /health` — health check
- `POST /api/v2/harvest/` — harvest endpoint

## What libXp collects

libXp checks the submitted page for anchor links and downloads:

- PDF links (`.pdf`)
- DOCX links (`.docx`)
- Public Google Drive files from supported `/file/d/<id>`, `/open`,
  `/uc`, and `/download` URL forms

It does not crawl the rest of the website or follow page links recursively.
Private, signed-in, or confirmation-required resources are not supported.

## Requirements

- Node.js 22.12 or later
- pnpm 12.14.0 (the version declared in `package.json`)
- Google Chrome or Chromium

For local runs, the Puppeteer provider currently expects Chrome at:

```text
C:\Program Files (x86)\Google\Chrome\Application\chrome.exe
```

There is no environment variable override for that local executable path in the
current implementation. On Vercel, `process.env.VERCEL` switches the provider
to `@sparticuz/chromium` and starts Chromium from the package executable.

## Quick start

Install dependencies and start the server:

```sh
pnpm install
pnpm start
```

On Windows PowerShell, use `pnpm.cmd` if the pnpm shim is blocked:

```powershell
pnpm.cmd install
pnpm.cmd start
```

The server listens on port `8080` by default. Set `PORT` to use another port:

```dotenv
PORT=3000
```

Then open `http://localhost:8080/` or `http://localhost:3000/` when using the
example above.

Verify the server:

```sh
curl http://localhost:8080/health
```

```json
{ "success": true }
```

## Web interface

1. Open the landing page.
2. Enter a public HTTP or HTTPS resource-page URL.
3. Start the harvest.
4. Keep the tab open until the browser receives the ZIP.

The interface displays elapsed time and patience messages while the server
renders the page, discovers links, downloads files, and creates the archive.
It has no per-file or percentage progress.

## HTTP API

### `POST /api/v2/harvest/`

Send JSON containing the page URL:

```http
POST /api/v2/harvest/
Content-Type: application/json

{
  "url": "https://library.example.edu/resources"
}
```

### cURL example

```sh
curl -i \
  -X POST http://localhost:8080/api/v2/harvest/ \
  -H "Content-Type: application/json" \
  -d '{"url":"https://library.example.edu/resources"}'
```

To save a successful response as a file:

```sh
curl -D harvest-headers.txt \
  -o harvest-response.bin \
  -X POST http://localhost:8080/api/v2/harvest/ \
  -H "Content-Type: application/json" \
  -d '{"url":"https://library.example.edu/resources"}'
```

Inspect the headers before treating `harvest-response.bin` as an archive:
successful responses contain `application/zip`, while no-file and error
responses contain JSON.

### Successful ZIP response

```http
HTTP/1.1 200 OK
Content-Type: application/zip
Content-Disposition: attachment; filename=library_example_edu-resources.zip
X-Harvest-File-Count: 2
X-Harvest-Message: Downloaded 2 file(s).
```

- `X-Harvest-File-Count` — number of files placed in the ZIP
- `X-Harvest-Message` — success, partial-success, or no-file summary
- `Content-Disposition` — suggested archive filename

If some files fail while others succeed, the API still returns the ZIP and
reports the partial result. If all downloads fail, the API returns `500`.

### Response statuses

| Status | Response |
|---|---|
| `200` | ZIP archive when at least one file is downloaded |
| `200` | JSON no-link result when the page has no supported links |
| `400` | Missing URL or blocked/invalid outbound destination |
| `429` | Express rate limit exceeded |
| `500` | Page scraping, download, archive, or streaming failure |

No-file response example:

```json
{
  "message": "No downloadable PDF, DOCX, or public Google Drive file links were found."
}
```

Missing URL example:

```json
{
  "message": "A URL is required."
}
```

## URL and outbound-access policy

Only public HTTP(S) destinations using port 80 or 443 are accepted. The
harvester rejects:

- Unsupported protocols
- URLs with username or password credentials
- Non-standard ports
- Localhost and reserved hostnames
- Hostnames whose DNS records resolve to private or reserved addresses

The policy covers the submitted page, Chromium navigation and subrequests,
redirects, and direct file downloads.

Chromium uses a loopback-bound outbound proxy that resolves destinations and
connects to the resolved public address. Direct downloads use checked DNS
lookups and revalidate every redirect destination. Redirect chains are limited
to five hops, and cross-origin redirects do not receive cookies, authorization,
or the original referrer.

This policy prevents server-side requests to local and private networks. Do not
remove or weaken it to make localhost-based harvesting tests pass.

## Architecture

```text
Browser
  └─ src/view/ (static HTML, CSS, and browser JavaScript)
      └─ POST /api/v2/harvest/
          └─ Express app and routes
              └─ scraper controller
                  └─ scraping service
                      ├─ outbound-access service
                      ├─ browser/Puppeteer provider
                      ├─ Axios download provider
                      ├─ local temporary storage
                      └─ archiver provider
```

### Important directories

| Path | Responsibility |
|---|---|
| `src/index.js` | Loads environment configuration and starts Express |
| `src/app.js` | Middleware, route mounts, static files, and `/health` |
| `src/routes.js` | API route composition |
| `src/api/v2/routes/` | v2 Express route definitions |
| `src/controllers/` | HTTP validation, status codes, headers, and streaming |
| `src/services/scraping/` | Harvest orchestration and supported-link selection |
| `src/infrastructure/network/` | Public-destination validation and outbound proxy |
| `src/infrastructure/browser/` | Puppeteer lifecycle and page/download integration |
| `src/infrastructure/api/` | Axios file-download adapter and redirect handling |
| `src/infrastructure/storage/` | Temporary-directory and filesystem operations |
| `src/infrastructure/archive/` | ZIP creation and archive streaming |
| `src/infrastructure/htmlParser/` | Cheerio adapter; not used by the active harvest flow |
| `src/lib/` | Filename and URL helpers |
| `src/view/` | Landing page, styles, and browser-side harvest behavior |

Keep third-party scraping and download integrations behind infrastructure
providers. The controller owns the HTTP contract, while the scraping service
coordinates harvesting without constructing HTTP responses or raw ZIP streams.

`src/api/v1/` contains legacy code. The normal start command does not mount v1
routes.

## Runtime behavior

- Puppeteer waits up to 30 seconds for `networkidle0`.
- Failed browser-page loads are retried five times, with a two-second delay
  between attempts.
- Download requests use a 60-second timeout.
- Redirects are limited to five hops.
- Candidate links are deduplicated and downloaded sequentially.
- HTML responses are rejected as downloads, including sign-in and Drive
  confirmation pages.
- Temporary folders use the operating-system temp directory and the
  `folio-harvest-` prefix.
- Completed harvests normally remove staging files when the archive stream is
  closed. A process crash may leave temporary files behind.

## Troubleshooting

### Public-page policy error

If the API returns
`Only public HTTP(S) pages and files can be harvested.`, verify that:

- The URL uses HTTP or HTTPS.
- The URL uses port 80 or 443.
- The hostname is not local or reserved.
- Every DNS result resolves to a public address.

### No downloadable links found

The submitted page must contain direct PDF or DOCX links or a supported public
Google Drive URL. libXp does not search additional pages.

### Google Drive file skipped or failed

The file must be publicly downloadable without signing in or completing a
Google Drive confirmation step.

### Chromium cannot launch

For a local run, install Chrome in the Windows path used by
`src/infrastructure/browser/providers/puppeteer.js`. The provider also supports
Vercel by detecting `VERCEL` and using `@sparticuz/chromium`.

The project is native ES modules; Node.js must support `import` syntax and
Puppeteer's launcher requirements.

### The ZIP does not appear

Keep the tab open until the request completes. If no download starts, inspect
the browser's downloads list and download-location settings. The server does
not retain completed archives for later retrieval.

## Developing and testing

Run the Jest suite:

```sh
pnpm test
```

The tests run in-band and use Node VM support for ES modules:

- `tests/app.test.js` covers static serving, health, validation, ZIP metadata,
  no-link responses, blocked destinations, and generic failures.
- `tests/puppeteer-provider.test.js` covers browser-provider behavior with
  mocked dependencies.

The app tests mock the scraping service and do not make external network
requests or launch Chromium. Use mocks or a controlled public staging site for
browser/download integration tests; do not use loopback destinations as
successful harvest fixtures.

Before submitting a change:

1. Keep the v2 HTTP contract and ZIP headers in mind.
2. Add focused tests for new behavior.
3. Add blocked-destination and redirect coverage for network changes.
4. Update this README and the landing-page FAQ metadata for user-facing changes.
5. Run `pnpm test` and `git diff --check`.

## Deployment notes

- The API has no authentication.
- The in-memory Express rate limiter allows 100 requests per 15-minute window.
- `cors()` allows cross-origin requests by default.
- `trust proxy` is set to `1`; configure it for the actual reverse-proxy
  topology.
- Use a shared rate-limit store for multiple app instances.
- The Puppeteer configuration launches Chromium with `--no-sandbox`.
- Run in an isolated, least-privilege environment and retain host and network
  egress controls.
- The loopback outbound proxy must not be exposed publicly.
- Source URLs may appear in server logs when downloads fail. Avoid placing
  secrets or credentials in submitted URLs.

`vercel.json` includes the Sparticuz Chromium binaries in serverless function
bundles. Vercel deployment still requires a compatible Node runtime and
adequate function memory and timeout limits for Chromium and archive
generation.

## Metadata

The static landing page includes title and description tags, Open Graph and
Twitter metadata, a `WebApplication` JSON-LD block, and a `FAQPage` JSON-LD
block. Keep FAQ JSON-LD synchronized with the visible FAQ copy. Deployment-specific
canonical and social URLs require a public domain.

## License

The repository's `LICENSE` file contains GNU General Public License version 3.
The `package.json` metadata declares `ISC`. Reconcile those license declarations
before publishing or redistributing the project.
