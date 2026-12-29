# XHLN — XML Hybrid Layout Native

Standalone hybrid preview engine sibling to `xhlp/`:

- **`xhlp/`** — Offline, zero-server XML-to-HTML rendering engine.
- **`xhln/`** — Resolves Android XML + resources locally (`@string`, `@color`, `@dimen`, `@style`, `?attr`, `<include>`, `@drawable` including real base64 images), sends a clean **Resolved JSON Tree** to the companion Android server (`external/`), and renders the **real native Android bitmap + interactive hit-test & Blueprint overlay** inside your editor canvas.

## Protocol (`127.0.0.1:38471`)

- `GET /v1/health` — Server status, API level, supported views.
- `POST /v1/render` — Inflates, measures, lays out, returns ViewTree `boundsDp` + Base64 PNG/WebP bitmap.
- `POST /v1/measure` — Fast geometry-only pass (skips bitmap encoding).
- `POST /v1/clear` — Clears drawable/bitmap caches.

Header: `X-XHLN-Token: <pairing-token>`.

## Usage

```js
import { NativePreviewEngine, createMemoryFS } from 'xhln';

const engine = new NativePreviewEngine({
  host: '127.0.0.1',
  port: 38471,
  token: 'YOUR_PAIRING_TOKEN',
  width: 360,
  height: 800
});

const result = await engine.render(xmlString);
// result.html -> XHLP-style bitmap + hit-test overlay fragment
// result.nodes -> real native Android boundsDp tree
// result.blueprintSolver -> BlueprintRenderer-compatible nodeMap
```
