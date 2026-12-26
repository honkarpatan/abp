import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

import {
    createXHLP,
    renderXml,
    renderDocument,
    createMemoryFS,
    normalizeFSAdapter,
    ENGINE_STYLES,
    getEngineStyles
} from '../src/index.js';
import { createNodeFS } from '../src/node.js';
import { createAcodeFS } from '../src/adapters/acodeFS.js';
import { createWebViewBridge } from '../src/webview.js';

test('renders pure Android XML without any filesystem or native DOMParser', async () => {
    const xml = `
        <LinearLayout
            xmlns:android="http://schemas.android.com/apk/res/android"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:orientation="vertical"
            android:padding="16dp">
            <TextView
                android:id="@+id/title"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Standalone Engine"
                android:textSize="20sp"
                android:textStyle="bold" />
        </LinearLayout>
    `;

    const res = await renderXml(xml, { width: 360, height: 640 });
    assert.ok(res.html.includes('Standalone Engine'));
    assert.ok(res.html.includes('id="title"'));
    // Must contain ZERO default UI chrome buttons/toolbars/bezels
    assert.equal(res.html.includes('preview-toolbar'), false);
    assert.equal(res.html.includes('device-frame'), false);
    assert.equal(res.html.includes('btn-refresh'), false);
    assert.equal(res.html.includes('hardware-camera'), false);
});

test('renderDocument emits a clean zero-chrome standalone HTML5 page', async () => {
    const xml = `<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent"><TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="WebView Ready"/></FrameLayout>`;
    const doc = await renderDocument(xml, { title: 'My Preview', darkMode: true });
    assert.ok(doc.startsWith('<!doctype html>'));
    assert.ok(doc.includes('<title>My Preview</title>'));
    assert.ok(doc.includes('data-theme="dark"'));
    assert.ok(doc.includes('WebView Ready'));
    assert.equal(doc.includes('<button'), false);
    assert.equal(doc.includes('preview-toolbar'), false);
    assert.equal(ENGINE_STYLES.includes('preview-toolbar'), false);
    assert.equal(getEngineStyles({ tag: true }).startsWith('<style'), true);
});

test('MemoryFS resolves strings, colors, dimens, values-night, includes, vector XML, and binary PNGs', async () => {
    // Minimal 1x1 transparent PNG bytes
    const pngBytes = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
        0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
        0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
        0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
        0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82
    ]);

    const mem = createMemoryFS({
        '/app/src/main/AndroidManifest.xml': `<manifest><application android:theme="@style/Theme.Demo"/></manifest>`,
        '/app/src/main/res/values/strings.xml': `<resources><string name="greeting">Hello Memory</string></resources>`,
        '/app/src/main/res/values/colors.xml': `<resources><color name="brand">#112233</color><color name="surface">#FFFFFF</color></resources>`,
        '/app/src/main/res/values-night/colors.xml': `<resources><color name="surface">#101010</color></resources>`,
        '/app/src/main/res/values/dimens.xml': `<resources><dimen name="pad">24dp</dimen></resources>`,
        '/app/src/main/res/values/styles.xml': `<resources><style name="Theme.Demo"><item name="colorPrimary">@color/brand</item></style></resources>`,
        '/app/src/main/res/layout/header.xml': `<TextView xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="@string/greeting"/>`,
        '/app/src/main/res/drawable/badge.xml': `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"><path android:fillColor="#FF0000" android:pathData="M12,2L22,22L2,22Z"/></vector>`,
        '/app/src/main/res/drawable/dot.png': pngBytes
    });

    const engine = createXHLP({ fs: mem });
    await engine.init('/app/src/main/res/layout/activity_main.xml');

    assert.equal(engine.resolver.resolveString('@string/greeting'), 'Hello Memory');
    assert.equal(engine.resolver.resolveColor('@color/brand'), '#112233');
    assert.equal(engine.resolver.resolveColor('@color/surface'), '#FFFFFF');
    assert.equal(engine.resolver.resolveDimen('@dimen/pad'), '24dp');

    const vector = await engine.resolver.resolveDrawable('@drawable/badge');
    assert.equal(vector.type, 'svg');
    const bitmap = await engine.resolver.resolveDrawable('@drawable/dot');
    assert.equal(bitmap.type, 'bitmap');
    assert.ok(bitmap.value.startsWith('data:image/png;base64,'));

    const layoutXml = `
        <LinearLayout
            xmlns:android="http://schemas.android.com/apk/res/android"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:orientation="vertical"
            android:background="@color/surface"
            android:padding="@dimen/pad">
            <include layout="@layout/header"/>
            <ImageView android:layout_width="24dp" android:layout_height="24dp" android:src="@drawable/badge"/>
        </LinearLayout>
    `;
    const light = await engine.render(layoutXml, 360, 640);
    assert.ok(light.html.includes('Hello Memory'));
    assert.ok(light.html.includes('#FFFFFF'));

    // Switching dark mode reloads values-night
    await engine.setDarkMode(true, { reload: true });
    assert.equal(engine.resolver.resolveColor('@color/surface'), '#101010');
});

test('custom pluggable FileSystemAdapter works without touching Acode APIs', async () => {
    const store = new Map([
        ['/custom/res/values/strings.xml', '<resources><string name="title">Custom VFS</string></resources>'],
        ['/custom/res/layout/main.xml', '<TextView xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="@string/title"/>']
    ]);

    const calls = [];
    const customFS = {
        name: 'my-storage',
        async exists(p) {
            calls.push(`exists:${p}`);
            if (store.has(p)) return true;
            const prefix = p.endsWith('/') ? p : `${p}/`;
            return Array.from(store.keys()).some((k) => k.startsWith(prefix));
        },
        async readFile(p) {
            calls.push(`read:${p}`);
            return store.get(p) ?? null;
        },
        async listDir(dir) {
            const prefix = dir.endsWith('/') ? dir : `${dir}/`;
            return Array.from(store.keys())
                .filter((k) => k.startsWith(prefix))
                .map((k) => k.slice(prefix.length).split('/')[0]);
        }
    };

    const engine = createXHLP({ fs: customFS });
    await engine.init('/custom/res');
    const res = await engine.renderLayout('main', 360, 640);
    assert.ok(res.html.includes('Custom VFS'));
    assert.ok(calls.some((c) => c.includes('strings.xml')));
});

test('normalizeFSAdapter supports invalid adapter rejection and legacy fs(path) functions', async () => {
    assert.throws(() => normalizeFSAdapter({}), TypeError);

    const legacy = normalizeFSAdapter((p) => ({
        async exists() { return p.endsWith('ok.xml'); },
        async readFile() { return '<resources/>'; },
        async lsDir() { return [{ name: 'ok.xml' }]; }
    }));
    assert.equal(await legacy.exists('/res/values/ok.xml'), true);
    assert.equal(await legacy.exists('/res/values/missing.xml'), false);
    assert.deepEqual(await legacy.listDir('/res/values'), ['ok.xml']);
});

test('createNodeFS loads real Android project resources from disk', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'xhlp-node-'));
    try {
        const valuesDir = path.join(tmp, 'app/src/main/res/values');
        const layoutDir = path.join(tmp, 'app/src/main/res/layout');
        await fs.mkdir(valuesDir, { recursive: true });
        await fs.mkdir(layoutDir, { recursive: true });
        await fs.writeFile(path.join(valuesDir, 'strings.xml'), '<resources><string name="disk_text">From Disk</string></resources>');
        await fs.writeFile(path.join(layoutDir, 'screen.xml'), '<TextView xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="@string/disk_text"/>');

        const engine = createXHLP({ fs: createNodeFS({ baseDir: tmp }) });
        await engine.init('app/src/main/res');
        const out = await engine.renderLayout('screen', 360, 640);
        assert.ok(out.html.includes('From Disk'));
    } finally {
        await fs.rm(tmp, { recursive: true, force: true });
    }
});

test('createAcodeFS normalizes content://primary: URIs and calls Acode fs + toInternalUrl', async () => {
    const seen = [];
    const adapter = createAcodeFS({
        fs: (uri) => {
            seen.push(uri);
            return {
                async exists() { return true; },
                async readFile() { return '<resources/>'; },
                async lsDir() { return [{ name: 'strings.xml' }]; }
            };
        },
        toInternalUrl: async (uri) => `https://localhost/__acode__/${uri}`
    });

    const normalized = adapter.normalizePath('content://com.android.externalstorage.documents/tree/primary%3AProjects%2FMyApp');
    assert.equal(normalized, '/storage/emulated/0/Projects/MyApp');
    assert.equal(await adapter.exists('content://x/primary%3ADemo%2Fres%2Fvalues%2Fstrings.xml'), true);
    assert.ok(seen[0].startsWith('file:///storage/emulated/0/Demo/res/values/strings.xml'));
    assert.equal(await adapter.toDisplayUrl('/storage/emulated/0/a.png', 'png'), 'https://localhost/__acode__/file:///storage/emulated/0/a.png');
});

test('createWebViewBridge handles full JSON command protocol', async () => {
    const events = [];
    const mockController = (() => {
        const engine = createXHLP({ fs: createMemoryFS() });
        let state = { width: 360, height: 640, darkMode: false };
        return {
            engine,
            async init(p) { await engine.init(p); return this; },
            async render(xml) { return await engine.render(xml, state.width, state.height); },
            async renderLayout(name) { return await engine.renderLayout(name, state.width, state.height); },
            async setTheme(t) { state.darkMode = t === 'dark' || t === true; await engine.setDarkMode(state.darkMode, { reload: Boolean(engine.context.resPath) }); return { darkMode: state.darkMode }; },
            async setSize(w, h) { state.width = w; state.height = h; return state; },
            async setFilesystem(f, p) { engine.setFilesystem(f); if (p) await engine.init(p); return { ok: true }; },
            setOpenDrawer(g) { return g === 'start'; },
            getState() { return { ...state, resPath: engine.context.resPath }; },
            getLogs() { return []; },
            clearLogs() {},
            destroy() {}
        };
    })();

    const bridge = createWebViewBridge(mockController, {
        window: null,
        onMessage: (m) => events.push(m)
    });

    await bridge.send({
        id: 1,
        action: 'setFiles',
        files: {
            '/app/src/main/res/values/strings.xml': '<resources><string name="wv">Bridge OK</string></resources>',
            '/app/src/main/res/layout/home.xml': '<TextView xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="@string/wv"/>'
        },
        initPath: '/app/src/main/res'
    });

    const rendered = await bridge.send({ id: 2, action: 'renderLayout', name: 'home' });
    assert.equal(rendered.ok, true);
    assert.ok(rendered.result.html.includes('Bridge OK'));

    const drawer = await bridge.send({ id: 3, action: 'setOpenDrawer', gravity: 'start' });
    assert.equal(drawer.result.opened, true);

    const sized = await bridge.send({ id: 4, action: 'setSize', width: 412, height: 915 });
    assert.equal(sized.result.width, 412);

    const unknown = await bridge.send({ id: 5, action: 'nope' });
    assert.equal(unknown.ok, false);
    assert.ok(events.length >= 5);
});

test('built dist ESM and CJS bundles load cleanly', async () => {
    const esm = await import('../dist/xhlp.esm.js');
    assert.equal(typeof esm.createXHLP, 'function');
    assert.equal(typeof esm.mount, 'function');
    assert.equal(typeof esm.createMemoryFS, 'function');
    assert.equal(typeof esm.createWebViewBridge, 'function');

    const cjs = require('../dist/xhlp.cjs');
    assert.equal(typeof cjs.createXHLP, 'function');
    assert.equal(typeof cjs.renderDocument, 'function');

    const nodeCjs = require('../dist/node.cjs');
    assert.equal(typeof nodeCjs.createNodeFS, 'function');

    const css = await fs.readFile(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../dist/xhlp.css'), 'utf-8');
    assert.ok(css.includes('.xhlp-root'));
    assert.equal(css.includes('.preview-toolbar'), false);
});
