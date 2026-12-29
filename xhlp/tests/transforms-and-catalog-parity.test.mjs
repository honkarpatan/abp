import test from 'node:test';
import assert from 'node:assert/strict';
import { getAttrSchemaForNode, suggestAttrValues } from '../src/editor/index.js';
import { renderXml } from '../src/index.js';

test('Expanded catalog exposes transforms, textDirection, lineHeight, Material 3 widgets & parent attrs', () => {
    const tv = getAttrSchemaForNode('TextView', 'ConstraintLayout');
    assert.ok(tv.transformAttrs.some((a) => a.name === 'rotation'));
    assert.ok(tv.transformAttrs.some((a) => a.name === 'rotationX'));
    assert.ok(tv.transformAttrs.some((a) => a.name === 'translationZ'));
    assert.ok(tv.transformAttrs.some((a) => a.name === 'transformPivotX'));
    assert.ok(tv.textAttrs.some((a) => a.name === 'textDirection'));
    assert.ok(tv.textAttrs.some((a) => a.name === 'lineHeight'));
    assert.ok(tv.textAttrs.some((a) => a.name === 'fontFeatureSettings'));
    assert.ok(tv.layoutAttrs.some((a) => a.name === 'layout_constraintBaseline_toBaselineOf'));
    assert.ok(tv.commonAttrs.some((a) => a.name === 'contentDescription'));
    assert.ok(tv.commonAttrs.some((a) => a.name === 'clipToOutline'));

    const chip = getAttrSchemaForNode('com.google.android.material.chip.Chip', 'ChipGroup');
    assert.ok(chip.ownAttrs.some((a) => a.xmlAttr === 'app:chipCornerRadius'));
    assert.ok(chip.layoutAttrs.some((a) => a.name === 'layout_gravity'));

    const til = getAttrSchemaForNode('com.google.android.material.textfield.TextInputLayout', 'CoordinatorLayout');
    assert.ok(til.ownAttrs.some((a) => a.xmlAttr === 'app:boxBackgroundMode'));
    assert.ok(til.ownAttrs.some((a) => a.xmlAttr === 'app:endIconMode'));
    assert.ok(til.layoutAttrs.some((a) => a.xmlAttr === 'app:layout_insetEdge'));

    const lpi = getAttrSchemaForNode('com.google.android.material.progressindicator.LinearProgressIndicator', 'LinearLayout');
    assert.ok(lpi.ownAttrs.some((a) => a.xmlAttr === 'app:indicatorColor'));
    assert.ok(lpi.ownAttrs.some((a) => a.xmlAttr === 'app:trackCornerRadius'));

    assert.ok(suggestAttrValues('android:textDirection').includes('rtl'));
    assert.ok(suggestAttrValues('android:rotation').includes('45'));
    assert.ok(suggestAttrValues('android:lineHeight').includes('24sp'));
});

test('Renderer applies 3D transforms, translationZ, transformPivot, clipToOutline, textDirection, lineHeight, and preserves rotation with textScaleX', async () => {
    const xml = `<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="match_parent"
        android:layout_height="match_parent">
        <TextView
            android:id="@+id/rotated"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="Hello"
            android:rotation="15"
            android:rotationY="20"
            android:translationZ="8dp"
            android:transformPivotX="0dp"
            android:transformPivotY="0dp"
            android:clipToOutline="true"
            android:textDirection="rtl"
            android:lineHeight="28sp"
            android:fontFeatureSettings="tnum"
            android:textScaleX="1.2" />
    </FrameLayout>`;
    const r = await renderXml(xml, { width: 393, height: 851 });
    assert.match(r.html, /perspective\(800px\)/);
    assert.match(r.html, /rotate\(15deg\)/);
    assert.match(r.html, /rotateY\(20deg\)/);
    assert.match(r.html, /translateZ\(8px\)/);
    assert.match(r.html, /transform-origin:0px 0px/);
    assert.match(r.html, /overflow:hidden/);
    assert.match(r.html, /direction:\s*rtl/);
    assert.match(r.html, /line-height:\s*28px/);
    assert.match(r.html, /font-feature-settings:\s*"tnum"/);
    // textScaleX lives on inner span so outer div keeps rotate(15deg)
    assert.match(r.html, /<span style="display:inline-block;transform:scaleX\(1\.2\);transform-origin:left center;">Hello<\/span>/);
});
