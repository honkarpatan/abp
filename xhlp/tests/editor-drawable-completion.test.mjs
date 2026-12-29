import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
    sanitizeResName,
    buildShapeDrawableXml,
    parseShapeDrawableXml,
    suggestAttributes,
    suggestAttrValues,
    SYSTEM_DRAWABLE_PRESETS,
} from '../src/editor/index.js';

test('drawableBuilder.js stays <= 300 lines', () => {
    const src = fs.readFileSync(new URL('../src/editor/catalog/drawableBuilder.js', import.meta.url), 'utf8');
    assert.ok(src.split('\n').length <= 300, `drawableBuilder.js has ${src.split('\n').length} lines`);
});

test('sanitizeResName produces valid Android lowercase snake_case names', () => {
    assert.equal(sanitizeResName('My Banner-Hero.PNG'), 'my_banner_hero');
    assert.equal(sanitizeResName('123icon.svg'), 'res_123icon');
    assert.equal(sanitizeResName('   '), 'rounded_bg');
    assert.equal(sanitizeResName('Rounded__BG.xml'), 'rounded_bg');
});

test('buildShapeDrawableXml and parseShapeDrawableXml round-trip cleanly', () => {
    const xml = buildShapeDrawableXml({
        shape: 'rectangle',
        radiusDp: 16,
        fillColor: '#1F6FEB',
        strokeColor: '#FFFFFF',
        strokeWidthDp: 2,
        paddingDp: 8,
    });
    assert.match(xml, /<shape xmlns:android="http:\/\/schemas\.android\.com\/apk\/res\/android"/);
    assert.match(xml, /android:shape="rectangle"/);
    assert.match(xml, /<corners android:radius="16dp" \/>/);
    assert.match(xml, /<solid android:color="#1F6FEB" \/>/);
    assert.match(xml, /android:width="2dp"/);
    assert.match(xml, /android:color="#FFFFFF"/);
    assert.match(xml, /android:left="8dp"/);

    const parsed = parseShapeDrawableXml(xml);
    assert.deepEqual(parsed, {
        shape: 'rectangle',
        radiusDp: 16,
        fillColor: '#1F6FEB',
        strokeColor: '#FFFFFF',
        strokeWidthDp: 2,
        paddingDp: 8,
    });

    const perCorner = buildShapeDrawableXml({
        shape: 'rectangle',
        corners: { topLeft: 20, topRight: 20, bottomLeft: 0, bottomRight: 0 },
        fillColor: '#0F172A',
    });
    assert.match(perCorner, /android:topLeftRadius="20dp"/);
    assert.match(perCorner, /android:bottomRightRadius="0dp"/);
});

test('suggestAttributes ranks namespaced completions and flags already-applied attrs', () => {
    const hits = suggestAttributes({
        query: 'corner',
        tag: 'com.google.android.material.button.MaterialButton',
        parentTag: 'ConstraintLayout',
        existingAttrs: { 'app:cornerRadius': '12dp' },
    });
    assert.ok(hits.length >= 2);
    assert.equal(hits[0].xmlAttr, 'app:cornerRadius');
    assert.equal(hits[0].applied, true);
    assert.ok(hits.some((h) => h.xmlAttr === 'app:cardCornerRadius'));
});

test('suggestAttrValues offers enum, dimension, drawable, and color completions', () => {
    assert.deepEqual(suggestAttrValues('android:layout_width').slice(0, 3), ['wrap_content', 'match_parent', '0dp']);
    assert.ok(suggestAttrValues('android:textSize').includes('16sp'));
    assert.ok(suggestAttrValues('android:scaleType').includes('centerCrop'));
    assert.ok(suggestAttrValues('android:background', { drawables: ['@drawable/rounded_bg'] }).includes('@drawable/rounded_bg'));
    assert.ok(suggestAttrValues('app:strokeColor', { colors: ['primary'] }).includes('@color/primary'));
    assert.ok(SYSTEM_DRAWABLE_PRESETS.length >= 15);
});
