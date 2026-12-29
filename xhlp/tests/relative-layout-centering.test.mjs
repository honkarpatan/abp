import test from 'node:test';
import assert from 'node:assert/strict';
import { renderXml, RelativeSolver, createMemoryFS } from '../src/index.js';
import { TextMeasurer } from '../src/text/TextMeasurer.js';

test('RelativeLayout exact user XML: empty Button with centerInParent uses real CSS inset/margin-auto and 64x36 estimate', async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<RelativeLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent">
    <Button
        android:id="@+id/btn"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_margin=""
        android:layout_centerInParent="true" />
</RelativeLayout>`;
    const { html } = await renderXml(xml, { width: 393, height: 827 });
    assert.match(html, /left:\s*0px\s*!important/);
    assert.match(html, /right:\s*0px\s*!important/);
    assert.match(html, /top:\s*0px\s*!important/);
    assert.match(html, /bottom:\s*0px\s*!important/);
    assert.match(html, /margin-left:\s*auto\s*!important/);
    assert.match(html, /margin-right:\s*auto\s*!important/);
    assert.match(html, /margin-top:\s*auto\s*!important/);
    assert.match(html, /margin-bottom:\s*auto\s*!important/);
    assert.match(html, /max-width:\s*393px\s*!important/);
    assert.match(html, /width:\s*max-content\s*!important/);
    assert.doesNotMatch(html, /transform:\s*none\s*!important/);

    const solver = new RelativeSolver();
    const res = solver.solve([{
        type: 'Button',
        attributes: {
            'android:id': '@+id/btn',
            'android:layout_width': 'wrap_content',
            'android:layout_height': 'wrap_content',
            'android:layout_margin': '',
            'android:layout_centerInParent': 'true',
        },
        children: [],
    }], 393, 827, { left: 0, top: 0, right: 0, bottom: 0 });
    const btn = res.get('btn');
    assert.equal(btn.width, 64);
    assert.equal(btn.height, 36);
    assert.equal(btn.x, (393 - 64) / 2);
    assert.equal(btn.y, (827 - 36) / 2);
});

test('RelativeLayout centered Button with long text stays truly centered with full max-width and accurate text measurement', () => {
    const solver = new RelativeSolver();
    const res = solver.solve([{
        type: 'Button',
        attributes: {
            'android:id': '@+id/long_btn',
            'android:layout_width': 'wrap_content',
            'android:layout_height': 'wrap_content',
            'android:text': 'Submit Registration Form',
            'android:layout_centerInParent': 'true',
        },
        children: [],
    }], 393, 827, { left: 0, top: 0, right: 0, bottom: 0 });
    const btn = res.get('long_btn');
    assert.ok(btn.width > 180, `expected padded button width > 180, got ${btn.width}`);
    assert.match(btn.css, /left:\s*0px\s*!important/);
    assert.match(btn.css, /right:\s*0px\s*!important/);
    assert.match(btn.css, /margin-left:\s*auto\s*!important/);
    assert.match(btn.css, /margin-right:\s*auto\s*!important/);
    assert.match(btn.css, /max-width:\s*393px\s*!important/);
});

test('RelativeLayout centerHorizontal, centerVertical, alignParentBottom, and stretchX emit accurate CSS anchors', () => {
    const solver = new RelativeSolver();
    const res = solver.solve([
        {
            type: 'TextView',
            attributes: {
                'android:id': '@+id/ch',
                'android:layout_width': 'wrap_content',
                'android:layout_height': 'wrap_content',
                'android:layout_centerHorizontal': 'true',
                'android:layout_marginStart': '8dp',
                'android:text': 'Top Center',
            },
            children: [],
        },
        {
            type: 'TextView',
            attributes: {
                'android:id': '@+id/cv',
                'android:layout_width': 'wrap_content',
                'android:layout_height': 'wrap_content',
                'android:layout_centerVertical': 'true',
                'android:text': 'Left Center',
            },
            children: [],
        },
        {
            type: 'TextView',
            attributes: {
                'android:id': '@+id/bot',
                'android:layout_width': 'wrap_content',
                'android:layout_height': 'wrap_content',
                'android:layout_alignParentBottom': 'true',
                'android:layout_marginBottom': '16dp',
                'android:text': 'Bottom',
            },
            children: [],
        },
        {
            type: 'View',
            attributes: {
                'android:id': '@+id/bar',
                'android:layout_width': 'match_parent',
                'android:layout_height': '4dp',
                'android:layout_alignParentStart': 'true',
                'android:layout_alignParentEnd': 'true',
                'android:layout_marginStart': '12dp',
                'android:layout_marginEnd': '20dp',
            },
            children: [],
        },
    ], 360, 640, { left: 16, top: 10, right: 24, bottom: 12 });

    const ch = res.get('ch');
    assert.match(ch.css, /left:\s*24px\s*!important/);
    assert.match(ch.css, /right:\s*24px\s*!important/);
    assert.match(ch.css, /margin-left:\s*auto\s*!important/);
    assert.match(ch.css, /margin-right:\s*auto\s*!important/);
    assert.match(ch.css, /bottom:\s*auto\s*!important/);
    assert.match(ch.css, /max-width:\s*312px\s*!important/);

    const cv = res.get('cv');
    assert.match(cv.css, /top:\s*10px\s*!important/);
    assert.match(cv.css, /bottom:\s*12px\s*!important/);
    assert.match(cv.css, /margin-top:\s*auto\s*!important/);
    assert.match(cv.css, /margin-bottom:\s*auto\s*!important/);
    assert.match(cv.css, /right:\s*auto\s*!important/);

    const bot = res.get('bot');
    assert.match(bot.css, /top:\s*auto\s*!important/);
    assert.match(bot.css, /bottom:\s*28px\s*!important/);

    const bar = res.get('bar');
    assert.match(bar.css, /left:\s*28px\s*!important/);
    assert.match(bar.css, /right:\s*44px\s*!important/);
    assert.match(bar.css, /width:\s*auto\s*!important/);
});

test('RelativeLayout resolves @string resources when measuring Buttons for sibling anchors', async () => {
    const fs = createMemoryFS({
        '/res/values/strings.xml': '<resources><string name="cta">Continue To Checkout</string></resources>',
    });
    const xml = `<RelativeLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="match_parent" android:layout_height="match_parent">
        <Button android:id="@+id/cta_btn" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="@string/cta" />
        <TextView android:id="@+id/next_tv" android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_toEndOf="@id/cta_btn" android:text="&gt;" />
    </RelativeLayout>`;
    const { html } = await renderXml(xml, { fs, resPath: '/res', width: 393, height: 800 });
    const nextMatch = html.match(/id="next_tv"[\s\S]*?left:\s*([\d.]+)px/);
    assert.ok(nextMatch, 'expected left offset on sibling anchored toEndOf Button');
    const nextLeft = parseFloat(nextMatch[1]);
    assert.ok(nextLeft > 150, `expected sibling after resolved @string Button to start > 150px, got ${nextLeft}px`);
});

test('TextMeasurer respects android: prefixed padding attributes', () => {
    const m = new TextMeasurer();
    const noPad = m.measure('Hi', { 'android:textSize': '14sp' });
    const withPad = m.measure('Hi', { 'android:textSize': '14sp', 'android:padding': '12dp' });
    assert.equal(withPad.width - noPad.width, 24);
    assert.equal(withPad.height - noPad.height, 24);
});
