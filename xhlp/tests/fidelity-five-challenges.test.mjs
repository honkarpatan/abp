import test from 'node:test';
import assert from 'node:assert/strict';
import {
    PreviewEngine,
    MeasureSpecMode,
    TextMeasurer,
    XmlParser,
    VectorDrawable,
    ShapeDrawable,
    createMemoryFS
} from '../src/index.js';

function getInnerSpanStyle(html, id) {
    const re = new RegExp(`id="${id}"[^>]*>[\\s\\S]*?<span(?:\\s+style="([^"]*)")?>([\\s\\S]*?)</span>`);
    const m = html.match(re);
    return m ? { style: m[1] || '', text: m[2] } : null;
}

test('TextView ellipsize="end" puts ellipsis rules on inner span (fixes flex-wrapper clipping)', async () => {
    const engine = new PreviewEngine({ density: 1, fontScale: 1 });
    const xml = `
        <TextView
            android:id="@+id/autosize_off"
            android:layout_width="280dp"
            android:layout_height="44dp"
            android:gravity="center"
            android:maxLines="1"
            android:ellipsize="end"
            android:padding="4dp"
            android:text="ALL OF THIS TEXT MUST FIT"
            android:textSize="36sp"
            android:autoSizeTextType="none" />
    `;
    const r = await engine.render(xml, 360, 200);
    const span = getInnerSpanStyle(r.html, 'autosize_off');
    assert.ok(span, 'Inner span should exist');
    assert.ok(span.style.includes('text-overflow: ellipsis'), `Expected text-overflow: ellipsis on inner span, got: ${span.style}`);
    assert.ok(span.style.includes('overflow: hidden'), 'Expected overflow: hidden on inner span');
    assert.ok(span.style.includes('white-space: nowrap'), 'Expected white-space: nowrap on inner span');
    assert.ok(span.style.includes('display: block'), 'Expected display: block on inner span');
});

test('TextView ellipsize="middle" truncates overflowing single-line text with ellipsis', async () => {
    const engine = new PreviewEngine({ density: 1, fontScale: 1 });
    const xml = `
        <TextView
            android:id="@+id/mid"
            android:layout_width="100dp"
            android:layout_height="32dp"
            android:maxLines="1"
            android:ellipsize="middle"
            android:textSize="16sp"
            android:text="super_long_android_filename.xml" />
    `;
    const r = await engine.render(xml, 360, 200);
    const span = getInnerSpanStyle(r.html, 'mid');
    assert.ok(span && span.text.includes('…'), `Expected middle ellipsis in "${span?.text}"`);
});

test('Drawable intrinsic size and shape padding propagate to ImageView and BaseView', async () => {
    const vectorAst = new XmlParser().parse(`
        <vector xmlns:android="http://schemas.android.com/apk/res/android"
            android:width="32dp" android:height="28dp"
            android:viewportWidth="24" android:viewportHeight="24">
            <path android:fillColor="#FFFFFF" android:pathData="M0,0 L24,24" />
        </vector>
    `);
    const vMetrics = new VectorDrawable().getMetrics(vectorAst);
    assert.equal(vMetrics.width, 32);
    assert.equal(vMetrics.height, 28);

    const shapeAst = new XmlParser().parse(`
        <shape xmlns:android="http://schemas.android.com/apk/res/android">
            <solid android:color="#1E293B" />
            <size android:width="48dp" android:height="40dp" />
            <padding android:left="12dp" android:top="6dp" android:right="12dp" android:bottom="6dp" />
        </shape>
    `);
    const sMetrics = new ShapeDrawable().getMetrics(shapeAst);
    assert.equal(sMetrics.width, 48);
    assert.equal(sMetrics.height, 40);
    assert.deepEqual(sMetrics.padding, { left: 12, top: 6, right: 12, bottom: 6 });

    const fs = createMemoryFS({
        '/app/res/drawable/ic_custom.xml': `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="36dp" android:height="30dp" android:viewportWidth="24" android:viewportHeight="24"><path android:fillColor="#00FF00" android:pathData="M2,2 L22,22"/></vector>`,
        '/app/res/drawable/bg_padded.xml': `<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#334155"/><padding android:left="14dp" android:top="8dp" android:right="14dp" android:bottom="8dp"/></shape>`
    });
    const engine = new PreviewEngine({ fs });
    await engine.init('/app/res');

    const r = await engine.render(`
        <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="vertical">
            <ImageView android:id="@+id/ic" android:layout_width="wrap_content" android:layout_height="wrap_content" android:src="@drawable/ic_custom" />
            <TextView android:id="@+id/chip_bg" android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/bg_padded" android:text="Padded" />
            <TextView android:id="@+id/chip_explicit" android:layout_width="wrap_content" android:layout_height="wrap_content" android:padding="2dp" android:background="@drawable/bg_padded" android:text="Explicit" />
        </LinearLayout>
    `, 360, 300);

    assert.ok(r.html.includes('width: 36px;'), 'ImageView should apply intrinsic vector width 36px');
    assert.ok(r.html.includes('height: 30px;'), 'ImageView should apply intrinsic vector height 30px');
    assert.match(r.html, /id="chip_bg"[^>]*padding-left:14px;/, 'BaseView should inherit drawable padding-left');
    assert.match(r.html, /id="chip_bg"[^>]*padding-top:8px;/, 'BaseView should inherit drawable padding-top');
    assert.doesNotMatch(r.html, /id="chip_explicit"[^>]*padding-left:14px;/, 'Explicit padding should override drawable padding');
});

test('android:theme propagates to subtree children without leaking to siblings', async () => {
    const fs = createMemoryFS({
        '/app/res/values/styles.xml': `
            <resources>
                <style name="Theme.Root">
                    <item name="colorPrimary">#112233</item>
                </style>
                <style name="Theme.Overlay">
                    <item name="colorPrimary">#FF00AA</item>
                </style>
            </resources>
        `,
        '/app/AndroidManifest.xml': `<manifest><application android:theme="@style/Theme.Root" /></manifest>`
    });

    const engine = new PreviewEngine({ fs });
    await engine.init('/app');

    const r = await engine.render(`
        <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="vertical">
            <LinearLayout
                android:id="@+id/themed_group"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:theme="@style/Theme.Overlay">
                <TextView android:id="@+id/inside" android:layout_width="wrap_content" android:layout_height="wrap_content" android:textColor="?attr/colorPrimary" android:text="Inside" />
            </LinearLayout>
            <TextView android:id="@+id/outside" android:layout_width="wrap_content" android:layout_height="wrap_content" android:textColor="?attr/colorPrimary" android:text="Outside" />
        </LinearLayout>
    `, 360, 200);

    assert.match(r.html, /id="inside"[^>]*color:\s*#FF00AA/i, 'Child inside android:theme should inherit overlay colorPrimary');
    assert.match(r.html, /id="outside"[^>]*color:\s*#112233/i, 'Sibling outside android:theme should keep root colorPrimary');
});

test('Unicode grapheme measurement and mixed RTL/LTR BiDi handling', async () => {
    const measurer = new TextMeasurer(null);
    const zwjEmoji = measurer.measure('👨‍👩‍👧‍👦', { textSize: '16sp' });
    const elevenAscii = measurer.measure('AAAAAAAAAAA', { textSize: '16sp' });
    assert.ok(zwjEmoji.width < elevenAscii.width * 0.5, `ZWJ emoji (${zwjEmoji.width}px) should measure as ~1 glyph, not 11 code units (${elevenAscii.width}px)`);

    const bn = measurer.measure('হ্যালো বিশ্ব', { textSize: '16sp' });
    assert.ok(bn.width > 0 && bn.height > 0);

    const engine = new PreviewEngine({ density: 1 });
    const r = await engine.render(`
        <TextView
            android:id="@+id/mixed"
            android:layout_width="240dp"
            android:layout_height="wrap_content"
            android:text="Order مرحبا 123" />
    `, 360, 120);
    assert.match(r.html, /id="mixed"[^>]*unicode-bidi:\s*plaintext/i, 'Mixed RTL/LTR text should enable unicode-bidi: plaintext');
});

test('MeasureSpec propagates through PreviewEngine render tree into getViewTree()', async () => {
    const engine = new PreviewEngine({ density: 1 });
    await engine.render(`
        <LinearLayout android:id="@+id/root" android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="vertical">
            <TextView android:id="@+id/fixed" android:layout_width="180dp" android:layout_height="40dp" android:text="Fixed" />
            <TextView android:id="@+id/wrap" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="Wrap" />
        </LinearLayout>
    `, 360, 640);

    const tree = engine.getViewTree();
    assert.equal(tree.measureSpecs.widthSpec.mode, MeasureSpecMode.EXACTLY);
    assert.equal(tree.measureSpecs.widthSpec.size, 360);

    const fixed = tree.children[0];
    assert.equal(fixed.measureSpecs.widthSpec.mode, MeasureSpecMode.EXACTLY);
    assert.equal(fixed.measureSpecs.widthSpec.size, 180);

    const wrap = tree.children[1];
    assert.equal(wrap.measureSpecs.widthSpec.mode, MeasureSpecMode.AT_MOST);
    assert.equal(wrap.measureSpecs.widthSpec.size, 360);
});
