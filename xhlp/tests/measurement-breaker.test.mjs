import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderXml } from '../src/index.js';
import { solveGridTracks } from '../src/solvers/GridTrackSolver.js';

function getStyleById(html, id) {
    const m = html.match(new RegExp(`<[^>]*id="${id}"[^>]*style="([^"]*)"`));
    return m ? m[1] : '';
}

function getNumProp(style, prop) {
    const m = style.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*(-?[\\d.]+)px`));
    return m ? parseFloat(m[1]) : null;
}

test('MB01: LinearLayout negative weight redistribution (120/120/120 in 300dp with weights 1/2/3)', async () => {
    const xml = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/ll_neg" android:layout_width="300dp" android:layout_height="54dp"
        android:orientation="horizontal" android:baselineAligned="false">
        <TextView android:id="@+id/w1" android:layout_width="120dp" android:layout_height="match_parent" android:layout_weight="1" android:text="110dp"/>
        <TextView android:id="@+id/w2" android:layout_width="120dp" android:layout_height="match_parent" android:layout_weight="2" android:text="100dp"/>
        <TextView android:id="@+id/w3" android:layout_width="120dp" android:layout_height="match_parent" android:layout_weight="3" android:text="90dp"/>
    </LinearLayout>`;
    const { html } = await renderXml(xml);
    const s1 = getStyleById(html, 'w1');
    const s2 = getStyleById(html, 'w2');
    const s3 = getStyleById(html, 'w3');
    // Must include base 120px + (100% - 360px) * ratio and NOT clamp min-width to 120px
    assert.match(s1, /calc\(120px \+ \(100% - 360px\) \* 0\.1666/);
    assert.match(s2, /calc\(120px \+ \(100% - 360px\) \* 0\.3333/);
    assert.match(s3, /calc\(120px \+ \(100% - 360px\) \* 0\.5\)/);
    assert.doesNotMatch(s1, /min-width:\s*120px/);
    assert.doesNotMatch(s2, /max-width:\s*120px/);
});

test('MB02: LinearLayout explicit weightSum with gravity="center" emits NO phantom spacer', async () => {
    const xml = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/ll_ws" android:layout_width="300dp" android:layout_height="64dp"
        android:orientation="horizontal" android:gravity="center" android:weightSum="4"
        android:paddingStart="10dp" android:paddingEnd="10dp">
        <TextView android:id="@+id/c0" android:layout_width="40dp" android:layout_height="match_parent" android:text="40"/>
        <TextView android:id="@+id/c1" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:text="60"/>
        <TextView android:id="@+id/c2" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:text="60"/>
    </LinearLayout>`;
    const { html } = await renderXml(xml);
    assert.doesNotMatch(html, /ll-weight-spacer/);
    assert.match(getStyleById(html, 'll_ws'), /justify-content:\s*center/);
    assert.match(getStyleById(html, 'c1'), /calc\(\(100% - 40px\) \* 0\.25\)/);
    assert.match(getStyleById(html, 'c2'), /calc\(\(100% - 40px\) \* 0\.25\)/);
});

test('MB03: FrameLayout measureAllChildren keeps GONE child in layout measurement', async () => {
    const xml = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="300dp" android:layout_height="wrap_content" android:orientation="horizontal">
        <FrameLayout android:id="@+id/f_false" android:layout_width="145dp" android:layout_height="wrap_content"
            android:measureAllChildren="false">
            <View android:id="@+id/g_false" android:layout_width="130dp" android:layout_height="108dp" android:visibility="gone"/>
            <TextView android:layout_width="match_parent" android:layout_height="36dp" android:text="FALSE"/>
        </FrameLayout>
        <FrameLayout android:id="@+id/f_true" android:layout_width="145dp" android:layout_height="wrap_content"
            android:measureAllChildren="true">
            <View android:id="@+id/g_true" android:layout_width="130dp" android:layout_height="108dp" android:visibility="gone"/>
            <TextView android:layout_width="match_parent" android:layout_height="36dp" android:text="TRUE"/>
        </FrameLayout>
    </LinearLayout>`;
    const { html } = await renderXml(xml);
    const sFalse = getStyleById(html, 'g_false');
    const sTrue = getStyleById(html, 'g_true');
    assert.match(sFalse, /display:\s*none\s*!important/);
    assert.doesNotMatch(sTrue, /display:\s*none/);
    assert.match(sTrue, /visibility:\s*hidden\s*!important/);
    assert.match(sTrue, /height:\s*108px/);
});

test('MB04: Nested LinearLayout non-zero base width (30dp w=1, 0dp w=2 in 180dp) resolves to 80dp + 100dp', async () => {
    const xml = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="180dp" android:layout_height="80dp" android:orientation="horizontal">
        <TextView android:id="@+id/n1" android:layout_width="30dp" android:layout_height="match_parent" android:layout_weight="1" android:text="80"/>
        <TextView android:id="@+id/n2" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="2" android:text="100"/>
    </LinearLayout>`;
    const { html } = await renderXml(xml);
    assert.match(getStyleById(html, 'n1'), /calc\(30px \+ \(100% - 30px\) \* 0\.3333/);
    assert.match(getStyleById(html, 'n2'), /calc\(\(100% - 30px\) \* 0\.6666/);
});

test('MB05: solveGridTracks & GridLayout solve cross-row spans to [60, 90, 70, 80]', async () => {
    const solved = solveGridTracks({
        count: 4,
        availSize: 300,
        weights: [1, 1, 1, 1],
        constraints: [
            { start: 2, span: 2, size: 150 },
            { start: 0, span: 2, size: 150 },
            { start: 3, span: 1, size: 80 },
            { start: 0, span: 1, size: 60 },
            { start: 1, span: 2, size: 160 },
        ],
        hasBounded: true,
    });
    assert.equal(solved.solved, true);
    assert.deepEqual(solved.tracks, [60, 90, 70, 80]);

    const xml = `<GridLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/cross_grid" android:layout_width="300dp" android:layout_height="120dp"
        android:columnCount="4" android:rowCount="3">
        <FrameLayout android:layout_width="150dp" android:layout_height="40dp" android:layout_row="1" android:layout_column="2" android:layout_columnSpan="2"/>
        <TextView android:layout_width="150dp" android:layout_height="40dp" android:layout_row="1" android:layout_column="0" android:layout_columnSpan="2"/>
        <TextView android:layout_width="80dp" android:layout_height="40dp" android:layout_row="0" android:layout_column="3"/>
        <TextView android:layout_width="60dp" android:layout_height="40dp" android:layout_row="0" android:layout_column="0"/>
        <LinearLayout android:layout_width="160dp" android:layout_height="40dp" android:layout_row="0" android:layout_column="1" android:layout_columnSpan="2"/>
        <TextView android:layout_width="0dp" android:layout_height="40dp" android:layout_row="2" android:layout_column="0" android:layout_gravity="fill_horizontal"/>
        <TextView android:layout_width="0dp" android:layout_height="40dp" android:layout_row="2" android:layout_column="1" android:layout_gravity="fill_horizontal"/>
        <TextView android:layout_width="0dp" android:layout_height="40dp" android:layout_row="2" android:layout_column="2" android:layout_gravity="fill_horizontal"/>
        <TextView android:layout_width="0dp" android:layout_height="40dp" android:layout_row="2" android:layout_column="3" android:layout_gravity="fill_horizontal"/>
    </GridLayout>`;
    const { html } = await renderXml(xml);
    assert.match(getStyleById(html, 'cross_grid'), /grid-template-columns:\s*60px 90px 70px 80px/);
});

test('MB06: TableLayout supports shrinkColumns, layout_column skip, and layout_span', async () => {
    const xml = `<TableLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/tbl" android:layout_width="300dp" android:layout_height="wrap_content"
        android:shrinkColumns="1" android:stretchColumns="1">
        <TableRow android:id="@+id/r0" android:layout_width="match_parent" android:layout_height="wrap_content">
            <TextView android:id="@+id/t00" android:layout_width="60dp" android:layout_height="38dp" android:text="60"/>
            <TextView android:id="@+id/t01" android:layout_width="200dp" android:layout_height="38dp" android:text="160"/>
            <TextView android:id="@+id/t02" android:layout_width="40dp" android:layout_height="38dp" android:text="80"/>
        </TableRow>
        <TableRow android:id="@+id/r1" android:layout_width="match_parent" android:layout_height="wrap_content">
            <TextView android:id="@+id/t12" android:layout_width="80dp" android:layout_height="38dp" android:layout_column="2" android:text="80"/>
        </TableRow>
        <TableRow android:id="@+id/r2" android:layout_width="match_parent" android:layout_height="wrap_content">
            <TextView android:id="@+id/t20" android:layout_width="0dp" android:layout_height="38dp" android:layout_column="0" android:layout_span="2" android:text="SPAN 220"/>
            <TextView android:id="@+id/t22" android:layout_width="80dp" android:layout_height="38dp" android:text="80"/>
        </TableRow>
    </TableLayout>`;
    const { html } = await renderXml(xml);
    assert.match(getStyleById(html, 'r0'), /grid-template-columns:\s*60px 160px 80px/);
    assert.match(getStyleById(html, 't01'), /width:\s*160px\s*!important/);
    assert.match(getStyleById(html, 't12'), /grid-column:\s*3\s*\/\s*span 1/);
    assert.match(getStyleById(html, 't20'), /grid-column:\s*1\s*\/\s*span 2/);
    assert.match(getStyleById(html, 't20'), /width:\s*220px\s*!important/);
});

test('MB07: FrameLayout clipChildren/clipToPadding and elevation Z-ordering', async () => {
    const xml = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="300dp" android:layout_height="110dp" android:orientation="horizontal">
        <FrameLayout android:id="@+id/clip_on" android:layout_width="145dp" android:layout_height="96dp"
            android:padding="16dp" android:clipChildren="true" android:clipToPadding="true">
            <TextView android:id="@+id/z_top" android:layout_width="48dp" android:layout_height="24dp" android:elevation="12dp" android:text="TOP"/>
            <View android:layout_width="100dp" android:layout_height="70dp" android:layout_marginStart="-12dp" android:layout_marginTop="-12dp"/>
        </FrameLayout>
        <FrameLayout android:id="@+id/clip_off" android:layout_width="145dp" android:layout_height="96dp"
            android:padding="16dp" android:clipChildren="false" android:clipToPadding="false"/>
    </LinearLayout>`;
    const { html } = await renderXml(xml);
    const clipOn = getStyleById(html, 'clip_on');
    const clipOff = getStyleById(html, 'clip_off');
    assert.match(clipOn, /clip-path:\s*inset\(16px 16px 16px 16px\)/);
    assert.match(clipOff, /overflow:\s*visible/);
    assert.doesNotMatch(clipOff, /clip-path/);
    assert.match(getStyleById(html, 'z_top'), /z-index:\s*22/);
});

test('MB08: ConstraintLayout packed chain preserves additive goneMargins across GONE view', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:layout_width="300dp" android:layout_height="110dp">
        <TextView android:id="@+id/packed_a" android:layout_width="60dp" android:layout_height="48dp"
            app:layout_constraintStart_toStartOf="parent" app:layout_constraintEnd_toStartOf="@id/packed_gone"
            app:layout_constraintTop_toTopOf="parent" app:layout_constraintHorizontal_chainStyle="packed"
            app:layout_constraintHorizontal_bias="0.75" app:layout_goneMarginEnd="12dp"/>
        <View android:id="@+id/packed_gone" android:layout_width="90dp" android:layout_height="48dp"
            android:visibility="gone"
            app:layout_constraintStart_toEndOf="@id/packed_a" app:layout_constraintEnd_toStartOf="@id/packed_c"
            app:layout_constraintTop_toTopOf="@id/packed_a"/>
        <TextView android:id="@+id/packed_c" android:layout_width="70dp" android:layout_height="48dp"
            app:layout_constraintStart_toEndOf="@id/packed_gone" app:layout_constraintEnd_toEndOf="parent"
            app:layout_constraintTop_toTopOf="@id/packed_a" app:layout_goneMarginStart="18dp"/>
    </androidx.constraintlayout.widget.ConstraintLayout>`;
    const { html } = await renderXml(xml);
    // Total chain = 60 + 12 + 18 + 70 = 160; remaining = 140; bias 0.75 -> A at 105, C at 195
    assert.equal(getNumProp(getStyleById(html, 'packed_a'), 'left'), 105);
    assert.equal(getNumProp(getStyleById(html, 'packed_c'), 'left'), 195);
});

test('MB09: ConstraintLayout Barrier honors barrierMargin and barrierAllowsGoneWidgets="false"', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:layout_width="300dp" android:layout_height="100dp">
        <View android:id="@+id/bar_vis" android:layout_width="90dp" android:layout_height="28dp"
            app:layout_constraintStart_toStartOf="parent" app:layout_constraintTop_toTopOf="parent"/>
        <View android:id="@+id/bar_inv" android:layout_width="50dp" android:layout_height="28dp"
            android:visibility="invisible" android:layout_marginStart="120dp"
            app:layout_constraintStart_toStartOf="parent" app:layout_constraintTop_toTopOf="parent"/>
        <View android:id="@+id/bar_gone" android:layout_width="260dp" android:layout_height="28dp"
            android:visibility="gone"
            app:layout_constraintEnd_toEndOf="parent" app:layout_constraintTop_toTopOf="parent"/>
        <androidx.constraintlayout.widget.Barrier android:id="@+id/mb_bar"
            android:layout_width="wrap_content" android:layout_height="wrap_content"
            app:barrierDirection="right" app:barrierAllowsGoneWidgets="false" app:barrierMargin="10dp"
            app:constraint_referenced_ids="bar_vis,bar_inv,bar_gone"/>
        <TextView android:id="@+id/after_bar" android:layout_width="0dp" android:layout_height="40dp"
            app:layout_constraintStart_toEndOf="@id/mb_bar" app:layout_constraintEnd_toEndOf="parent"
            app:layout_constraintTop_toTopOf="parent"/>
    </androidx.constraintlayout.widget.ConstraintLayout>`;
    const { html } = await renderXml(xml);
    // bar_inv ends at 170; +10 barrierMargin -> 180; after_bar width = 120
    assert.equal(getNumProp(getStyleById(html, 'after_bar'), 'left'), 180);
    assert.equal(getNumProp(getStyleById(html, 'after_bar'), 'width'), 120);
});

test('MB10: FrameLayout asymmetric center gravity applies full (mL-mR, mT-mB) offset', async () => {
    const xml = `<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="300dp" android:layout_height="120dp"
        android:paddingLeft="10dp" android:paddingRight="30dp"
        android:paddingTop="8dp" android:paddingBottom="12dp">
        <TextView android:id="@+id/asym" android:layout_width="60dp" android:layout_height="40dp"
            android:layout_gravity="center"
            android:layout_marginLeft="24dp" android:layout_marginRight="4dp"
            android:layout_marginTop="3dp" android:layout_marginBottom="13dp"
            android:text="130,28"/>
    </FrameLayout>`;
    const { html } = await renderXml(xml);
    const st = getStyleById(html, 'asym');
    assert.match(st, /left:\s*20px\s*!important/);
    assert.match(st, /top:\s*-10px\s*!important/);
    assert.match(st, /margin-left:\s*0px\s*!important/);
    assert.match(st, /margin-top:\s*0px\s*!important/);
});

test('Blueprint CSS suppresses internal __auto_id_ labels', () => {
    const css = fs.readFileSync(new URL('../../abp/src/styles/preview/blueprint.js', import.meta.url), 'utf8');
    assert.match(css, /:not\(\[id\^="__auto_id_"\]\)::before/);
});
