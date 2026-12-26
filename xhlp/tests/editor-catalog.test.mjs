import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    getAttrSchemaForNode,
    WIDGET_CATALOG,
    searchWidgetCatalog,
    validateInsertTarget,
    buildCatalogSnippet,
    lintLayoutXml,
} from '../src/editor/index.js';
import { renderXml } from '../src/index.js';

test('Every xhlp/src/editor/catalog module stays <= 300 lines', () => {
    const dir = path.join(import.meta.dirname, '../src/editor/catalog');
    for (const fn of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
        const lines = fs.readFileSync(path.join(dir, fn), 'utf8').split('\n').length;
        assert.ok(lines <= 300, `${fn} has ${lines} lines (> 300)`);
    }
});

test('getAttrSchemaForNode covers inheritance, quick rows, childRule, and parent-driven layout_* attrs', () => {
    const scroll = getAttrSchemaForNode('ScrollView', 'ConstraintLayout');
    assert.equal(scroll.childRule?.maxChildren, 1);
    assert.equal(scroll.childRule?.onViolation, 'wrap');
    assert.ok(scroll.extendsChain.includes('FrameLayout'));
    assert.ok(scroll.extendsChain.includes('ViewGroup'));
    assert.ok(scroll.quickAttrs.some((a) => a.name === 'fillViewport'));
    assert.ok(scroll.quickAttrs.some((a) => a.name === 'scrollbars'));
    assert.ok(scroll.quickAttrs.some((a) => a.name === 'overScrollMode'));
    assert.ok(scroll.layoutAttrs.some((a) => a.name === 'layout_constraintHorizontal_bias'));

    const llChild = getAttrSchemaForNode('Button', 'LinearLayout');
    assert.ok(llChild.layoutAttrs.some((a) => a.name === 'layout_weight'));
    assert.ok(llChild.quickAttrs.some((a) => a.name === 'layout_weight'));
    assert.ok(llChild.textAttrs.some((a) => a.name === 'text'));
    assert.ok(llChild.designAttrs.some((a) => a.xmlAttr === 'tools:text'));

    const relChild = getAttrSchemaForNode('TextView', 'RelativeLayout');
    assert.ok(relChild.layoutAttrs.some((a) => a.name === 'layout_centerInParent'));
    assert.ok(relChild.layoutAttrs.some((a) => a.name === 'layout_below'));

    const gridChild = getAttrSchemaForNode('ImageView', 'GridLayout');
    assert.ok(gridChild.layoutAttrs.some((a) => a.name === 'layout_rowSpan'));
    assert.ok(gridChild.layoutAttrs.some((a) => a.name === 'layout_columnSpan'));
    assert.ok(gridChild.ownAttrs.some((a) => a.name === 'scaleType'));

    const nested = getAttrSchemaForNode('androidx.core.widget.NestedScrollView', 'CoordinatorLayout');
    assert.equal(nested.childRule?.maxChildren, 1);
    assert.ok(nested.ownAttrs.some((a) => a.name === 'fillViewport'));
    assert.ok(nested.layoutAttrs.some((a) => a.name === 'layout_behavior'));
});

test('WIDGET_CATALOG includes structure tags, helpers, search synonyms, and validity rules', () => {
    const all = WIDGET_CATALOG.flatMap((c) => c.items);
    assert.ok(all.some((i) => i.tag === 'include'));
    assert.ok(all.some((i) => i.tag === 'merge'));
    assert.ok(all.some((i) => i.tag === 'ViewStub'));
    assert.ok(all.some((i) => i.tag === 'requestFocus'));
    assert.ok(all.some((i) => i.tag.endsWith('Guideline')));
    assert.ok(all.some((i) => i.tag.endsWith('Barrier')));
    assert.ok(all.some((i) => i.tag.endsWith('Flow')));

    assert.ok(searchWidgetCatalog('list').some((c) => c.items.some((i) => i.tag.endsWith('RecyclerView'))));
    assert.ok(searchWidgetCatalog('toggle').some((c) => c.items.some((i) => i.tag === 'Switch')));

    const scrollWrap = validateInsertTarget(
        all.find((i) => i.tag === 'Button'),
        { tag: 'ScrollView', shortTag: 'ScrollView', children: [{}] }
    );
    assert.equal(scrollWrap.ok, false);
    assert.equal(scrollWrap.action, 'wrap');

    const badTableRow = validateInsertTarget(
        all.find((i) => i.tag === 'TableRow'),
        { tag: 'LinearLayout', shortTag: 'LinearLayout', children: [] }
    );
    assert.equal(badTableRow.ok, false);
    assert.equal(badTableRow.action, 'block');

    const badGuide = validateInsertTarget(
        all.find((i) => i.label === 'Guideline (H)'),
        { tag: 'LinearLayout', shortTag: 'LinearLayout', children: [] }
    );
    assert.equal(badGuide.ok, false);
    assert.equal(badGuide.action, 'block');

    const inc = buildCatalogSnippet(all.find((i) => i.tag === 'include'), '');
    assert.equal(inc.id, null);
    assert.match(inc.snippet, /<include\s+layout="@layout\/layout_part"/);
});

test('lintLayoutXml catches duplicate IDs, missing targets, unconstrained views, and ScrollView > 1 child', () => {
    const xml = `
    <androidx.constraintlayout.widget.ConstraintLayout xmlns:android="http://schemas.android.com/apk/res/android" xmlns:app="http://schemas.android.com/apk/res-auto" android:layout_width="match_parent" android:layout_height="match_parent">
      <Button android:id="@+id/dup" android:layout_width="wrap_content" android:layout_height="wrap_content" app:layout_constraintStart_toEndOf="@id/nope" />
      <TextView android:id="@+id/dup" android:layout_width="wrap_content" android:layout_height="wrap_content" />
      <ScrollView android:id="@+id/sv" android:layout_width="match_parent" android:layout_height="wrap_content" app:layout_constraintTop_toTopOf="parent">
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" />
      </ScrollView>
    </androidx.constraintlayout.widget.ConstraintLayout>`;
    const issues = lintLayoutXml(xml);
    const codes = new Set(issues.map((i) => i.code));
    assert.ok(codes.has('duplicate-id'));
    assert.ok(codes.has('missing-target'));
    assert.ok(codes.has('unconstrained'));
    assert.ok(codes.has('scroll-multi-child'));
    assert.equal(issues.find((i) => i.code === 'scroll-multi-child')?.quickFix, 'wrap-scroll-children');
});

test('EditText and ProgressBar keep leading <style> tags untouched and bind data-xhlp-path to real view nodes', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout xmlns:android="http://schemas.android.com/apk/res/android" xmlns:app="http://schemas.android.com/apk/res-auto" android:id="@+id/main" android:layout_width="match_parent" android:layout_height="match_parent">
      <EditText android:id="@+id/edit_1" android:layout_width="match_parent" android:layout_height="wrap_content" android:hint="Enter text" app:layout_constraintTop_toTopOf="parent" />
      <ProgressBar android:id="@+id/progress_1" android:layout_width="48dp" android:layout_height="48dp" app:layout_constraintTop_toBottomOf="@id/edit_1" app:layout_constraintStart_toStartOf="parent" />
    </androidx.constraintlayout.widget.ConstraintLayout>`;
    const r = await renderXml(xml, { width: 393, height: 851 });
    assert.doesNotMatch(r.html, /<style[^>]*data-xhlp-path/);
    assert.doesNotMatch(r.html, /<style[^>]*display:\s*flex/);
    assert.match(r.html, /<input[^>]*data-xhlp-path="0\.0"[^>]*id="edit_1"|<input[^>]*id="edit_1"[^>]*data-xhlp-path="0\.0"/);
    assert.match(r.html, /<div[^>]*data-xhlp-path="0\.1"[^>]*id="progress_1"|<div[^>]*id="progress_1"[^>]*data-xhlp-path="0\.1"/);
});
