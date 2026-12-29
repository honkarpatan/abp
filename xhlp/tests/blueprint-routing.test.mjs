import test from 'node:test';
import assert from 'node:assert/strict';

import { PathGenerator } from '../src/renderers/blueprint/utils/PathGenerator.js';
import { LineDrawer } from '../src/renderers/blueprint/drawers/LineDrawer.js';
import { EventManager } from '../src/renderers/blueprint/core/EventManager.js';
import { SVGManager } from '../src/renderers/blueprint/core/SVGManager.js';
import { BlueprintRenderer } from '../src/renderers/blueprint/BlueprintRenderer.js';
import { PreviewEngine } from '../src/core/PreviewEngine.js';

function createMockSvgManager() {
    return {
        createElement: () => ({}),
        createPath: () => ({}),
        createCircle: () => ({}),
    };
}

function makeConstraint(overrides) {
    return {
        id: '',
        isGuideline: false,
        isBarrier: false,
        startToStart: null,
        startToEnd: null,
        endToStart: null,
        endToEnd: null,
        topToTop: null,
        topToBottom: null,
        bottomToTop: null,
        bottomToBottom: null,
        baselineToBaseline: null,
        ...overrides,
    };
}

test('PathGenerator.computeLaneOffset keeps single link dead-center and fans multiple symmetrically', () => {
    assert.equal(PathGenerator.computeLaneOffset(0, 1, 9), 0);
    assert.equal(PathGenerator.computeLaneOffset(0, 0, 9), 0);
    assert.deepEqual(
        [0, 1].map((i) => PathGenerator.computeLaneOffset(i, 2, 9)),
        [-4.5, 4.5]
    );
    assert.deepEqual(
        [0, 1, 2].map((i) => PathGenerator.computeLaneOffset(i, 3, 9)),
        [-9, 0, 9]
    );
});

test('PathGenerator.computeCenteredChainOffsets centers links symmetrically around distance / 2', () => {
    const offsets = PathGenerator.computeCenteredChainOffsets(100, 14);
    assert.ok(offsets.length > 0);
    const first = offsets[0];
    const last = offsets[offsets.length - 1];
    assert.ok(Math.abs((first + last) / 2 - 50) < 1e-6, `Expected midpoint 50, got ${(first + last) / 2}`);

    for (let i = 1; i < offsets.length; i++) {
        assert.ok(Math.abs(offsets[i] - offsets[i - 1] - 14) < 1e-6);
    }

    assert.deepEqual(PathGenerator.computeCenteredChainOffsets(10, 14), [5]);
    assert.deepEqual(PathGenerator.computeCenteredChainOffsets(4, 14), []);
});

test('PathGenerator.smoothCurve produces mind-map cubic Bezier paths for both axes', () => {
    const gen = new PathGenerator();
    const h = gen.smoothCurve(10, 20, 110, 80, 'horizontal');
    assert.match(h, /^M 10 20 C .+ 110 80$/);

    const v = gen.smoothCurve(20, 10, 90, 130, 'vertical');
    assert.match(v, /^M 20 10 C .+ 90 130$/);
});

test('PathGenerator.spring starts/ends on centerline with balanced symmetric peaks', () => {
    const gen = new PathGenerator();
    const d = gen.spring(0, 50, 120, 50);
    assert.match(d, /^M 0 50 /);
    assert.match(d, / L 120 50$/);

    const yValues = [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[2]));
    const above = yValues.filter((y) => y > 50.01);
    const below = yValues.filter((y) => y < 49.99);
    assert.ok(above.length > 0 && below.length > 0);
    assert.ok(Math.abs(Math.max(...above) - 50 - (50 - Math.min(...below))) < 1e-6);

    // Very short distance falls back to straight segment
    assert.equal(gen.spring(0, 0, 10, 0), 'M 0 0 L 10 0');
});

test('LineDrawer.prepareLanes keeps single constraints and centered opposite-edge pairs at offset 0', () => {
    const drawer = new LineDrawer(createMockSvgManager());
    const data = new Map([
        ['btn', makeConstraint({
            id: 'btn',
            startToStart: 'parent',
            endToEnd: 'parent',
            topToTop: 'parent',
            bottomToBottom: 'parent',
        })],
        ['other', makeConstraint({
            id: 'other',
            startToStart: 'parent',
        })],
    ]);

    drawer.prepareLanes(data);
    assert.equal(drawer._getLaneOffset('h', 'btn', 'startToStart', 'parent'), 0);
    assert.equal(drawer._getLaneOffset('h', 'btn', 'endToEnd', 'parent'), 0);
    assert.equal(drawer._getLaneOffset('v', 'btn', 'topToTop', 'parent'), 0);
    assert.equal(drawer._getLaneOffset('v', 'btn', 'bottomToBottom', 'parent'), 0);
    assert.equal(drawer._getLaneOffset('h', 'other', 'startToStart', 'parent'), 0);
});

test('LineDrawer.prepareLanes offsets bidirectional chain symmetrically and keeps outer anchors centered', () => {
    const drawer = new LineDrawer(createMockSvgManager());
    const data = new Map([
        ['a', makeConstraint({ id: 'a', startToStart: 'parent', endToStart: '@id/b' })],
        ['b', makeConstraint({ id: 'b', startToEnd: '@id/a', endToStart: '@id/c' })],
        ['c', makeConstraint({ id: 'c', startToEnd: '@id/b', endToEnd: 'parent' })],
    ]);

    drawer.prepareLanes(data);

    // Outer anchors to parent MUST be dead-center (0)
    assert.equal(drawer._getLaneOffset('h', 'a', 'startToStart', 'parent'), 0);
    assert.equal(drawer._getLaneOffset('h', 'c', 'endToEnd', 'parent'), 0);

    // Inner bidirectional chain pairs MUST be symmetric (±4.5)
    const ab = drawer._getLaneOffset('h', 'a', 'endToStart', 'b');
    const ba = drawer._getLaneOffset('h', 'b', 'startToEnd', 'a');
    assert.deepEqual([ab, ba].sort((x, y) => x - y), [-4.5, 4.5]);

    const bc = drawer._getLaneOffset('h', 'b', 'endToStart', 'c');
    const cb = drawer._getLaneOffset('h', 'c', 'startToEnd', 'b');
    assert.deepEqual([bc, cb].sort((x, y) => x - y), [-4.5, 4.5]);
});

test('LineDrawer.prepareLanes keeps single-sided sibling constraint dead-center', () => {
    const drawer = new LineDrawer(createMockSvgManager());
    const data = new Map([
        ['a', makeConstraint({ id: 'a', endToStart: '@id/b' })],
        ['b', makeConstraint({ id: 'b' })],
    ]);

    drawer.prepareLanes(data);
    assert.equal(drawer._getLaneOffset('h', 'a', 'endToStart', 'b'), 0);
});

test('EventManager attaches capture-phase passive scroll and motion listeners and detaches cleanly', () => {
    const added = [];
    const removed = [];
    const fakeRoot = {
        addEventListener(type, fn, opts) {
            added.push({ type, opts });
        },
        removeEventListener(type, fn, opts) {
            removed.push({ type, opts });
        },
    };
    const renderer = {
        scheduleDraw() {},
        trackMotion() {},
    };

    const manager = new EventManager(renderer);
    manager.attach(fakeRoot);

    const scrollAdd = added.find((e) => e.type === 'scroll');
    assert.ok(scrollAdd, 'Expected scroll listener to be attached');
    assert.equal(scrollAdd.opts?.capture, true);
    assert.equal(scrollAdd.opts?.passive, true);
    assert.ok(added.some((e) => e.type === 'transitionstart'));
    assert.ok(added.some((e) => e.type === 'animationstart'));

    manager.detach(fakeRoot);
    assert.ok(removed.some((e) => e.type === 'scroll' && e.opts?.capture === true));
    assert.ok(removed.some((e) => e.type === 'click'));
    assert.ok(removed.some((e) => e.type === 'transitionstart'));
    assert.ok(removed.some((e) => e.type === 'animationstart'));
});

test('SVGManager reuses existing connected SVG overlay node in place', () => {
    let clearedCount = 0;
    let appendCount = 0;
    const fakeSvg = {
        isConnected: true,
        style: { cssText: '' },
        attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        replaceChildren() { clearedCount++; },
        remove() { this.isConnected = false; },
    };
    const origDocument = globalThis.document;
    globalThis.document = {
        createElementNS() { return fakeSvg; },
    };
    try {
        const root = {
            offsetWidth: 360,
            offsetHeight: 640,
            scrollWidth: 360,
            scrollHeight: 900,
            getBoundingClientRect: () => ({ width: 360, height: 640 }),
            appendChild() { appendCount++; },
        };
        const mgr = new SVGManager();
        const s1 = mgr.createSVG(root);
        const s2 = mgr.createSVG(root);
        assert.equal(s1, s2);
        assert.equal(appendCount, 1);
        assert.equal(clearedCount, 1);
        assert.equal(s2.attrs.height, 900);
    } finally {
        globalThis.document = origDocument;
    }
});

test('PreviewEngine resets stale ConstraintLayout solver when rendering a pure RelativeLayout', async () => {
    const origWindow = globalThis.window;
    globalThis.window = { __latestConstraintSolver: { nodeMap: new Map([['btnDraggable', {}]]) } };
    try {
        const engine = new PreviewEngine();
        const xml = `<?xml version="1.0" encoding="utf-8"?>
<RelativeLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/rootRelative"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#0D1117">
    <Button
        android:id="@+id/btnDraggable"
        android:layout_width="wrap_content"
        android:layout_height="52dp"
        android:layout_centerInParent="true"
        android:text="Drag Me" />
</RelativeLayout>`;
        const res = await engine.render(xml, 412, 891);
        assert.equal(globalThis.window.__latestConstraintSolver, null);
        assert.match(res.html, /id="btnDraggable"/);
        assert.match(res.html, /left:\s*0px\s*!important/);
        assert.match(res.html, /right:\s*0px\s*!important/);
        assert.match(res.html, /top:\s*0px\s*!important/);
        assert.match(res.html, /bottom:\s*0px\s*!important/);
        assert.match(res.html, /margin-left:\s*auto\s*!important/);
        assert.match(res.html, /margin-right:\s*auto\s*!important/);
        assert.match(res.html, /margin-top:\s*auto\s*!important/);
        assert.match(res.html, /margin-bottom:\s*auto\s*!important/);

        const bp = new BlueprintRenderer();
        bp.constraintData = new Map([['btnDraggable', { id: 'btnDraggable' }]]);
        bp.selectedId = 'btnDraggable';
        bp.eventManager.attach = () => {};
        bp.draw = () => {};
        bp.enableBlueprint({ isConnected: true }, null);
        assert.equal(bp.constraintData.size, 0);
        assert.equal(bp.selectedId, null);
    } finally {
        globalThis.window = origWindow;
    }
});

