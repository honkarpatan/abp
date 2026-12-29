import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCenter, applyMatchSize, addGuidelineHelper, clearViewConstraints } from '../src/editor/index.js';

const CL_XML = `<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:id="@+id/root"
    android:layout_width="match_parent"
    android:layout_height="match_parent">
    <Button
        android:id="@+id/btn"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Tap" />
</androidx.constraintlayout.widget.ConstraintLayout>`;

const RL_XML = `<RelativeLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent">
    <TextView
        android:id="@+id/tv"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Hello" />
</RelativeLayout>`;

const LL_XML = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical">
    <ImageView
        android:id="@+id/img"
        android:layout_width="48dp"
        android:layout_height="48dp"
        android:layout_gravity="start|bottom" />
</LinearLayout>`;

test('applyCenter handles ConstraintLayout h, v, and both with 0.5 bias', () => {
    const h = applyCenter(CL_XML, '0.0', 'h');
    assert.match(h, /app:layout_constraintStart_toStartOf="parent"/);
    assert.match(h, /app:layout_constraintEnd_toEndOf="parent"/);
    assert.match(h, /app:layout_constraintHorizontal_bias="0\.5"/);
    assert.doesNotMatch(h, /layout_constraintTop_toTopOf/);

    const v = applyCenter(CL_XML, '0.0', 'v');
    assert.match(v, /app:layout_constraintTop_toTopOf="parent"/);
    assert.match(v, /app:layout_constraintBottom_toBottomOf="parent"/);
    assert.match(v, /app:layout_constraintVertical_bias="0\.5"/);
    assert.doesNotMatch(v, /layout_constraintStart_toStartOf/);

    const both = applyCenter(CL_XML, '0.0', 'both');
    assert.match(both, /app:layout_constraintStart_toStartOf="parent"/);
    assert.match(both, /app:layout_constraintEnd_toEndOf="parent"/);
    assert.match(both, /app:layout_constraintTop_toTopOf="parent"/);
    assert.match(both, /app:layout_constraintBottom_toBottomOf="parent"/);
});

test('applyCenter adapts to RelativeLayout attributes cleanly', () => {
    const both = applyCenter(RL_XML, '0.0', 'both');
    assert.match(both, /android:layout_centerInParent="true"/);

    const h = applyCenter(both, '0.0', 'h');
    assert.match(h, /android:layout_centerHorizontal="true"/);
    assert.doesNotMatch(h, /layout_centerInParent/);

    const vOnly = applyCenter(RL_XML, '0.0', 'v');
    assert.match(vOnly, /android:layout_centerVertical="true"/);
    assert.doesNotMatch(vOnly, /layout_centerInParent/);

    // Combining H then V promotes cleanly to centerInParent
    const hv = applyCenter(h, '0.0', 'v');
    assert.match(hv, /android:layout_centerInParent="true"/);
    assert.doesNotMatch(hv, /layout_centerHorizontal/);
    assert.doesNotMatch(hv, /layout_centerVertical/);
});

test('applyCenter merges layout_gravity tokens on LinearLayout / FrameLayout', () => {
    const h = applyCenter(LL_XML, '0.0', 'h');
    assert.match(h, /android:layout_gravity="bottom\|center_horizontal"/);

    // Vertical LinearLayout ignores main-axis vertical centering
    assert.equal(applyCenter(h, '0.0', 'v'), h);

    // FrameLayout supports both H and V; adding V removes conflicting 'bottom' and promotes to 'center'
    const FL_XML = LL_XML.replaceAll('LinearLayout', 'FrameLayout');
    const fh = applyCenter(FL_XML, '0.0', 'h');
    assert.match(fh, /android:layout_gravity="bottom\|center_horizontal"/);
    const fb = applyCenter(fh, '0.0', 'v');
    assert.match(fb, /android:layout_gravity="center"/);

    const both = applyCenter(FL_XML, '0.0', 'both');
    assert.match(both, /android:layout_gravity="center"/);
});

test('applyMatchSize uses 0dp+anchors in ConstraintLayout and match_parent elsewhere', () => {
    const clW = applyMatchSize(CL_XML, '0.0', 'width');
    assert.match(clW, /android:layout_width="0dp"/);
    assert.match(clW, /app:layout_constraintStart_toStartOf="parent"/);
    assert.match(clW, /app:layout_constraintEnd_toEndOf="parent"/);

    const rlW = applyMatchSize(RL_XML, '0.0', 'width');
    assert.match(rlW, /android:layout_width="match_parent"/);

    const llH = applyMatchSize(LL_XML, '0.0', 'height');
    assert.match(llH, /android:layout_height="match_parent"/);
});

test('addGuidelineHelper inserts unique Guideline inside ConstraintLayout and rejects non-CL parents', () => {
    const r1 = addGuidelineHelper(CL_XML, '0', 'horizontal', 0.5);
    assert.equal(r1.ok, true);
    assert.equal(r1.id, 'guideline_h_1');
    assert.match(r1.xml, /androidx\.constraintlayout\.widget\.Guideline/);
    assert.match(r1.xml, /app:layout_constraintGuide_percent="0\.5"/);

    const r2 = addGuidelineHelper(r1.xml, '0', 'horizontal', 0.25);
    assert.equal(r2.ok, true);
    assert.equal(r2.id, 'guideline_h_2');

    const bad = addGuidelineHelper(RL_XML, '0', 'vertical', 0.5);
    assert.equal(bad.ok, false);
    assert.match(bad.reason, /ConstraintLayout/);

    const cleared = clearViewConstraints(applyCenter(CL_XML, '0.0', 'both'), '0.0');
    assert.doesNotMatch(cleared, /layout_constraintStart_toStartOf/);
    assert.doesNotMatch(cleared, /layout_constraintTop_toTopOf/);
});
