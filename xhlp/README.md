# xhlp

**Zero-dependency, storage-agnostic Android XML-to-HTML layout preview engine.**

`xhlp` renders Android layout XML (and `@string/`, `@color/`, `@dimen/`, `@style/`, `@drawable/`, `@mipmap/`, `@layout/` includes, `<merge>`, `<menu>`, dark mode `values-night`) directly to clean HTML/CSS with **zero default UI chrome** — no toolbars, no buttons, no device bezels, no sidebars.

Embed it anywhere: browsers, Android WebView, Acode plugins, Electron, VS Code extensions, iframes, or Node.js.

## Install

```bash
npm install xhlp
```

## Quick Start

### 1. Render a standalone XML string (no filesystem required)

```js
import { renderXml, renderDocument } from 'xhlp';

const { html, statusBarColor } = await renderXml(`
  <LinearLayout
      xmlns:android="http://schemas.android.com/apk/res/android"
      android:layout_width="match_parent"
      android:layout_height="match_parent"
      android:orientation="vertical"
      android:padding="20dp">
    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Hello xhlp"
        android:textSize="22sp"
        android:textStyle="bold" />
  </LinearLayout>
`, { width: 360, height: 640 });

// Or generate a complete zero-chrome HTML5 document (for iframe.srcdoc / Android WebView)
const fullHtml = await renderDocument(xml, { width: 360, height: 640, darkMode: false });
```

### 2. Mount directly in any browser DOM container (zero extra buttons)

```js
import { mount, createMemoryFS } from 'xhlp';

const fs = createMemoryFS({
  '/app/src/main/res/values/strings.xml': '<resources><string name="app_name">Demo</string></resources>',
  '/app/src/main/res/values/colors.xml': '<resources><color name="brand">#6200EE</color></resources>'
});

const host = mount('#preview', {
  fs,
  width: 360,
  height: 640
});

await host.init('/app/src/main/res');
await host.render(layoutXml);

// Control everything programmatically with your own UI (if desired):
await host.setTheme('dark');
await host.setSize(412, 915);
host.setOpenDrawer('start');
```

### 3. Plug in ANY custom FileSystem (IndexedDB, REST, ZIP, Electron, Acode)

```js
import { createXHLP } from 'xhlp';

const customFS = {
  async exists(path) { /* return boolean */ },
  async readFile(path, encoding) { /* 'utf-8' | 'dataurl' | 'arraybuffer' */ },
  async listDir(dirPath) { /* return string[] */ },
  async toDisplayUrl(path, ext) { /* return data:/blob:/https: URL or null */ }
};

const engine = createXHLP({ fs: customFS });
await engine.init('/my-android-app/app/src/main/res/layout/activity_main.xml');
const { html } = await engine.renderLayout('activity_main');
```

### 4. Android WebView / iframe hosting

Include `dist/xhlp.global.js` (exposes `window.XHLP`) or import from `xhlp/webview`:

```html
<div id="app"></div>
<script src="xhlp.global.js"></script>
<script>
  const bridge = XHLP.createWebViewBridge('#app', { fillContainer: true });
</script>
```

From Android (Kotlin):

```kotlin
webView.evaluateJavascript(
  """window.XHLPBridge.send({ action: "render", xml: ${jsonXml}, darkMode: false })""",
  null
)
```

From an iframe parent:

```js
iframe.contentWindow.postMessage({
  target: 'xhlp',
  id: 1,
  action: 'render',
  xml: layoutXml
}, '*');
```

### 5. Node.js filesystem (`xhlp/node`)

```js
import { createXHLP, createNodeFS } from 'xhlp/node';

const engine = createXHLP({ fs: createNodeFS({ baseDir: './my-android-app' }) });
await engine.init('app/src/main/res');
const htmlDoc = await engine.renderDocument(await engine.resolver.getLayout('activity_main'));
```

### 6. Acode plugin adapter (`xhlp/adapters/acode`)

```js
import { createXHLP } from 'xhlp';
import { createAcodeFS } from 'xhlp/adapters/acode';

const engine = createXHLP({ fs: createAcodeFS() });
```

## Subpath Exports

| Import | Purpose |
| --- | --- |
| `xhlp` | Core engine, `mount()`, `renderXml()`, `renderDocument()`, `createMemoryFS()`, `createWebViewBridge()` |
| `xhlp/webview` | Lightweight WebView / iframe bridge entry |
| `xhlp/node` | Node.js adapter (`createNodeFS()`) + core API |
| `xhlp/adapters/memory` | Standalone in-memory VFS adapter |
| `xhlp/adapters/acode` | Acode `fsOperation` / `toInternalUrl` adapter |
| `xhlp/styles.css` | Minimal pure Android layout base stylesheet (no chrome/buttons) |

## Publishing

```bash
npm run build
npm test
npm publish
```

## License

MIT
