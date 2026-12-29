import test from 'node:test';
import assert from 'node:assert/strict';
import { renderXml } from '../src/index.js';
import { TextMeasurer } from '../src/text/TextMeasurer.js';

function getFontSizeById(html, id) {
    const m = html.match(new RegExp(`<[^>]*id="${id}"[^>]*style="([^"]*)"`));
    assert.ok(m, `Element #${id} not found in rendered HTML`);
    const fm = m[1].match(/font-size:\s*([\d.]+)px/);
    assert.ok(fm, `font-size not found on #${id}: ${m[1]}`);
    return parseFloat(fm[1]);
}

function getFontSizeByText(html, snippet) {
    const escaped = snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = html.match(new RegExp(`<div[^>]*style="([^"]*)"[^>]*><span[^>]*>${escaped}`));
    assert.ok(m, `Element containing "${snippet}" not found`);
    const fm = m[1].match(/font-size:\s*([\d.]+)px/);
    assert.ok(fm, `font-size not found for "${snippet}"`);
    return parseFloat(fm[1]);
}

const AUTOSIZE_BREAKER_XML = `<?xml version="1.0" encoding="utf-8"?>
<ScrollView
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:padding="0dp">
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="12dp">

        <TextView
            android:id="@+id/multiline_on"
            android:layout_width="match_parent"
            android:layout_height="90dp"
            android:padding="12dp"
            android:maxLines="3"
            android:textSize="36sp"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="10sp"
            android:autoSizeMaxTextSize="36sp"
            android:autoSizeStepGranularity="1sp"
            android:gravity="center"
            android:text="Every single word in this paragraph must remain completely visible." />

        <TextView
            android:id="@+id/multiline_off"
            android:layout_width="match_parent"
            android:layout_height="90dp"
            android:padding="12dp"
            android:maxLines="3"
            android:ellipsize="end"
            android:textSize="36sp"
            android:gravity="center"
            android:text="Every single word in this paragraph must remain completely visible." />

        <TextView
            android:id="@+id/condensed_font"
            android:layout_width="match_parent"
            android:layout_height="70dp"
            android:padding="8dp"
            android:singleLine="true"
            android:fontFamily="sans-serif-condensed"
            android:textStyle="bold"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="10sp"
            android:autoSizeMaxTextSize="48sp"
            android:autoSizeStepGranularity="1sp"
            android:gravity="center"
            android:text="MMMM WWWW 1234567890" />

        <TextView
            android:id="@+id/monospace_font"
            android:layout_width="match_parent"
            android:layout_height="70dp"
            android:padding="8dp"
            android:singleLine="true"
            android:fontFamily="monospace"
            android:textStyle="bold"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="10sp"
            android:autoSizeMaxTextSize="48sp"
            android:autoSizeStepGranularity="1sp"
            android:gravity="center"
            android:text="MMMM WWWW 1234567890" />

        <TextView
            android:id="@+id/short_height"
            android:layout_width="match_parent"
            android:layout_height="42dp"
            android:padding="6dp"
            android:maxLines="3"
            android:includeFontPadding="false"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="6sp"
            android:autoSizeMaxTextSize="48sp"
            android:autoSizeStepGranularity="1sp"
            android:gravity="center"
            android:text="FIRST LINE\nSECOND LINE\nTHIRD LINE" />

        <TextView
            android:id="@+id/tall_height"
            android:layout_width="match_parent"
            android:layout_height="120dp"
            android:padding="6dp"
            android:maxLines="3"
            android:includeFontPadding="false"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="6sp"
            android:autoSizeMaxTextSize="48sp"
            android:autoSizeStepGranularity="1sp"
            android:gravity="center"
            android:text="FIRST LINE\nSECOND LINE\nTHIRD LINE" />

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="130dp"
            android:orientation="horizontal">
            <TextView
                android:id="@+id/normal_spacing"
                android:layout_width="0dp"
                android:layout_height="match_parent"
                android:layout_weight="1"
                android:padding="6dp"
                android:maxLines="4"
                android:includeFontPadding="false"
                android:lineSpacingMultiplier="1.0"
                android:lineSpacingExtra="0dp"
                android:autoSizeTextType="uniform"
                android:autoSizeMinTextSize="8sp"
                android:autoSizeMaxTextSize="48sp"
                android:autoSizeStepGranularity="1sp"
                android:gravity="center"
                android:text="AAA\nBBB\nCCC\nDDD" />
            <TextView
                android:id="@+id/extra_spacing"
                android:layout_width="0dp"
                android:layout_height="match_parent"
                android:layout_weight="1"
                android:layout_marginStart="6dp"
                android:padding="6dp"
                android:maxLines="4"
                android:includeFontPadding="false"
                android:lineSpacingMultiplier="1.5"
                android:lineSpacingExtra="10dp"
                android:autoSizeTextType="uniform"
                android:autoSizeMinTextSize="8sp"
                android:autoSizeMaxTextSize="48sp"
                android:autoSizeStepGranularity="1sp"
                android:gravity="center"
                android:text="AAA\nBBB\nCCC\nDDD" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="100dp"
            android:orientation="horizontal">
            <TextView
                android:id="@+id/weight_1"
                android:layout_width="0dp"
                android:layout_height="match_parent"
                android:layout_weight="1"
                android:padding="4dp"
                android:singleLine="true"
                android:autoSizeTextType="uniform"
                android:autoSizeMinTextSize="8sp"
                android:autoSizeMaxTextSize="48sp"
                android:autoSizeStepGranularity="1sp"
                android:gravity="center"
                android:text="MONO STUDIO" />
            <TextView
                android:id="@+id/weight_2"
                android:layout_width="0dp"
                android:layout_height="match_parent"
                android:layout_weight="2"
                android:layout_marginStart="4dp"
                android:padding="4dp"
                android:singleLine="true"
                android:autoSizeTextType="uniform"
                android:autoSizeMinTextSize="8sp"
                android:autoSizeMaxTextSize="48sp"
                android:autoSizeStepGranularity="1sp"
                android:gravity="center"
                android:text="MONO STUDIO" />
            <TextView
                android:id="@+id/weight_3"
                android:layout_width="0dp"
                android:layout_height="match_parent"
                android:layout_weight="3"
                android:layout_marginStart="4dp"
                android:padding="4dp"
                android:singleLine="true"
                android:autoSizeTextType="uniform"
                android:autoSizeMinTextSize="8sp"
                android:autoSizeMaxTextSize="48sp"
                android:autoSizeStepGranularity="1sp"
                android:gravity="center"
                android:text="MONO STUDIO" />
        </LinearLayout>

        <TextView
            android:id="@+id/unicode_bn"
            android:layout_width="match_parent"
            android:layout_height="85dp"
            android:padding="10dp"
            android:maxLines="3"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="8sp"
            android:autoSizeMaxTextSize="48sp"
            android:autoSizeStepGranularity="1sp"
            android:gravity="center"
            android:text="বাংলা যুক্তাক্ষর পরীক্ষা\nক্ষ জ্ঞ ত্র শ্র প্রকৃতি\nবাংলা ভাষা সুন্দর" />

        <TextView
            android:id="@+id/unicode_ar"
            android:layout_width="match_parent"
            android:layout_height="85dp"
            android:padding="10dp"
            android:maxLines="2"
            android:textDirection="rtl"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="8sp"
            android:autoSizeMaxTextSize="48sp"
            android:autoSizeStepGranularity="1sp"
            android:gravity="center"
            android:text="مرحبا بالعالم\nاختبار قياس النص العربي" />

        <TextView
            android:id="@+id/granularity_test"
            android:layout_width="200dp"
            android:layout_height="65dp"
            android:padding="4dp"
            android:singleLine="true"
            android:fontFamily="monospace"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="10sp"
            android:autoSizeMaxTextSize="50sp"
            android:autoSizeStepGranularity="10sp"
            android:gravity="center"
            android:text="SIZE TEST" />
    </LinearLayout>
</ScrollView>`;

test('AUTOSIZE BREAKER (900x1280): all 7 tests respect padding and match_parent height constraints', async () => {
    const { html } = await renderXml(AUTOSIZE_BREAKER_XML, { width: 900, height: 1280 });

    // 01: multiline_on (height=90dp, padding=12dp -> innerH=66px, lineHeight=1.35)
    const multilineOn = getFontSizeById(html, 'multiline_on');
    const multilineOff = getFontSizeById(html, 'multiline_off');
    assert.equal(multilineOff, 36);
    assert.ok(multilineOn < multilineOff, `multiline_on (${multilineOn}) should shrink below ${multilineOff}`);
    // Even 2 lines must fit inside innerH = 66px (90 - 24)
    assert.ok(2 * multilineOn * 1.35 <= 66.5, `multiline_on (${multilineOn}px) overflows 66px innerH`);

    // 03: short_height (innerH=30px) vs tall_height (innerH=108px), 3 lines, includeFontPadding=false (1.2)
    const shortH = getFontSizeById(html, 'short_height');
    const tallH = getFontSizeById(html, 'tall_height');
    assert.equal(shortH, 8, `short_height should be 8px (3*8*1.2=28.8<=30), got ${shortH}`);
    assert.equal(tallH, 30, `tall_height should be 30px (3*30*1.2=108<=108), got ${tallH}`);
    assert.ok(3 * shortH * 1.2 <= 30.5);
    assert.ok(3 * tallH * 1.2 <= 108.5);

    // 04: Line Spacing Dependency (match_parent in 130dp parent, padding=6dp -> innerH=118px, 4 lines)
    const normalSp = getFontSizeById(html, 'normal_spacing');
    const extraSp = getFontSizeById(html, 'extra_spacing');
    assert.equal(normalSp, 24, `normal_spacing should be 24px (4*24*1.2=115.2<=118), got ${normalSp}`);
    assert.equal(extraSp, 10, `extra_spacing should be 10px (4*(10*1.8+10)=112<=118), got ${extraSp}`);
    assert.ok(extraSp < normalSp, 'extra_spacing must pick a smaller font than normal_spacing');
    assert.ok(4 * normalSp * 1.2 <= 118.5, `normal_spacing (${normalSp}px) overflows 118px innerH`);
    assert.ok(4 * (extraSp * 1.2 * 1.5 + 10) <= 118.5, `extra_spacing (${extraSp}px) overflows 118px innerH`);

    // 05: Weighted Width 1:2:3
    const w1 = getFontSizeById(html, 'weight_1');
    const w2 = getFontSizeById(html, 'weight_2');
    const w3 = getFontSizeById(html, 'weight_3');
    assert.ok(w1 < w2 && w2 <= w3 && w1 < w3, `expected monotonic weighted sizes, got ${w1}, ${w2}, ${w3}`);

    // 06: Unicode Bengali (3 lines) & Arabic (2 lines) inside height=85dp, padding=10dp -> innerH=65px
    const bn = getFontSizeById(html, 'unicode_bn');
    const ar = getFontSizeById(html, 'unicode_ar');
    assert.ok(3 * bn * 1.35 <= 65.5, `Bengali (${bn}px) overflows 65px innerH`);
    assert.ok(2 * ar * 1.35 <= 65.5, `Arabic (${ar}px) overflows 65px innerH`);

    // 07: Discrete step granularity (multiple of 10 in [10..50])
    const gran = getFontSizeById(html, 'granularity_test');
    assert.ok([10, 20, 30, 40, 50].includes(gran), `granularity_test must be a discrete step, got ${gran}`);
});

test('AUTOSIZE BREAKER (360x800): condensed font fits larger size than monospace font', async () => {
    const { html } = await renderXml(AUTOSIZE_BREAKER_XML, { width: 360, height: 800 });
    const condensed = getFontSizeById(html, 'condensed_font');
    const monospace = getFontSizeById(html, 'monospace_font');
    assert.ok(
        condensed > monospace,
        `condensed (${condensed}px) should exceed monospace (${monospace}px) on narrow 360px viewport`
    );
});

test('TextMeasurer resolves namespaced android:fontFamily and explicit 0dp padding override', () => {
    const measurer = new TextMeasurer();
    assert.equal(
        measurer._resolveFontFamily({ 'android:fontFamily': 'monospace' }),
        measurer.fontMap['monospace']
    );
    assert.equal(
        measurer._resolveFontFamily({ 'app:fontFamily': 'sans-serif-condensed' }),
        measurer.fontMap['sans-serif-condensed']
    );
    assert.equal(
        measurer._resolveFontFamily({ 'android:typeface': 'serif' }),
        measurer.fontMap['serif']
    );

    const pad = measurer._resolvePadding({
        'android:padding': '12dp',
        'android:paddingLeft': '0dp',
        'android:paddingVertical': '4dp'
    });
    assert.deepEqual(pad, { left: 0, right: 12, top: 4, bottom: 4 });
});

test('ScrollView subtracts namespaced android:padding before passing bounds to child autosize', async () => {
    const xml = `<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:padding="20dp">
        <TextView
            android:id="@+id/sv_child"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:maxLines="4"
            android:includeFontPadding="false"
            android:autoSizeTextType="uniform"
            android:autoSizeMinTextSize="8sp"
            android:autoSizeMaxTextSize="48sp"
            android:autoSizeStepGranularity="1sp"
            android:text="A\nB\nC\nD" />
    </ScrollView>`;
    // ScrollView height=200, padding=20 => innerHeight=160 => 4 * sz * 1.2 <= 160 => sz=33 (4*33*1.2=158.4)
    const { html } = await renderXml(xml, { width: 360, height: 200 });
    const sz = getFontSizeById(html, 'sv_child');
    assert.equal(sz, 33, `expected 33px inside 160px ScrollView innerHeight, got ${sz}`);
});

test('Multiline ellipsize="end" clamps by maxLines inside inner span (matching real Android emulator padding-box clip)', async () => {
    const { html } = await renderXml(AUTOSIZE_BREAKER_XML, { width: 412, height: 800 });
    const match = html.match(/<div[^>]*id="multiline_off"[^>]*style="([^"]*)"[^>]*><span[^>]*style="([^"]*)"[^>]*>/);
    assert.ok(match, 'multiline_off with styled inner span not found');
    const [, outerStyle, innerStyle] = match;
    assert.doesNotMatch(outerStyle, /display:\s*-webkit-box/, 'outer div must stay flex to preserve padding & vertical gravity');
    assert.match(innerStyle, /display:\s*-webkit-box/);
    assert.match(innerStyle, /-webkit-line-clamp:\s*3\b/, 'real Android uses maxLines=3 rather than height-based line clamping');
    assert.match(innerStyle, /max-height:\s*100%/, 'inner span clips at content box so padding-bottom stays clean');
    assert.match(innerStyle, /overflow:\s*hidden/);
    assert.match(innerStyle, /text-overflow:\s*ellipsis/);

    // wrap_content height must preserve full maxLines=3 clamp
    const wrapXml = `<TextView xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/wrap_ellipsize"
        android:layout_width="200dp"
        android:layout_height="wrap_content"
        android:maxLines="3"
        android:ellipsize="end"
        android:text="One two three four five six seven eight nine ten" />`;
    const { html: wrapHtml } = await renderXml(wrapXml, { width: 360, height: 640 });
    const wm = wrapHtml.match(/<div[^>]*id="wrap_ellipsize"[^>]*><span[^>]*style="([^"]*)"[^>]*>/);
    assert.ok(wm, 'wrap_ellipsize inner span not found');
    assert.match(wm[1], /-webkit-line-clamp:\s*3\b/);
    assert.match(wm[1], /text-overflow:\s*ellipsis/);
});

test('AutoSize discrete step granularity follows AOSP ascending steps from minPx across densities', async () => {
    for (const density of [1, 1.5, 2, 3]) {
        const { html } = await renderXml(AUTOSIZE_BREAKER_XML, { width: 412, height: 800, density });
        const px = getFontSizeById(html, 'granularity_test');
        assert.equal(px, 30 * density, `at density=${density}, expected 30sp (${30 * density}px), got ${px}px`);
    }

    // Non-multiple max (min=10, max=45, step=10) must pick from [10, 20, 30, 40], never 45
    const nonMultXml = `<TextView xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/non_mult"
        android:layout_width="400dp"
        android:layout_height="120dp"
        android:singleLine="true"
        android:autoSizeTextType="uniform"
        android:autoSizeMinTextSize="10sp"
        android:autoSizeMaxTextSize="45sp"
        android:autoSizeStepGranularity="10sp"
        android:text="HI" />`;
    const { html } = await renderXml(nonMultXml, { width: 420, height: 400 });
    const px = getFontSizeById(html, 'non_mult');
    assert.equal(px, 40, `expected AOSP step 40px (not 45px), got ${px}px`);
});
