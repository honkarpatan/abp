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
