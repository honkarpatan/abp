import test from 'node:test';
import assert from 'node:assert/strict';
import {
    PreviewEngine,
    MeasureSpec,
    MeasureSpecMode,
    MATCH_PARENT,
    WRAP_CONTENT,
    MEASURED_STATE_TOO_SMALL,
    ResourceQualifierResolver,
    ConstraintSolver,
    XmlParser,
    createMemoryFS
} from '../src/index.js';

function extractStyleProp(html, id, prop) {
    const idRe = new RegExp(`id="${id}"[^>]*style="([^"]*)"`);
    const m = html.match(idRe);
    if (!m) return null;
    const propRe = new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`, 'i');
    const pm = m[1].match(propRe);
    return pm ? pm[1].replace(/!important/gi, '').trim() : null;
}

test('MeasureSpec: makeMeasureSpec, getMode, getSize, getChildMeasureSpec, resolveSizeAndState', () => {
    const exact = MeasureSpec.makeMeasureSpec(400, MeasureSpecMode.EXACTLY);
    assert.equal(MeasureSpec.getMode(exact), MeasureSpecMode.EXACTLY);
    assert.equal(MeasureSpec.getSize(exact), 400);

    // EXACTLY parent, padding 40 -> 360 available
    const mp = MeasureSpec.getChildMeasureSpec(exact, 40, MATCH_PARENT);
    assert.equal(mp.mode, MeasureSpecMode.EXACTLY);
    assert.equal(mp.size, 360);

    const wc = MeasureSpec.getChildMeasureSpec(exact, 40, WRAP_CONTENT);
    assert.equal(wc.mode, MeasureSpecMode.AT_MOST);
    assert.equal(wc.size, 360);

    const fixed = MeasureSpec.getChildMeasureSpec(exact, 40, 120);
    assert.equal(fixed.mode, MeasureSpecMode.EXACTLY);
    assert.equal(fixed.size, 120);

    const atMost = MeasureSpec.makeMeasureSpec(200, MeasureSpecMode.AT_MOST);
    const mpAtMost = MeasureSpec.getChildMeasureSpec(atMost, 20, 'match_parent');
    assert.equal(mpAtMost.mode, MeasureSpecMode.AT_MOST);
    assert.equal(mpAtMost.size, 180);

    const unspec = MeasureSpec.makeMeasureSpec(0, MeasureSpecMode.UNSPECIFIED);
    const wcUnspec = MeasureSpec.getChildMeasureSpec(unspec, 0, 'wrap_content');
    assert.equal(wcUnspec.mode, MeasureSpecMode.UNSPECIFIED);

    const clipped = MeasureSpec.resolveSizeAndState(500, exact);
    assert.equal(clipped.size, 400);
    assert.ok((clipped.state & MEASURED_STATE_TOO_SMALL) !== 0);

    const fits = MeasureSpec.resolveSizeAndState(150, atMost);
    assert.equal(fits.size, 150);
    assert.equal(fits.state, 0);

    const ms = MeasureSpec.createMeasuredSize(100, 50);
    assert.deepEqual(ms, { width: 100, height: 50, widthState: 0, heightState: 0 });
});

test('Per-instance PreviewEngine density and fontScale isolation (dp vs sp)', async () => {
    const xml = `
        <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="vertical">
            <TextView
                android:id="@+id/label"
                android:layout_width="100dp"
                android:layout_height="40dp"
                android:textSize="14sp"
                android:text="Scale Test" />
        </LinearLayout>
    `;

    const engine1x = new PreviewEngine({ density: 1, fontScale: 1 });
    const engine2x = new PreviewEngine({ density: 2, fontScale: 1.5 });
    const engineNonlinear = new PreviewEngine({ density: 1, fontScale: 2.0, nonlinearFontScale: true });

    const r1 = await engine1x.render(xml, 360, 640);
    const r2 = await engine2x.render(xml, 360, 640);
    const r3 = await engineNonlinear.render(xml, 360, 640);

    assert.equal(extractStyleProp(r1.html, 'label', 'width'), '100px');
    assert.equal(extractStyleProp(r1.html, 'label', 'font-size'), '14px');

    assert.equal(extractStyleProp(r2.html, 'label', 'width'), '200px');
    assert.equal(extractStyleProp(r2.html, 'label', 'font-size'), '42px'); // 14 * 1.5 * 2 = 42

    // Re-render engine1x to verify engine2x never mutated global state
    const r1Again = await engine1x.render(xml, 360, 640);
    assert.equal(extractStyleProp(r1Again.html, 'label', 'width'), '100px');
    assert.equal(extractStyleProp(r1Again.html, 'label', 'font-size'), '14px');

    // Nonlinear scaling compresses large text relative to naive linear 2x
    const linearLarge = 36 * 2.0;
    const nlPx = parseFloat(extractStyleProp(
        (await engineNonlinear.render(xml.replace('14sp', '36sp'), 360, 640)).html,
        'label',
        'font-size'
    ));
    assert.ok(nlPx < linearLarge, `Expected nonlinear 36sp @ 2x (${nlPx}) < linear (${linearLarge})`);
    assert.ok(parseFloat(extractStyleProp(r3.html, 'label', 'font-size')) > 14);
});

test('ResourceQualifierResolver ranks locale, BCP 47, ldrtl, sw/w/h, orientation, night, density, and apiLevel', () => {
    const folders = [
        'values',
        'values-bn',
        'values-bn-rBD',
        'values-bn-night',
        'values-b+zh+Hans',
        'values-ldrtl',
        'values-sw600dp',
        'values-w720dp',
        'values-land',
        'values-land-night',
        'values-night',
        'values-v21',
        'values-v34',
        'values-v35'
    ];

    const bnDark = ResourceQualifierResolver.rankResourceFolders(folders, 'values', {
        width: 800, height: 400, density: 1, locale: 'bn-BD', darkMode: true, apiLevel: 34
    }, { order: 'asc' });

    assert.equal(bnDark[0], 'values');
    assert.ok(bnDark.includes('values-bn'));
    assert.ok(bnDark.includes('values-bn-rBD'));
    assert.ok(bnDark.includes('values-bn-night'));
    assert.ok(bnDark.includes('values-land-night'));
    assert.ok(bnDark.includes('values-v34'));
    assert.ok(!bnDark.includes('values-v35'), 'v35 must not match apiLevel 34');
    assert.ok(!bnDark.includes('values-b+zh+Hans'), 'zh-Hans must not match bn-BD');
    assert.ok(!bnDark.includes('values-sw600dp'), 'sw600dp must not match 400dp smallestWidth');
    assert.ok(bnDark.indexOf('values-bn-rBD') > bnDark.indexOf('values-bn'));

    const zhRtl = ResourceQualifierResolver.rankResourceFolders(folders, 'values', {
        width: 720, height: 1280, density: 1, locale: 'zh-Hans', layoutDirection: 'rtl', apiLevel: 34
    }, { order: 'asc' });
    assert.ok(zhRtl.includes('values-b+zh+Hans'));
    assert.ok(zhRtl.includes('values-ldrtl'));
    assert.ok(zhRtl.includes('values-sw600dp'));
    assert.ok(zhRtl.includes('values-w720dp'));

    const layouts = ['layout', 'layout-land', 'layout-sw600dp', 'layout-sw600dp-land'];
    const bestTabletLand = ResourceQualifierResolver.rankResourceFolders(layouts, 'layout', {
        width: 1024, height: 768, density: 1
    }, { order: 'desc' });
    assert.equal(bestTabletLand[0], 'layout-sw600dp-land');

    const drawables = ['drawable', 'drawable-mdpi', 'drawable-xhdpi', 'drawable-xxxhdpi'];
    const bestXhdpi = ResourceQualifierResolver.rankResourceFolders(drawables, 'drawable', {
        densityDpi: 320
    }, { order: 'desc' });
    assert.equal(bestXhdpi[0], 'drawable-xhdpi');
});

test('ProjectContext + ResourceResolver load values-bn, layout-land, and drawable-xhdpi', async () => {
    const fs = createMemoryFS({
        '/proj/app/src/main/res/values/strings.xml': `<resources><string name="greeting">Hello</string></resources>`,
        '/proj/app/src/main/res/values-bn/strings.xml': `<resources><string name="greeting">হ্যালো</string></resources>`,
        '/proj/app/src/main/res/values-night/colors.xml': `<resources><color name="bg">#121212</color></resources>`,
        '/proj/app/src/main/res/values/colors.xml': `<resources><color name="bg">#FFFFFF</color></resources>`,
        '/proj/app/src/main/res/layout/home.xml': `<TextView android:id="@+id/mode" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="PORT"/>`,
        '/proj/app/src/main/res/layout-land/home.xml': `<TextView android:id="@+id/mode" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="LAND"/>`,
        '/proj/app/src/main/res/drawable-mdpi/badge.xml': `<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#AAAAAA"/></shape>`,
        '/proj/app/src/main/res/drawable-xhdpi/badge.xml': `<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#00FF00"/></shape>`
    });

    const engine = new PreviewEngine({ fs, locale: 'bn', darkMode: true, width: 720, height: 360, densityDpi: 320 });
    await engine.init('/proj/app/src/main/res');

    assert.equal(engine.resolveResource('@string/greeting').value, 'হ্যালো');
    assert.equal(engine.resolveResource('@string/greeting').source, 'values-bn/strings.xml');
    assert.equal(engine.resolveResource('@color/bg').value, '#121212');

    const landLayout = await engine.renderLayout('home');
    assert.ok(landLayout.html.includes('LAND'));

    const badge = await engine.context.getDrawable('badge');
    assert.ok(badge.content.includes('#00FF00'));

    // Switching locale & orientation dynamically auto-reloads resources on render
    engine.setConfiguration({ locale: 'en', width: 360, height: 720, darkMode: false });
    const portLayout = await engine.renderLayout('home');
    assert.ok(portLayout.html.includes('PORT'));
    assert.equal(engine.resolveResource('@string/greeting').value, 'Hello');
    assert.equal(engine.resolveResource('@color/bg').value, '#FFFFFF');
});

test('ConstraintSolver supports baseline-to-top, baseline-to-bottom, and convergence early-exit', () => {
    const xml = `
        <androidx.constraintlayout.widget.ConstraintLayout
            android:layout_width="match_parent"
            android:layout_height="300dp">
            <TextView
                android:id="@+id/anchor"
                android:layout_width="100dp"
                android:layout_height="80dp"
                app:layout_constraintTop_toTopOf="parent"
                app:layout_constraintStart_toStartOf="parent"
                android:layout_marginTop="100dp"
                android:text="Anchor" />
            <TextView
                android:id="@+id/base_top"
                android:layout_width="80dp"
                android:layout_height="wrap_content"
                android:textSize="20sp"
                app:layout_constraintStart_toEndOf="@id/anchor"
                app:layout_constraintBaseline_toTopOf="@id/anchor"
                android:text="Top" />
            <TextView
                android:id="@+id/base_bottom"
                android:layout_width="80dp"
                android:layout_height="wrap_content"
                android:textSize="20sp"
                app:layout_constraintStart_toEndOf="@id/base_top"
                app:layout_constraintBaseline_toBottomOf="@id/anchor"
                android:text="Bot" />
        </androidx.constraintlayout.widget.ConstraintLayout>
    `;

    const ast = new XmlParser().parse(xml);
    const solver = new ConstraintSolver(null);
    const solved = solver.solve(ast.children, 360, 300);

    const anchor = solver.nodeMap.get('anchor');
    const baseTop = solver.nodeMap.get('base_top');
    const baseBottom = solver.nodeMap.get('base_bottom');

    assert.equal(anchor.y, 100);
    assert.ok(Math.abs((baseTop.y + baseTop.baseline) - anchor.y) < 0.01, 'base_top baseline should align to anchor top');
    assert.ok(Math.abs((baseBottom.y + baseBottom.baseline) - (anchor.y + anchor.h)) < 0.01, 'base_bottom baseline should align to anchor bottom');
    assert.equal(solved.get('base_top').y, baseTop.y);
    assert.ok(solver.converged, 'Solver should report convergence');
    assert.ok(solver.lastPassCount < 12, `Expected early-exit (<12 passes), got ${solver.lastPassCount}`);
});

test('TextView autoSizeTextType="uniform" shrinks font-size to fit constrained box', async () => {
    const engine = new PreviewEngine({ density: 1, fontScale: 1 });
    const xmlOff = `
        <TextView
            android:id="@+id/tv"
            android:layout_width="110dp"
            android:layout_height="32dp"
            android:maxLines="1"
            android:textSize="28sp"
            android:text="Very Long Headline Text" />
    `;
    const xmlOn = `
        <TextView
            android:id="@+id/tv"
            android:layout_width="110dp"
            android:layout_height="32dp"
            android:maxLines="1"
            android:textSize="28sp"
            app:autoSizeTextType="uniform"
            app:autoSizeMinTextSize="8sp"
            app:autoSizeMaxTextSize="28sp"
            app:autoSizeStepGranularity="1sp"
            android:text="Very Long Headline Text" />
    `;

    const rOff = await engine.render(xmlOff, 360, 200);
    const rOn = await engine.render(xmlOn, 360, 200);
    const offSize = parseFloat(extractStyleProp(rOff.html, 'tv', 'font-size'));
    const onSize = parseFloat(extractStyleProp(rOn.html, 'tv', 'font-size'));

    assert.equal(offSize, 28);
    assert.ok(onSize < offSize, `Expected autoSize font (${onSize}px) < fixed (${offSize}px)`);
    assert.ok(onSize >= 8 && onSize <= 28);

    // Preset sizes
    const xmlPreset = `
        <TextView
            android:id="@+id/tv"
            android:layout_width="110dp"
            android:layout_height="32dp"
            android:maxLines="1"
            app:autoSizeTextType="uniform"
            app:autoSizePresetSizes="9sp,13sp,20sp,30sp"
            android:text="Very Long Headline Text" />
    `;
    const rPreset = await engine.render(xmlPreset, 360, 200);
    const presetSize = parseFloat(extractStyleProp(rPreset.html, 'tv', 'font-size'));
    assert.ok([9, 13, 20, 30].includes(presetSize), `Expected preset size, got ${presetSize}`);
});

test('PreviewEngine SDK APIs: inspectAttribute, registerView, getDiagnostics, getPerformanceStats, getSupportMatrix, renderVariants, getBounds, getViewTree, dispose', async () => {
    const fs = createMemoryFS({
        '/app/res/values/strings.xml': `<resources><string name="title">SDK Demo</string></resources>`,
        '/app/res/values/styles.xml': `<resources><style name="Heading"><item name="android:textColor">#FF5722</item></style></resources>`
    });

    const engine = new PreviewEngine({ fs });
    await engine.init('/app/res');

    engine.registerView('CustomBadge', (node) => `<span id="badge" class="custom-badge">${node.attributes['android:text'] || ''}</span>`);

    const xml = `
        <androidx.constraintlayout.widget.ConstraintLayout
            android:id="@+id/root"
            android:layout_width="match_parent"
            android:layout_height="200dp">
            <TextView
                android:id="@+id/title"
                style="@style/Heading"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="@string/title"
                app:layout_constraintTop_toTopOf="parent"
                app:layout_constraintStart_toStartOf="parent" />
            <CustomBadge
                android:id="@+id/badge"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="PRO" />
        </androidx.constraintlayout.widget.ConstraintLayout>
    `;

    const rendered = await engine.render(xml, 360, 200);
    assert.ok(rendered.html.includes('class="custom-badge"'));

    const inspText = engine.inspectAttribute('title', 'text');
    assert.equal(inspText.source, 'direct');
    assert.equal(inspText.resolvedValue, 'SDK Demo');
    assert.equal(inspText.resourceSource, 'values/strings.xml');

    const inspColor = engine.inspectAttribute('title', 'textColor');
    assert.equal(inspColor.source, 'style:@style/Heading');
    assert.equal(inspColor.resolvedValue, '#FF5722');

    const bounds = engine.getBounds('title');
    assert.ok(bounds && bounds.width > 0 && bounds.height > 0);

    const tree = engine.getViewTree();
    assert.equal(tree.id, 'root');
    assert.equal(tree.children.length, 2);

    const diag = engine.getDiagnostics();
    assert.equal(typeof diag.warningCount, 'number');
    assert.equal(typeof diag.errorCount, 'number');
    assert.ok(diag.solverConverged);

    const perf = engine.getPerformanceStats();
    assert.equal(perf.totalRenders, 1);
    assert.ok(perf.lastNodeCount >= 3);

    const matrix = engine.getSupportMatrix();
    assert.ok(matrix.registeredViewCount > 40);
    assert.equal(matrix.features.autoSizeTextUniform, true);

    const variants = await engine.renderVariants(xml, [
        { name: 'phone', width: 360, height: 640, density: 1 },
        { name: 'tablet', width: 900, height: 600, density: 1.5 }
    ]);
    assert.equal(variants.length, 2);
    assert.equal(variants[0].name, 'phone');
    assert.equal(variants[1].configuration.density, 1.5);
    assert.equal(engine.getConfiguration().density, 1, 'renderVariants must not mutate base engine');

    engine.dispose();
    assert.equal(engine.getViewTree(), null);
    assert.equal(engine.getBounds('title'), null);
});
