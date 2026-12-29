# XHLN Companion Server (`external/`)

Standalone Android app built via GitHub Actions. **Not** part of the Acode plugin bundle or `xhlp/`/`xhln/` JS packages.

This app intentionally contains **no preview screen** — it runs a localhost-only HTTP server (`127.0.0.1:38471`) that receives resolved JSON layout trees + base64 images from **`xhln/`**, inflates real Android Views, executes native `measure()` and `layout()`, and returns exact `boundsDp` + PNG/WebP bitmap back to your editor canvas.

## Build APK via GitHub Actions

1. Push the contents of `external/` to a separate GitHub repository (with `.github/workflows/build-android.yml` at the repo root).
2. Open the **Actions** tab and run **Build XHLN Companion Server APK** (automatically triggered on push to `main`/`master` or manually via `workflow_dispatch`).
3. Download the artifact **`xhln-companion-debug-apk`** (or release), install on your phone, tap **Start Server**, and copy the **Pairing Token** (`X-XHLN-Token`) into your editor/`xhln` settings.

## Endpoints

- `GET  /v1/health` — Server status, version, API level.
- `POST /v1/render` — Native inflate, measure, layout, ViewTree bounds + PNG/WebP bitmap.
- `POST /v1/measure` — Fast geometry-only pass (no bitmap encoding).
- `POST /v1/clear` — Evicts cached drawable bitmaps.

Requires header: `X-XHLN-Token: <token>` (except `/v1/health`).
