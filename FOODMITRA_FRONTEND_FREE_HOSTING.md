# FoodMitra Frontend Free Hosting

## What can be hosted as a static site

The Admin and Vendor web panels are built by Vite from `web-panel/` and emit
static assets into `web-panel/dist`. A static host such as Cloudflare Pages can
serve these files. The Customer and Rider applications are native Android/iOS
apps and are not deployed as static websites.

## Cloudflare Pages build settings

- Root/build directory: `web-panel`
- Build command: `npm ci && npm run build` (or `npm install && npm run build`
  if a lockfile is not present in the service root)
- Output directory: `dist`
- Add an SPA fallback rewrite to `/index.html`.
- Configure these build-time variables:

```env
VITE_API_BASE_URL=https://<backend-host>/api/2026
VITE_API_ORIGIN=https://<backend-host>
VITE_STATIC_BASE=https://<backend-host>
```

Keep the API and static origins HTTPS and configure the backend's `CLIENT_URL`
with the exact deployed panel origins. Static hosting does not host the API,
MongoDB, menu-import worker, sockets, or upload storage. A healthy static page
does not verify any of those services.

The Vite build completed during this audit. It emitted a warning that the
minified JavaScript bundle is larger than 500 kB; the generated main JavaScript
was about 2.8 MB (about 722 kB gzip). Several bundled video assets are also
large. This is a performance optimization item, not a build failure.

## Free-plan constraints

Cloudflare Pages Free currently documents 500 builds/month, one concurrent
build, a 20-minute build timeout, up to 20,000 files per site, and a 25 MiB
maximum individual static asset. Check the current limits before release.

## Deployment status

No Pages project or production domain was configured or deployed in this
environment. Static hosting deployment and CORS verification remain BLOCKED
on account access and the target production domain.

Reference: [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
