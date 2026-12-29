import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PreviewEngine } from '../src/core/PreviewEngine.js';
import { createAcodeFS } from '../src/adapters/acodeFS.js';
import { TextMeasurer } from '../src/text/TextMeasurer.js';

const USER_XML = `<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@color/background"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/welcome"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="@string/welcome_message"
        android:textColor="@color/primary"
        android:textSize="24dp"
        android:textStyle="bold"
        app:layout_constraintBottom_toBottomOf="parent"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toTopOf="parent" />

</androidx.constraintlayout.widget.ConstraintLayout>`;

const COLORS_XML = `<resources>
    <color name="primary">#6200EE</color>
    <color name="primary_variant">#3700B3</color>
    <color name="secondary">#03DAC6</color>
    <color name="background">#F5F5F5</color>
    <color name="white">#FFFFFF</color>
    <color name="black">#000000</color>
</resources>`;

const STRINGS_XML = `<resources>
    <string name="app_name">Apreview</string>
    <string name="welcome_message">Hello Android!</string>
</resources>`;

test('createAcodeFS retries Acode tree::doc SAF URI when file:// fails and resolves strings + colors', async () => {
    const safBase = 'content://com.android.externalstorage.documents/tree/primary%3AProjects::primary:Projects/Apreview/app/src/main/res';
    const files = {
        [`${safBase}/values/colors.xml`]: COLORS_XML,
        [`${safBase}/values/strings.xml`]: STRINGS_XML
    };
    const mockFs = (uri) => ({
        async exists() {
            return uri === safBase || uri === `${safBase}/values` || uri in files;
        },
        async readFile() {
            if (uri.startsWith('file://')) throw new Error('EACCES: Scoped storage denied');
            if (!(uri in files)) throw new Error('ENOENT');
            return files[uri];
        },
        async lsDir() {
            if (uri === `${safBase}/values`) return [{ name: 'colors.xml' }, { name: 'strings.xml' }];
            return [];
        }
    });

    const engine = new PreviewEngine({ fs: createAcodeFS({ fs: mockFs }) });
    await engine.init(`${safBase}/layout/activity_main.xml`);
    const out = await engine.render(USER_XML, 412, 891);

    assert.ok(out.html.includes('Hello Android!'), 'welcome_message should resolve from strings.xml');
    assert.ok(!out.html.includes('@string/welcome_message'));
    assert.match(out.html, /background-color:\s*#F5F5F5/i, '@color/background should resolve');
    assert.match(out.html, /color:\s*#6200EE/i, '@color/primary should resolve');
    assert.ok(!out.html.includes('#A4A4A4'), 'must not fall back to unresolved #A4A4A4');
    assert.equal(engine.resolver.getAppName(), 'Apreview');
});

test('Acode flaky exists() and failing listDir() still resolve res/values via SAF document URI probe', async () => {
    const prefix = 'content://com.android.externalstorage.documents/tree/primary%3AApreview/document/';
    const mkSaf = (rel) => `${prefix}${encodeURIComponent(`primary:Apreview/app/src/main/res/${rel}`)}`;
    const files = {
        [mkSaf('values/colors.xml')]: COLORS_XML,
        [mkSaf('values/strings.xml')]: STRINGS_XML
    };
    const mockFs = (uri) => ({
        async exists() { return false; }, // simulate flaky Acode exists()
        async readFile() {
            if (!(uri in files)) throw new Error('ENOENT');
            return files[uri];
        },
        async listDir() { throw new Error('unsupported'); }
    });

    const adapter = createAcodeFS({ fs: mockFs });
    const engine = new PreviewEngine({ fs: adapter });
    await engine.init(mkSaf('layout/activity_main.xml'));
    const out = await engine.render(USER_XML, 412, 891);

    assert.ok(out.html.includes('Hello Android!'));
    assert.match(out.html, /background-color:\s*#F5F5F5/i);
    assert.match(out.html, /color:\s*#6200EE/i);
});

test('createAcodeFS resolves globalThis.acode lazily and supports listDir() fallback', async () => {
    const prev = globalThis.acode;
    try {
        delete globalThis.acode;
        const adapter = createAcodeFS();
        globalThis.acode = {
            require(mod) {
                if (mod === 'fs') {
                    return () => ({
                        async exists() { return true; },
                        async readFile() { return STRINGS_XML; },
                        async listDir() { return [{ url: 'content://x/primary:Demo/res/values/strings.xml' }]; }
                    });
                }
                return null;
            }
        };
        const names = await adapter.listDir('/storage/emulated/0/Demo/res/values');
        assert.deepEqual(names, ['strings.xml']);
    } finally {
        if (prev === undefined) delete globalThis.acode;
        else globalThis.acode = prev;
    }
});

test('ConstraintLayout wrap_content TextView uses fit-content and TextMeasurer matches Roboto sans-serif', async () => {
    const measurer = new TextMeasurer();
    assert.equal(measurer.fontMap['sans-serif'], 'Roboto, sans-serif');

    const engine = new PreviewEngine();
    const out = await engine.render(USER_XML, 412, 891);
    const match = out.html.match(/<div[^>]*id="welcome"[^>]*style="([^"]*)"/);
    assert.ok(match, 'welcome TextView should render');
    const style = match[1];
    assert.match(style, /width:\s*fit-content\s*!important/);
    assert.match(style, /margin:\s*0 auto\s*!important/);
    assert.match(style, /left:\s*0px\s*!important/);
    assert.match(style, /right:\s*0px\s*!important/);
    assert.match(style, /max-width:\s*412px\s*!important/);
});

test('ConstraintLayout RTL start_toStartOf parent wrap_content TextView anchors right with fit-content', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:layout_width="match_parent" android:layout_height="match_parent"
        android:layoutDirection="rtl">
        <TextView android:id="@+id/rtl_tv"
            android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:text="مرحبا" android:layout_marginStart="16dp"
            app:layout_constraintStart_toStartOf="parent"
            app:layout_constraintTop_toTopOf="parent"/>
    </androidx.constraintlayout.widget.ConstraintLayout>`;
    const engine = new PreviewEngine();
    const out = await engine.render(xml, 360, 640);
    const match = out.html.match(/<div[^>]*id="rtl_tv"[^>]*style="([^"]*)"/);
    assert.ok(match);
    assert.match(match[1], /width:\s*fit-content\s*!important/);
    assert.match(match[1], /left:\s*auto\s*!important/);
    assert.match(match[1], /right:\s*16px\s*!important/);
});

test('LayoutPreviewUI reloads project resources when values/drawable/manifest files are saved', () => {
    const src = fs.readFileSync(new URL('../../abp/src/preview/ui/LayoutPreviewUI.js', import.meta.url), 'utf8');
    assert.match(src, /isResourceFile[\s\S]*reloadResources\(\)/);
});
