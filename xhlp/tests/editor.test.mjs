import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildSourceMap,
    findNodeByPath,
    findNodeById,
    setAttr,
    insertChildAt,
    removeNode,
    moveNodeTo,
    setConstraintAnchor,
    clearConstraintSide,
    setConstraintMargin,
    setConstraintBias,
} from '../src/editor/index.js';

const SAMPLE_CL = `<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <!-- Keep this comment intact -->
    <ImageView
        android:id="@+id/logo"
        android:layout_width="120dp"
        android:layout_height="120dp"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintTop_toTopOf="parent"
        android:layout_marginTop="48dp" />

    <TextView
        android:id="@+id/title"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Hello" />
</androidx.constraintlayout.widget.ConstraintLayout>
`;

test('sourceMap indexes path, ID, and preserves comments', () => {
    const map = buildSourceMap(SAMPLE_CL);
    assert.equal(map.root.shortTag, 'ConstraintLayout');
    const logo = findNodeById(map, 'logo');
    assert.equal(logo.path, '0.0');
    assert.equal(logo.attrs['android:layout_width'], '120dp');
    const title = findNodeByPath(map, '0.1');
    assert.equal(title.id, 'title');
});

test('setAttr patches only the target range and preserves comments & CRLF', () => {
    const crlf = SAMPLE_CL.replace(/\n/g, '\r\n');
    const next = setAttr(crlf, '0.0', 'android:layout_width', '140dp');
    assert.ok(next.includes('<!-- Keep this comment intact -->'));
    assert.ok(next.includes('\r\n'));
    assert.ok(next.includes('android:layout_width="140dp"'));
    assert.ok(next.includes('android:layout_height="120dp"'));
});

test('setAttr removes attribute when empty and auto-adds xmlns:app when missing', () => {
    const minimal = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent"><TextView android:id="@+id/t1" android:layout_width="wrap_content" android:layout_height="wrap_content" /></LinearLayout>`;
    const withApp = setAttr(minimal, '0.0', 'app:layout_constraintTop_toTopOf', 'parent');
    assert.ok(withApp.includes('xmlns:app="http://schemas.android.com/apk/res-auto"'));
    const removed = setAttr(withApp, '0.0', 'app:layout_constraintTop_toTopOf', '');
    assert.ok(!removed.includes('layout_constraintTop_toTopOf'));
});

test('constraint anchor +, x, margin, bias, and cycle guard work accurately', () => {
    const added = setConstraintAnchor(SAMPLE_CL, '0.0', 'bottom', 'parent', 'same', '16dp');
    assert.equal(added.ok, true);
    assert.ok(added.xml.includes('app:layout_constraintBottom_toBottomOf="parent"'));
    assert.ok(added.xml.includes('android:layout_marginBottom="16dp"'));

    const cleared = clearConstraintSide(added.xml, '0.0', 'top');
    assert.ok(!cleared.includes('layout_constraintTop_toTopOf'));

    const biased = setConstraintBias(SAMPLE_CL, '0.0', 'horizontal', 0.25);
    assert.ok(biased.includes('app:layout_constraintHorizontal_bias="0.25"'));

    const margined = setConstraintMargin(SAMPLE_CL, '0.0', 'top', '24');
    assert.ok(margined.includes('android:layout_marginTop="24dp"'));

    // Self-constraint rejected
    const selfRef = setConstraintAnchor(SAMPLE_CL, '0.0', 'bottom', 'logo', 'opposite');
    assert.equal(selfRef.ok, false);

    // Indirect cycle rejected: logo.bottom -> title, then title.top -> logo
    const step1 = setConstraintAnchor(SAMPLE_CL, '0.0', 'bottom', 'title', 'opposite');
    assert.equal(step1.ok, true);
    const step2 = setConstraintAnchor(step1.xml, '0.1', 'top', 'logo', 'opposite');
    assert.equal(step2.ok, false);
    assert.match(step2.reason, /Circular/i);
});

test('insertChildAt, moveNodeTo, and removeNode preserve sibling order', () => {
    const inserted = insertChildAt(
        SAMPLE_CL,
        '0',
        `<Button\n    android:id="@+id/btn_top"\n    android:layout_width="wrap_content"\n    android:layout_height="wrap_content" />`,
        0
    );
    const map1 = buildSourceMap(inserted);
    assert.equal(map1.root.children.map((c) => c.id).join(','), 'btn_top,logo,title');

    const moved = moveNodeTo(inserted, '0.2', '0', 0);
    const map2 = buildSourceMap(moved);
    assert.equal(map2.root.children.map((c) => c.id).join(','), 'title,btn_top,logo');

    const removed = removeNode(moved, '0.1');
    const map3 = buildSourceMap(removed);
    assert.equal(map3.root.children.map((c) => c.id).join(','), 'title,logo');
});

test('setAttr formats only the modified opening tag onto indented lines without touching siblings', () => {
    const src = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent">\n    <Button android:id="@+id/b1" android:layout_width="wrap_content" />\n    <TextView android:id="@+id/t_keep" android:text="Stay one line" />\n</LinearLayout>`;
    const next = setAttr(src, '0.0', 'android:background', '@drawable/btn_bg');
    assert.equal(
        next,
        `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent">\n    <Button\n        android:id="@+id/b1"\n        android:layout_width="wrap_content"\n        android:background="@drawable/btn_bg" />\n    <TextView android:id="@+id/t_keep" android:text="Stay one line" />\n</LinearLayout>`
    );

    // Adding an app:* attribute directly on root must not overlap or duplicate xmlns:app
    const onRoot = setAttr(src, '0', 'app:cardCornerRadius', '12dp');
    assert.equal((onRoot.match(/xmlns:app=/g) || []).length, 1);
    assert.ok(onRoot.includes('\n    xmlns:app="http://schemas.android.com/apk/res-auto"'));
    assert.ok(onRoot.includes('\n    app:cardCornerRadius="12dp"'));
    // Untouched child stays byte-identical
    assert.ok(onRoot.includes('    <TextView android:id="@+id/t_keep" android:text="Stay one line" />'));
});

test('insertChildAt formats single-line inserted snippets onto indented lines', () => {
    const src = `<LinearLayout\n    xmlns:android="http://schemas.android.com/apk/res/android"\n    android:layout_width="match_parent"\n    android:layout_height="match_parent">\n</LinearLayout>`;
    const snippet = `<View android:id="@+id/v1" android:layout_width="match_parent" android:layout_height="1dp" />`;
    const next = insertChildAt(src, '0', snippet, -1);
    assert.equal(
        next,
        `<LinearLayout\n    xmlns:android="http://schemas.android.com/apk/res/android"\n    android:layout_width="match_parent"\n    android:layout_height="match_parent">\n    <View\n        android:id="@+id/v1"\n        android:layout_width="match_parent"\n        android:layout_height="1dp" />\n</LinearLayout>`
    );
});

