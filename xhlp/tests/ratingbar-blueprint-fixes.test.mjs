import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderXml } from '../src/index.js';
import { ConstraintExtractor } from '../src/renderers/blueprint/core/ConstraintExtractor.js';
import { GeometryHelper } from '../src/renderers/blueprint/utils/GeometryHelper.js';
import { LineDrawer } from '../src/renderers/blueprint/drawers/LineDrawer.js';
import { LogManager } from '../src/core/LogManager.js';

const EXTREME_CL_XML = `<?xml version="1.0" encoding="utf-8"?>
<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="match_parent">
  <androidx.constraintlayout.widget.ConstraintLayout
      android:id="@+id/root_cl"
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:padding="12dp">

    <androidx.constraintlayout.widget.Guideline
        android:id="@+id/guide_vertical"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        app:layout_constraintGuide_percent="0.25"/>

    <androidx.constraintlayout.widget.Barrier
        android:id="@+id/right_barrier"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        app:barrierDirection="end"
        app:constraint_referenced_ids="chain_a"/>

    <TextView
        android:id="@+id/chain_a"
        android:layout_width="0dp"
        android:layout_height="44dp"
        android:text="CHAIN 1"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent"/>

    <View
        android:id="@+id/gone_anchor"
        android:layout_width="80dp"
        android:layout_height="20dp"
        android:visibility="gone"
        app:layout_constraintTop_toBottomOf="@id/chain_a"
        app:layout_constraintStart_toStartOf="parent"/>

    <TextView
        android:id="@+id/gone_target"
        android:layout_width="0dp"
        android:layout_height="48dp"
        android:text="GONE TARGET"
        app:layout_constraintTop_toTopOf="@id/gone_anchor"
        app:layout_constraintStart_toEndOf="@id/gone_anchor"
        app:layout_constraintEnd_toEndOf="parent"/>

    <androidx.constraintlayout.widget.Group
        android:id="@+id/test_group"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        app:constraint_referenced_ids="chain_a"/>

    <androidx.constraintlayout.helper.widget.Flow
        android:id="@+id/test_flow"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        app:constraint_referenced_ids="chain_a"
        app:layout_constraintTop_toBottomOf="@id/gone_target"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent"/>

    <TextView
        android:id="@+id/final_marker"
        android:layout_width="0dp"
        android:layout_height="40dp"
        android:text="FINAL"
        app:layout_constraintTop_toBottomOf="@id/test_flow"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent"/>
  </androidx.constraintlayout.widget.ConstraintLayout>
</ScrollView>`;

test('RatingBar renders exact half-star, partial-star, full and empty stars without clipPath IDs', async () => {
    const xml = `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
        android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="vertical">
        <RatingBar android:id="@+id/rb_half" android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:numStars="5" android:rating="4.5" android:stepSize="0.5" android:isIndicator="true"
            android:progressTint="#FACC15" android:progressBackgroundTint="#334155"/>
        <RatingBar android:id="@+id/rb_partial" android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:numStars="5" android:rating="2.2" android:stepSize="0.1"/>
        <RatingBar android:id="@+id/rb_quantize" android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:numStars="5" android:rating="3.3" android:stepSize="0.5"/>
    </LinearLayout>`;
    const { html } = await renderXml(xml);

    const rbHalf = html.match(/id="rb_half"[\s\S]*?<\/div>/)?.[0] || '';
    assert.match(rbHalf, /data-rating="4\.5"/);
    assert.match(rbHalf, /data-step-size="0\.5"/);
    assert.equal((rbHalf.match(/rating-star-full/g) || []).length, 4);
    assert.equal((rbHalf.match(/rating-star-half/g) || []).length, 1);
    assert.equal((rbHalf.match(/rating-star-empty/g) || []).length, 0);
    assert.match(rbHalf, /data-fill="50"/);
    assert.doesNotMatch(rbHalf, /cursor:pointer/);
    assert.doesNotMatch(rbHalf, /<clipPath/i);

    const rbPartial = html.match(/id="rb_partial"[\s\S]*?<\/div>/)?.[0] || '';
    assert.match(rbPartial, /data-rating="2\.2"/);
    assert.equal((rbPartial.match(/rating-star-full/g) || []).length, 2);
    assert.equal((rbPartial.match(/rating-star-partial/g) || []).length, 1);
    assert.equal((rbPartial.match(/rating-star-empty/g) || []).length, 2);
    assert.match(rbPartial, /data-fill="20"/);
    assert.doesNotMatch(rbPartial, /<clipPath/i);

    const rbQuant = html.match(/id="rb_quantize"[\s\S]*?<\/div>/)?.[0] || '';
    assert.match(rbQuant, /data-rating="3\.5"/);
    assert.equal((rbQuant.match(/rating-star-full/g) || []).length, 3);
    assert.equal((rbQuant.match(/rating-star-half/g) || []).length, 1);
    assert.equal((rbQuant.match(/rating-star-empty/g) || []).length, 1);
});

test('ConstraintExtractor flags isGone, isFlow, isGroup, isHelper accurately', async () => {
    const prevWindow = globalThis.window;
    globalThis.window = globalThis;
    try {
        await renderXml(EXTREME_CL_XML);
        const solver = globalThis.__latestConstraintSolver;
        assert.ok(solver && solver.nodeMap, 'ConstraintSolver nodeMap should exist');

        const extractor = new ConstraintExtractor();
        const byId = extractor.extract(solver.nodeMap);

        assert.equal(byId.get('gone_anchor')?.isGone, true);
        assert.equal(byId.get('test_flow')?.isFlow, true);
        assert.equal(byId.get('test_flow')?.isHelper, true);
        assert.equal(byId.get('test_group')?.isGroup, true);
        assert.equal(byId.get('test_group')?.isHelper, true);
        assert.equal(byId.get('guide_vertical')?.isGuideline, true);
        assert.equal(byId.get('guide_vertical')?.isHelper, true);
        assert.equal(byId.get('right_barrier')?.isBarrier, true);
        assert.equal(byId.get('right_barrier')?.isHelper, true);
        assert.equal(byId.get('chain_a')?.isGone, false);
        assert.equal(byId.get('chain_a')?.isHelper, false);
    } finally {
        if (prevWindow === undefined) delete globalThis.window;
        else globalThis.window = prevWindow;
    }
});

test('GeometryHelper.getTargetRect returns null for display:none or zero-sized origin elements', () => {
    const geom = new GeometryHelper();
    const hiddenEl = {
        style: { display: 'none' },
        getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    };
    const zeroEl = {
        style: { display: 'block' },
        getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    };
    const visibleEl = {
        style: { display: 'block' },
        getBoundingClientRect: () => ({ left: 40, top: 120, right: 140, bottom: 160, width: 100, height: 40 }),
    };
    const els = { gone_anchor: hiddenEl, zero_node: zeroEl, visible_node: visibleEl };
    const root = {
        offsetWidth: 412,
        offsetHeight: 800,
        getBoundingClientRect: () => ({ left: 10, top: 24, right: 422, bottom: 824, width: 412, height: 800 }),
        querySelector: (sel) => {
            const m = sel.match(/\[id="([^"]+)"\]/);
            return m ? els[m[1]] || null : null;
        },
    };

    assert.equal(geom.getTargetRect('@id/gone_anchor', root, 1, 1), null);
    assert.equal(geom.getTargetRect('@id/zero_node', root, 1, 1), null);
    assert.deepEqual(geom.getTargetRect('@id/visible_node', root, 1, 1), {
        left: 30,
        top: 96,
        right: 130,
        bottom: 136,
        width: 100,
        height: 40,
    });
});

test('LineDrawer skips outgoing lines from GONE/Flow/Group and resolves targets via solver coordinates', () => {
    const paths = [];
    const svgManager = {
        createElement: (tag, attrs) => ({ tag, attrs: { ...attrs }, children: [], appendChild(c) { this.children.push(c); } }),
        createPath: (d, color, sw, fill, opacity) => {
            const e = { tag: 'path', d, color, sw, fill, opacity };
            paths.push(e);
            return e;
        },
    };
    const fakeSvg = { children: [], appendChild(c) { this.children.push(c); } };
    const drawer = new LineDrawer(svgManager);

    const constraintData = [
        { id: 'chain_a', x: 12, y: 12, w: 388, h: 44, topToTop: 'parent', startToStart: 'parent', endToEnd: 'parent' },
        { id: 'gone_anchor', x: 12, y: 400, w: 0, h: 0, isGone: true, isHelper: false, topToBottom: '@id/chain_a', startToStart: 'parent' },
        { id: 'gone_target', x: 12, y: 400, w: 388, h: 48, isGone: false, isHelper: false, topToTop: '@id/gone_anchor', startToEnd: '@id/gone_anchor', endToEnd: 'parent' },
        { id: 'test_group', x: 12, y: 12, w: 0, h: 0, isGroup: true, isHelper: true, topToTop: 'parent' },
        { id: 'test_flow', x: 12, y: 500, w: 388, h: 120, isFlow: true, isHelper: true, topToBottom: '@id/gone_target', startToStart: 'parent', endToEnd: 'parent' },
        { id: 'final_marker', x: 12, y: 640, w: 388, h: 40, isGone: false, isHelper: false, topToBottom: '@id/test_flow', startToStart: 'parent', endToEnd: 'parent' },
    ];

    const parentEl = {
        getBoundingClientRect: () => ({ left: 0, top: 24, right: 412, bottom: 724, width: 412, height: 700 }),
    };
    const makeEl = (c, hidden = false) => ({
        id: c.id,
        parentElement: parentEl,
        style: { display: hidden ? 'none' : 'block' },
        closest: () => parentEl,
        getBoundingClientRect: () => (hidden
            ? { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
            : { left: c.x, top: 24 + c.y, right: c.x + c.w, bottom: 24 + c.y + c.h, width: c.w, height: c.h }),
    });
    const elMap = new Map([
        ['chain_a', makeEl(constraintData[0], false)],
        ['gone_anchor', makeEl(constraintData[1], true)],
        ['gone_target', makeEl(constraintData[2], false)],
        ['test_group', makeEl(constraintData[3], true)],
        ['test_flow', makeEl(constraintData[4], true)],
        ['final_marker', makeEl(constraintData[5], false)],
    ]);
    const root = {
        offsetWidth: 412,
        offsetHeight: 724,
        contains: (n) => n === parentEl || [...elMap.values()].includes(n),
        getBoundingClientRect: () => ({ left: 0, top: 0, right: 412, bottom: 724, width: 412, height: 724 }),
        querySelector: (sel) => {
            if (sel === '.constraint-layout') return parentEl;
            const m = sel.match(/\[id="([^"]+)"\]/);
            return m ? elMap.get(m[1]) || null : null;
        },
    };

    const constraintMap = new Map(constraintData.map((c) => [c.id, c]));
    drawer.constraintData = constraintMap;
    drawer.prepareLanes(constraintMap, null);
    for (const c of constraintData) {
        drawer.draw(fakeSvg, c, root, null, 1, 1, elMap);
    }

    // Parse all coordinate pairs from every emitted SVG path
    assert.equal(paths.length, 9, `Expected 9 paths (3 chain_a + 3 gone_target + 3 final_marker), got ${paths.length}: ${paths.map((p) => p.d).join(' | ')}`);
    for (const p of paths) {
        const nums = [...p.d.matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
        for (const [x, y] of nums) {
            assert.ok(!(x < 5 && y < 5), `Path should never visit origin (0,0): ${p.d}`);
        }
    }

    // gone_target topToTop gone_anchor should target solver y=424 (arrow stops ~5px above at 419)
    assert.ok(paths.some((p) => p.d.includes('M 206 424') && p.d.includes('L 12 419')), 'gone_target topToTop should land near gone_anchor solver y=424');

    // final_marker topToBottom test_flow should run straight up to test_flow bottom (644, arrow stops ~5px below at 649)
    assert.ok(paths.some((p) => p.d === 'M 206 662 L 206 649'), 'final_marker topToBottom should land straight at test_flow solver bottom');
});

test('LogManager formats timestamps cleanly as HH:MM:SS.mmm without slow locale APIs', () => {
    LogManager.clear();
    LogManager.i('TestTag', 'hello fast log');
    const last = LogManager.logs[LogManager.logs.length - 1];
    assert.ok(last);
    assert.match(last.time, /^\d{2}:\d{2}:\d{2}\.\d{3}$/);
    const src = fs.readFileSync(new URL('../src/core/LogManager.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /toLocaleTimeString/);
});

test('LogcatUI batches log updates via rAF, caps DOM rows at 200, and cancels pending work on destroy', () => {
    const src = fs.readFileSync(new URL('../../abp/src/preview/ui/LogcatUI.js', import.meta.url), 'utf8');
    assert.match(src, /_maxDomLogs\s*=\s*200/);
    assert.match(src, /createDocumentFragment\(\)/);
    assert.match(src, /childElementCount/);
    assert.match(src, /if \(this\._logRaf\)/);
    assert.match(src, /cancelAnimationFrame/);
    const escapeBody = src.match(/escapeHtml\(text\)\s*\{[\s\S]*?\n    \}/)?.[0] || '';
    assert.ok(escapeBody.includes('.replace(/&/g'), 'escapeHtml should use fast string replace');
    assert.doesNotMatch(escapeBody, /createElement\('div'\)/);
});
