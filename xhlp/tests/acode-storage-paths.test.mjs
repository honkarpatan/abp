import test from 'node:test';
import assert from 'node:assert/strict';
import { createAcodeFS } from '../src/adapters/acodeFS.js';

test('acodeFS handles /sdcard, /storage/self/primary, and fallback candidate', async () => {
    const tried = [];
    const adapter = createAcodeFS({
        fs: (uri) => ({
            async exists() {
                tried.push(uri);
                return uri.startsWith('file:///sdcard/MyApp/res/values/strings.xml');
            },
            async readFile() {
                return '<resources><string name="ok">1</string></resources>';
            },
            async lsDir() { return []; },
        }),
    });

    assert.equal(adapter.normalizePath('/sdcard/MyApp/res/layout/main.xml'), '/storage/emulated/0/MyApp/res/layout/main.xml');
    assert.equal(adapter.normalizePath('/storage/self/primary/MyApp/res/layout/main.xml'), '/storage/emulated/0/MyApp/res/layout/main.xml');
    assert.equal(await adapter.exists('/storage/emulated/0/MyApp/res/values/strings.xml'), true);
    assert.ok(tried.includes('file:///storage/emulated/0/MyApp/res/values/strings.xml'));
    assert.ok(tried.includes('file:///sdcard/MyApp/res/values/strings.xml'));
});

test('acodeFS handles SD card volume URIs (acode-colon and saf-doc)', async () => {
    const safUri = 'content://com.android.externalstorage.documents/tree/1234-5678%3AMyApp::1234-5678:MyApp/app/src/main/res/layout/main.xml';
    const seen = [];
    const adapter = createAcodeFS({
        fs: (uri) => ({
            async exists() {
                seen.push(uri);
                return uri.startsWith('content://com.android.externalstorage.documents/tree/1234-5678%3AMyApp::1234-5678:');
            },
            async readFile() {
                seen.push(uri);
                if (!uri.startsWith('content://com.android.externalstorage.documents/tree/1234-5678%3AMyApp::1234-5678:')) return null;
                return '<resources><color name="brand">#112233</color></resources>';
            },
            async lsDir() { return ['colors.xml']; },
        }),
    });

    assert.equal(
        adapter.normalizePath(safUri),
        '/storage/1234-5678/MyApp/app/src/main/res/layout/main.xml'
    );
    assert.equal(adapter.normalizePath('1234-5678:MyApp/res/drawable'), '/storage/1234-5678/MyApp/res/drawable');
    const txt = await adapter.readFile('/storage/1234-5678/MyApp/app/src/main/res/values/colors.xml', 'utf-8');
    assert.ok(txt.includes('#112233'));
    assert.ok(seen.some((u) => u.includes('::1234-5678:MyApp/app/src/main/res/values/colors.xml')));
});

test('acodeFS handles Termux storage, home: alias, acode-colon-abs, and saf-doc-abs URIs', async () => {
    const termuxColon = 'content://com.termux.documents/tree/%2Fdata%2Fdata%2Fcom.termux%2Ffiles%2Fhome::/data/data/com.termux/files/home/DemoApp/res/layout/main.xml';
    const seen = [];
    const adapter = createAcodeFS({
        fs: (uri) => ({
            async exists() {
                seen.push(uri);
                return uri.startsWith('content://com.termux.documents/tree/') || uri.startsWith('file:///data/user/0/com.termux/');
            },
            async readFile() {
                return '<resources><string name="termux">Hi</string></resources>';
            },
            async lsDir() {
                seen.push(uri);
                if (!uri.startsWith('content://com.termux.documents/tree/')) return [];
                return ['ic_logo.xml'];
            },
        }),
    });

    assert.equal(
        adapter.normalizePath(termuxColon),
        '/data/data/com.termux/files/home/DemoApp/res/layout/main.xml'
    );
    assert.equal(
        adapter.normalizePath('home:DemoApp/res/drawable'),
        '/data/data/com.termux/files/home/DemoApp/res/drawable'
    );
    assert.equal(
        adapter.normalizePath('content://com.termux.documents/tree/%2Fdata%2Fdata%2Fcom.termux%2Ffiles%2Fhome/document/%2Fdata%2Fdata%2Fcom.termux%2Ffiles%2Fhome%2FDemoApp%2Fres%2Flayout%2Fmain.xml'),
        '/data/data/com.termux/files/home/DemoApp/res/layout/main.xml'
    );

    const list = await adapter.listDir('/data/data/com.termux/files/home/DemoApp/res/drawable');
    assert.deepEqual(list, ['ic_logo.xml']);
    assert.ok(seen.some((u) => u.startsWith('content://com.termux.documents/tree/')));

    // Verify acode-colon-abs alone works when provider requires `::`
    const colonOnlySeen = [];
    const colonAdapter = createAcodeFS({
        fs: (uri) => ({
            async exists() { return uri.includes('::/data/data/com.termux/files/home/'); },
            async readFile() { return null; },
            async lsDir() {
                colonOnlySeen.push(uri);
                return uri.includes('::/data/data/com.termux/files/home/') ? ['ic_logo.xml'] : [];
            },
        }),
    });
    colonAdapter.normalizePath(termuxColon);
    const colonList = await colonAdapter.listDir('/data/data/com.termux/files/home/DemoApp/res/drawable');
    assert.deepEqual(colonList, ['ic_logo.xml']);
    assert.ok(colonOnlySeen.some((u) => u.includes('::/data/data/com.termux/files/home/DemoApp/res/drawable')));
});

test('acodeFS safeDecode does not throw on malformed percent encoding', () => {
    const adapter = createAcodeFS();
    assert.equal(
        adapter.normalizePath('/storage/emulated/0/My%ZZApp/res/layout/main.xml'),
        '/storage/emulated/0/My%ZZApp/res/layout/main.xml'
    );
});
