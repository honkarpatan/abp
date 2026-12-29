import test from 'node:test';
import assert from 'node:assert/strict';
import { renderXml } from '../src/index.js';
import { ConstraintSolver } from '../src/solvers/ConstraintSolver.js';

function getRect(html, id) {
    const m = html.match(new RegExp(`<[^>]*id="${id}"[^>]*style="([^"]*)"`));
    assert.ok(m, `Element #${id} not found`);
    const s = m[1];
    const num = (prop) => {
        const rm = s.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*(-?[\\d.]+)px`));
        return rm ? parseFloat(rm[1]) : null;
    };
    return { x: num('left'), y: num('top'), w: num('width'), h: num('height'), style: s };
}

test('RM01: Wrap-content ConstraintLayout with 2-row GridLayout + ratio + footer sums both rows', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:id="@+id/rm01_root"
        android:layout_width="300dp"
        android:layout_height="wrap_content"
        android:padding="12dp">
        <GridLayout
            android:id="@+id/rm01_grid"
            android:layout_width="276dp"
            android:layout_height="wrap_content"
            android:columnCount="2"
            app:layout_constraintTop_toTopOf="parent"
            app:layout_constraintStart_toStartOf="parent">
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="138 x 92" />
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="B" />
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="C" />
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="D" />
        </GridLayout>
        <TextView
            android:id="@+id/rm01_footer"
            android:layout_width="0dp"
            android:layout_height="32dp"
            android:text="PARENT HEIGHT = 240dp"
            app:layout_constraintTop_toBottomOf="@id/rm01_grid"
            app:layout_constraintStart_toStartOf="parent"
            app:layout_constraintEnd_toEndOf="parent" />
    </androidx.constraintlayout.widget.ConstraintLayout>`;

    const { html } = await renderXml(xml, { width: 360, height: 640 });
    const root = getRect(html, 'rm01_root');
    const grid = getRect(html, 'rm01_grid');
    const footer = getRect(html, 'rm01_footer');

    assert.equal(grid.h, 184, `2-row GridLayout must measure 184px (2x92), got ${grid.h}px`);
    assert.equal(footer.y, 196, `footer must sit below 12px padding + 184px grid = 196px, got ${footer.y}px`);
    assert.equal(root.h, 240, `wrap_content parent must total 12+184+32+12 = 240px, got ${root.h}px`);
});

test('RM01b: Wrap-content ConstraintLayout ignores provisional viewport height for bottom_toBottomOf="parent" footer', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:id="@+id/rm01b_root"
        android:layout_width="292dp"
        android:layout_height="wrap_content"
        android:padding="8dp">
        <GridLayout
            android:id="@+id/rm01b_grid"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:columnCount="2"
            app:layout_constraintTop_toTopOf="parent"
            app:layout_constraintStart_toStartOf="parent"
            app:layout_constraintEnd_toEndOf="parent">
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="138 x 92" />
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="B" />
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="C" />
            <TextView android:layout_width="138dp" android:layout_height="92dp" android:text="D" />
        </GridLayout>
        <TextView
            android:id="@+id/rm01b_footer"
            android:layout_width="0dp"
            android:layout_height="32dp"
            android:layout_marginTop="8dp"
            android:text="PARENT HEIGHT = 240dp"
            app:layout_constraintTop_toBottomOf="@id/rm01b_grid"
            app:layout_constraintBottom_toBottomOf="parent"
            app:layout_constraintStart_toStartOf="parent"
            app:layout_constraintEnd_toEndOf="parent" />
    </androidx.constraintlayout.widget.ConstraintLayout>`;

    const { html } = await renderXml(xml, { width: 360, height: 640 });
    const root = getRect(html, 'rm01b_root');
    const grid = getRect(html, 'rm01b_grid');
    const footer = getRect(html, 'rm01b_footer');

    assert.equal(grid.h, 184, `grid must measure 184px, got ${grid.h}px`);
    assert.equal(footer.y, 200, `footer must sit at 8+184+8 = 200px (no provisional gap), got ${footer.y}px`);
    assert.equal(root.h, 240, `wrap_content parent must measure 8+184+8+32+8 = 240px, got ${root.h}px`);
});

test('RM02: Weighted horizontal chain follows AndroidX Simplex min/max priority, ignores GONE sibling, and snaps edges flush', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:layout_width="276dp"
        android:layout_height="80dp">
        <View
            android:id="@+id/gone_head"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_marginStart="20dp"
            android:visibility="gone"
            app:layout_constraintHorizontal_weight="1"
            app:layout_constraintStart_toStartOf="parent"
            app:layout_constraintEnd_toStartOf="@id/red_max" />
        <TextView
            android:id="@+id/red_max"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:text="MAX 48"
            app:layout_constraintHorizontal_weight="1"
            app:layout_constraintWidth_max="48dp"
            app:layout_constraintStart_toEndOf="@id/gone_head"
            app:layout_constraintEnd_toStartOf="@id/blue_min" />
        <TextView
            android:id="@+id/blue_min"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:text="MIN 84"
            app:layout_constraintHorizontal_weight="1"
            app:layout_constraintWidth_min="84dp"
            app:layout_constraintStart_toEndOf="@id/red_max"
            app:layout_constraintEnd_toStartOf="@id/green_w2" />
        <TextView
            android:id="@+id/green_w2"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:text="WEIGHT 2"
            app:layout_constraintHorizontal_weight="2"
            app:layout_constraintStart_toEndOf="@id/blue_min"
            app:layout_constraintEnd_toEndOf="parent" />
    </androidx.constraintlayout.widget.ConstraintLayout>`;

    const { html } = await renderXml(xml, { width: 300, height: 200 });
    const red = getRect(html, 'red_max');
    const blue = getRect(html, 'blue_min');
    const green = getRect(html, 'green_w2');

    // GONE head margin (20dp) must be ignored => red starts at x=0
    // AndroidX Simplex keeps unconstrained Blue:Green = 1:2 (84:168) exact when Blue's min forces base unit up,
    // shrinking max-capped Red to absorb the 24dp deficit (24 <= 48).
    assert.equal(red.x, 0, `red should start at x=0 (GONE head margin ignored), got ${red.x}`);
    assert.equal(red.w, 24, `red must absorb deficit and shrink to 24 (<= max 48), got ${red.w}`);
    assert.equal(blue.w, 84, `blue must clamp to min=84, got ${blue.w}`);
    assert.equal(green.w, 168, `green must preserve 1:2 weight ratio with blue (2*84=168), got ${green.w}`);
    assert.equal(blue.x, red.x + red.w, 'blue must sit flush against red');
    assert.equal(green.x, blue.x + blue.w, 'green must sit flush against blue');
});

test('RM03: Horizontal wrap_content LinearLayout remeasures match_parent FrameLayout after sibling ConstraintLayout wraps', async () => {
    const xml = `<LinearLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:id="@+id/rm03_parent"
        android:layout_width="292dp"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:padding="8dp">
        <FrameLayout
            android:id="@+id/rm03_left"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:background="#be185d">
            <View
                android:id="@+id/rm03_badge"
                android:layout_width="16dp"
                android:layout_height="16dp"
                android:layout_gravity="bottom|end"
                android:background="#ffffff" />
        </FrameLayout>
        <androidx.constraintlayout.widget.ConstraintLayout
            android:id="@+id/rm03_right"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="2"
            android:layout_marginStart="8dp">
            <View
                android:id="@+id/rm03_top"
                android:layout_width="0dp"
                android:layout_height="23dp"
                android:background="#f59e0b"
                app:layout_constraintTop_toTopOf="parent"
                app:layout_constraintStart_toStartOf="parent"
                app:layout_constraintEnd_toEndOf="parent" />
            <LinearLayout
                android:id="@+id/rm03_mid"
                android:layout_width="0dp"
                android:layout_height="69dp"
                android:orientation="horizontal"
                app:layout_constraintTop_toBottomOf="@id/rm03_top"
                app:layout_constraintStart_toStartOf="parent"
                app:layout_constraintEnd_toEndOf="parent">
                <View android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:background="#14b8a6" />
                <View android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="3" android:background="#6366f1" />
            </LinearLayout>
            <View
                android:id="@+id/rm03_bottom"
                android:layout_width="0dp"
                android:layout_height="24dp"
                android:layout_marginTop="4dp"
                android:background="#22c55e"
                app:layout_constraintTop_toBottomOf="@id/rm03_mid"
                app:layout_constraintBottom_toBottomOf="parent"
                app:layout_constraintStart_toStartOf="parent"
                app:layout_constraintEnd_toEndOf="parent" />
        </androidx.constraintlayout.widget.ConstraintLayout>
    </LinearLayout>`;

    const { html } = await renderXml(xml, { width: 360, height: 640 });
    const parentMatch = html.match(/id="rm03_parent"[^>]*style="([^"]*)"/);
    assert.ok(parentMatch, 'Element #rm03_parent not found');
    const parentMinH = parentMatch[1].match(/min-height\s*:\s*([\d.]+)px/);
    assert.ok(parentMinH, `rm03_parent must have explicit min-height, style=${parentMatch[1]}`);
    assert.equal(parseFloat(parentMinH[1]), 136, `parent min-height must be 8+120+8 = 136px, got ${parentMinH[1]}px`);

    const leftMatch = html.match(/id="rm03_left"[^>]*style="([^"]*)"/);
    assert.ok(leftMatch, 'Element #rm03_left not found');
    const leftH = leftMatch[1].match(/(?:^|;|\s)height\s*:\s*([\d.]+)px/);
    assert.ok(leftH, `rm03_left must have explicit remeasured px height, style=${leftMatch[1]}`);
    assert.equal(parseFloat(leftH[1]), 120, `left FrameLayout must match sibling ConstraintLayout height 120px, got ${leftH[1]}px`);

    const right = getRect(html, 'rm03_right');
    assert.equal(right.h, 120, `right wrap_content ConstraintLayout must measure 23+69+4+24 = 120px, got ${right.h}px`);
});

test('RM02b: Weighted chain distributes leftover space when ALL 0dp members clamp at maxWidth', () => {
    const solver = new ConstraintSolver();
    const children = [
        {
            type: 'View',
            attributes: {
                id: 'a',
                layout_width: '0dp',
                layout_height: '40dp',
                layout_constraintHorizontal_weight: '1',
                layout_constraintWidth_max: '50dp',
                layout_constraintHorizontal_chainStyle: 'spread',
                layout_constraintStart_toStartOf: 'parent',
                layout_constraintEnd_toStartOf: '@id/b'
            }
        },
        {
            type: 'View',
            attributes: {
                id: 'b',
                layout_width: '0dp',
                layout_height: '40dp',
                layout_constraintHorizontal_weight: '1',
                layout_constraintWidth_max: '50dp',
                layout_constraintStart_toEndOf: '@id/a',
                layout_constraintEnd_toEndOf: 'parent'
            }
        }
    ];
    const res = solver.solve(children, 220, 100);
    const a = res.get('a');
    const b = res.get('b');
    assert.equal(a.width, 50);
    assert.equal(b.width, 50);
    // Remaining 120px spread across 3 gaps = 40px each
    assert.equal(a.x, 40);
    assert.equal(b.x, 130);
});

test('RM04: Percent uses content width (minus padding), decimal & W:H ratios honor percent, Barrier & bias work without drift', async () => {
    const xml = `<androidx.constraintlayout.widget.ConstraintLayout
        xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:app="http://schemas.android.com/apk/res-auto"
        android:layout_width="320dp"
        android:layout_height="260dp"
        android:paddingStart="10dp"
        android:paddingEnd="10dp">
        <TextView
            android:id="@+id/box_120x80"
            android:layout_width="0dp"
            android:layout_height="0dp"
            android:text="120 x 80"
            app:layout_constraintWidth_percent="0.4"
            app:layout_constraintDimensionRatio="3:2"
            app:layout_constraintStart_toStartOf="parent"
            app:layout_constraintTop_toTopOf="parent" />
        <TextView
            android:id="@+id/box_180x90"
            android:layout_width="0dp"
            android:layout_height="0dp"
            android:text="180 x 90"
            app:layout_constraintWidth_percent="0.6"
            app:layout_constraintDimensionRatio="2.0"
            app:layout_constraintStart_toStartOf="parent"
            app:layout_constraintTop_toBottomOf="@id/box_120x80" />
        <androidx.constraintlayout.widget.Barrier
            android:id="@+id/b_end"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            app:barrierDirection="end"
            app:constraint_referenced_ids="box_120x80,box_180x90" />
        <TextView
            android:id="@+id/right_col"
            android:layout_width="0dp"
            android:layout_height="170dp"
            android:layout_marginStart="8dp"
            android:text="104dp WIDE"
            app:layout_constraintStart_toEndOf="@id/b_end"
            app:layout_constraintEnd_toEndOf="parent"
            app:layout_constraintTop_toTopOf="parent" />
        <TextView
            android:id="@+id/bias_75"
            android:layout_width="40dp"
            android:layout_height="20dp"
            android:text="75%"
            app:layout_constraintStart_toStartOf="@id/right_col"
            app:layout_constraintEnd_toEndOf="@id/right_col"
            app:layout_constraintHorizontal_bias="0.75"
            app:layout_constraintTop_toBottomOf="@id/right_col" />
    </androidx.constraintlayout.widget.ConstraintLayout>`;

    const { html } = await renderXml(xml, { width: 320, height: 260 });
    // Content width = 320 - 10 - 10 = 300px
    const b1 = getRect(html, 'box_120x80');
    const b2 = getRect(html, 'box_180x90');
    const right = getRect(html, 'right_col');
    const badge = getRect(html, 'bias_75');

    assert.equal(b1.w, 120, `0.4 * 300 content width = 120, got ${b1.w}`);
    assert.equal(b1.h, 80, `120 / (3:2) = 80, got ${b1.h}`);
    assert.equal(b2.w, 180, `0.6 * 300 content width = 180, got ${b2.w}`);
    assert.equal(b2.h, 90, `180 / 2.0 (decimal ratio) = 90, got ${b2.h}`);
    // Barrier end = max(10+120, 10+180) = 190 => right starts at 198, width = 310 - 198 = 112
    assert.equal(right.x, 198, `right_col must sit after barrier(190)+margin(8)=198, got ${right.x}`);
    assert.equal(right.w, 112, `right_col width = 310 - 198 = 112, got ${right.w}`);
    // 75% bias inside [198, 310] with width 40 => 198 + (112-40)*0.75 = 252
    assert.equal(badge.x, 252, `badge horizontal bias 0.75 expected x=252, got ${badge.x}`);
});

test('RM04b: 0dp x 0dp ratio with bias does not accumulate offset across solver passes', () => {
    const solver = new ConstraintSolver();
    const children = [
        {
            type: 'View',
            attributes: {
                id: 'r',
                layout_width: '0dp',
                layout_height: '0dp',
                layout_constraintDimensionRatio: '1:1',
                layout_constraintHorizontal_bias: '0.75',
                layout_constraintVertical_bias: '0.5',
                layout_constraintStart_toStartOf: 'parent',
                layout_constraintEnd_toEndOf: 'parent',
                layout_constraintTop_toTopOf: 'parent',
                layout_constraintBottom_toBottomOf: 'parent'
            }
        }
    ];
    const res = solver.solve(children, 300, 100);
    const r = res.get('r');
    assert.equal(r.width, 100);
    assert.equal(r.height, 100);
    // Available space = 200, bias = 0.75 => x = 150 (never drifted past 300!)
    assert.equal(r.x, 150);
    assert.equal(r.y, 0);
});
