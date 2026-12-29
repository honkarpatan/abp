import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderXml } from '../src/index.js';

function getStyleById(html, id) {
    const m = html.match(new RegExp(`<[^>]*id="${id}"[^>]*style="([^"]*)"`));
    return m ? m[1] : '';
}

test('Test 04: GridLayout supports layout_gravity="baseline" via align-self: baseline', async () => {
    const xml = `<GridLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/t04" android:layout_width="300dp" android:layout_height="85dp"
        android:columnCount="3" android:rowCount="1" android:background="#334155">
        <TextView android:id="@+id/s" android:layout_width="100dp" android:layout_height="wrap_content"
            android:layout_column="0" android:layout_gravity="baseline" android:background="#7C3AED"
            android:text="Small" android:textColor="#FFFFFF" android:textSize="12sp"/>
        <TextView android:id="@+id/b" android:layout_width="100dp" android:layout_height="wrap_content"
            android:layout_column="1" android:layout_gravity="baseline" android:background="#DB2777"
            android:text="BIG" android:textColor="#FFFFFF" android:textSize="36sp"/>
        <TextView android:id="@+id/m" android:layout_width="100dp" android:layout_height="wrap_content"
            android:layout_column="2" android:layout_gravity="baseline" android:background="#2563EB"
            android:text="Medium" android:textColor="#FFFFFF" android:textSize="20sp"/>
    </GridLayout>`;
    const { html } = await renderXml(xml);
    for (const id of ['s', 'b', 'm']) {
        const st = getStyleById(html, id);
        assert.match(st, /align-self:\s*baseline\s*!important/, `${id} should be baseline-aligned`);
    }
});

test('Test 06: ConstraintLayout HorizontalSolver applies layout_margin and layout_marginHorizontal', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:layout_width="300dp" android:layout_height="250dp" android:background="#1E293B">
        <androidx.constraintlayout.widget.Guideline android:id="@+id/split"
            android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:orientation="vertical" app:layout_constraintGuide_percent="0.6"/>
        <GridLayout android:id="@+id/constraint_grid"
            android:layout_width="0dp" android:layout_height="0dp" android:layout_margin="8dp"
            android:columnCount="2" android:rowCount="2" android:background="#312E81"
            app:layout_constraintStart_toStartOf="parent" app:layout_constraintEnd_toStartOf="@id/split"
            app:layout_constraintTop_toTopOf="parent" app:layout_constraintBottom_toBottomOf="parent"/>
        <TextView android:id="@+id/square"
            android:layout_width="0dp" android:layout_height="0dp" android:layout_margin="8dp"
            android:background="#38BDF8" android:text="1:1"
            app:layout_constraintDimensionRatio="H,1:1"
            app:layout_constraintStart_toStartOf="@id/split" app:layout_constraintEnd_toEndOf="parent"
            app:layout_constraintTop_toTopOf="parent"/>
        <FrameLayout android:id="@+id/box"
            android:layout_width="0dp" android:layout_height="0dp" android:layout_margin="8dp"
            android:background="#475569"
            app:layout_constraintStart_toStartOf="@id/split" app:layout_constraintEnd_toEndOf="parent"
            app:layout_constraintTop_toBottomOf="@id/square" app:layout_constraintBottom_toBottomOf="parent"/>
    </androidx.constraintlayout.widget.ConstraintLayout>`;
    const { html } = await renderXml(xml);

    const gridSt = getStyleById(html, 'constraint_grid');
    assert.match(gridSt, /left:\s*8px\s*!important/);
    assert.match(gridSt, /width:\s*164px\s*!important/);
    assert.match(gridSt, /top:\s*8px\s*!important/);
    assert.match(gridSt, /height:\s*234px\s*!important/);
    assert.doesNotMatch(gridSt, /margin-inline-end:\s*8px/);

    const sqSt = getStyleById(html, 'square');
    assert.match(sqSt, /left:\s*188px\s*!important/);
    assert.match(sqSt, /width:\s*104px\s*!important/);
    assert.match(sqSt, /height:\s*104px\s*!important/);

    const boxSt = getStyleById(html, 'box');
    assert.match(boxSt, /left:\s*188px\s*!important/);
    assert.match(boxSt, /width:\s*104px\s*!important/);
    assert.match(boxSt, /top:\s*120px\s*!important/);
    assert.match(boxSt, /height:\s*122px\s*!important/);
});

test('Test 06b: HorizontalSolver directional margin overrides layout_marginHorizontal and layout_margin', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:layout_width="300dp" android:layout_height="100dp">
        <View android:id="@+id/v_horiz"
            android:layout_width="0dp" android:layout_height="20dp"
            android:layout_margin="4dp" android:layout_marginHorizontal="10dp"
            app:layout_constraintStart_toStartOf="parent" app:layout_constraintEnd_toEndOf="parent"
            app:layout_constraintTop_toTopOf="parent"/>
        <View android:id="@+id/v_dir"
            android:layout_width="0dp" android:layout_height="20dp"
            android:layout_marginHorizontal="10dp" android:layout_marginStart="20dp"
            app:layout_constraintStart_toStartOf="parent" app:layout_constraintEnd_toEndOf="parent"
            app:layout_constraintTop_toTopOf="parent"/>
    </androidx.constraintlayout.widget.ConstraintLayout>`;
    const { html } = await renderXml(xml);
    assert.match(getStyleById(html, 'v_horiz'), /left:\s*10px\s*!important/);
    assert.match(getStyleById(html, 'v_horiz'), /width:\s*280px\s*!important/);
    assert.match(getStyleById(html, 'v_dir'), /left:\s*20px\s*!important/);
    assert.match(getStyleById(html, 'v_dir'), /width:\s*270px\s*!important/);
});

test('Test 07: Fixed-height GridLayout promotes match_parent row track to 1fr so asymmetric margins compute exact height', async () => {
    const xml = `<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="300dp" android:layout_height="140dp"
        android:paddingStart="11dp" android:paddingEnd="23dp"
        android:paddingTop="7dp" android:paddingBottom="19dp" android:background="#334155">
        <GridLayout android:id="@+id/t07_grid"
            android:layout_width="match_parent" android:layout_height="match_parent"
            android:columnCount="2" android:rowCount="1" android:background="#0F172A">
            <TextView android:id="@+id/t07_a"
                android:layout_width="0dp" android:layout_height="match_parent"
                android:layout_columnWeight="1" android:layout_gravity="fill"
                android:layout_marginStart="3dp" android:layout_marginEnd="17dp"
                android:layout_marginTop="5dp" android:layout_marginBottom="13dp"
                android:background="#EC4899" android:gravity="center" android:text="A"/>
            <TextView android:id="@+id/t07_b"
                android:layout_width="0dp" android:layout_height="match_parent"
                android:layout_columnWeight="1" android:layout_gravity="fill"
                android:layout_marginStart="9dp" android:layout_marginEnd="4dp"
                android:layout_marginTop="17dp" android:layout_marginBottom="6dp"
                android:background="#06B6D4" android:gravity="center" android:text="B"/>
        </GridLayout>
    </FrameLayout>`;
    const { html } = await renderXml(xml);
    const gridSt = getStyleById(html, 't07_grid');
    assert.match(gridSt, /grid-template-rows:\s*minmax\(0,\s*1fr\);/);
    assert.match(gridSt, /align-content:\s*stretch;/);
    assert.match(getStyleById(html, 't07_a'), /height:calc\(100% - \(5px \+ 13px\)\)/);
    assert.match(getStyleById(html, 't07_b'), /height:calc\(100% - \(17px \+ 6px\)\)/);
});

test('Test 01 & 06: FrameLayout sets dark contrast color on uncolored TextView overlaid on white sibling View', async () => {
    const xml = `<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="100dp" android:layout_height="100dp" android:background="#475569">
        <View android:layout_width="65dp" android:layout_height="65dp" android:layout_gravity="center"
            android:rotation="45" android:background="#F472B6"/>
        <View android:layout_width="38dp" android:layout_height="38dp" android:layout_gravity="center"
            android:background="#FFFFFF"/>
        <TextView android:id="@+id/ok_lbl" android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:layout_gravity="center" android:elevation="8dp" android:text="OK" android:textStyle="bold"/>
        <TextView android:id="@+id/explicit_lbl" android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:layout_gravity="top" android:text="KEEP" android:textColor="#00FF00"/>
    </FrameLayout>`;
    const { html } = await renderXml(xml);
    const okSt = getStyleById(html, 'ok_lbl');
    assert.match(okSt, /color:\s*#3b3b3b/i, 'OK over white sibling should switch to dark contrast text');
    const expSt = getStyleById(html, 'explicit_lbl');
    assert.match(expSt, /color:\s*#00FF00/i, 'Explicit textColor must not be overridden');
});

test('SvgStudioUI uses Acode colorPicker via openXmlColorPicker with zero native <input type="color">', () => {
    const src = fs.readFileSync(new URL('../../abp/src/generation/svg/SvgStudioUI.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /type=["']color["']/);
    assert.match(src, /openXmlColorPicker/);
    assert.match(src, /androidColorToCss/);
    assert.doesNotMatch(src, /#ss-swatch-color/);
});

test('Uneven GridLayout (wrap_content + 0dp + fill + rowSpan=2) keeps auto row tracks and stretches g_tall', async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
    <ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/sv" android:layout_width="match_parent" android:layout_height="match_parent"
        android:background="#0F172A">
        <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content"
            android:orientation="vertical" android:padding="16dp">
            <GridLayout android:id="@+id/demo_grid"
                android:layout_width="match_parent" android:layout_height="wrap_content"
                android:columnCount="3" android:rowCount="3">
                <TextView android:id="@+id/g_span2" android:layout_width="0dp" android:layout_height="72dp"
                    android:layout_columnSpan="2" android:layout_gravity="fill_horizontal"
                    android:layout_margin="4dp" android:background="#2563EB" android:text="SPAN 2 COLUMNS"/>
                <TextView android:id="@+id/g_tall" android:layout_width="0dp" android:layout_height="0dp"
                    android:layout_rowSpan="2" android:layout_gravity="fill"
                    android:layout_margin="4dp" android:background="#0F766E" android:text="ROW\\nSPAN\\n2"/>
                <TextView android:id="@+id/b1" android:layout_width="0dp" android:layout_height="72dp"
                    android:layout_gravity="fill_horizontal" android:layout_margin="4dp"
                    android:background="#334155" android:text="B1"/>
                <TextView android:id="@+id/b2" android:layout_width="0dp" android:layout_height="72dp"
                    android:layout_gravity="fill_horizontal" android:layout_margin="4dp"
                    android:background="#334155" android:text="B2"/>
                <TextView android:id="@+id/footer" android:layout_width="0dp" android:layout_height="64dp"
                    android:layout_columnSpan="3" android:layout_gravity="fill_horizontal"
                    android:layout_margin="4dp" android:background="#7C3AED" android:text="FOOTER"/>
            </GridLayout>
        </LinearLayout>
    </ScrollView>`;
    const { html } = await renderXml(xml);

    assert.match(getStyleById(html, 'sv'), /background-color:\s*#0F172A/i);
    const gridSt = getStyleById(html, 'demo_grid');
    assert.match(gridSt, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)/);
    assert.match(gridSt, /grid-template-rows:\s*repeat\(3,\s*auto\)/);
    assert.doesNotMatch(gridSt, /minmax\(0,\s*0\.5fr\)/);

    const tallSt = getStyleById(html, 'g_tall');
    assert.match(tallSt, /grid-row-end:\s*span 2/);
    assert.match(tallSt, /height:\s*calc\(100% - 8px\)\s*!important/);
    assert.match(tallSt, /width:\s*calc\(100% - 8px\)\s*!important/);
});

test('GridLayout with wrap_content and explicit rowWeight/colWeight uses minmax(auto, fr) so tracks never collapse', async () => {
    const xml = `<GridLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:id="@+id/wgrid" android:layout_width="wrap_content" android:layout_height="wrap_content"
        android:columnCount="2" android:rowCount="1">
        <TextView android:layout_width="80dp" android:layout_height="60dp"
            android:layout_columnWeight="1" android:layout_rowWeight="1" android:text="A"/>
        <TextView android:layout_width="80dp" android:layout_height="60dp"
            android:layout_columnWeight="2" android:layout_rowWeight="1" android:text="B"/>
    </GridLayout>`;
    const { html } = await renderXml(xml);
    const st = getStyleById(html, 'wgrid');
    assert.match(st, /grid-template-columns:\s*minmax\(auto,\s*1fr\)\s+minmax\(auto,\s*2fr\)/);
    assert.match(st, /grid-template-rows:\s*minmax\(auto,\s*1fr\)/);
});
