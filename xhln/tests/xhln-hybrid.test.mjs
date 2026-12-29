import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
    NativePreviewEngine,
    NativeServerClient,
    ResolvedTreeBuilder,
    cssHexToAndroidHex,
    createMemoryFS,
    buildBlueprintNodeMap,
    NativeErrorCode
} from '../src/index.js';
import { ConstraintExtractor } from '../src/renderers/blueprint/core/ConstraintExtractor.js';

const TINY_PNG_BYTES = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
);

function startMockNativeServer(expectedToken = 'secret-123') {
    const received = [];
    const server = http.createServer((req, res) => {
        const cors = {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type, X-XHLN-Token, X-XHLN-Protocol'
        };

        if (req.url === '/v1/health' && req.method === 'GET') {
            res.writeHead(200, cors);
            res.end(JSON.stringify({ ok: true, server: 'mock-xhln-host', apiLevel: 34 }));
            return;
        }

        const token = String(req.headers['x-xhln-token'] || '');
        if (expectedToken && token !== expectedToken) {
            res.writeHead(401, cors);
            res.end(JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }));
            return;
        }

        let raw = '';
        req.on('data', (chunk) => { raw += chunk; });
        req.on('end', () => {
            const payload = raw ? JSON.parse(raw) : {};
            received.push({ url: req.url, payload });

            if (req.url === '/v1/clear') {
                res.writeHead(200, cors);
                res.end(JSON.stringify({ ok: true }));
                return;
            }

            const includeBitmap = req.url === '/v1/render';
            const nodes = [
                {
                    nodeId: payload.root?.nodeId || 'node-0',
                    androidId: payload.root?.androidId || 'root',
                    type: payload.root?.type || 'ConstraintLayout',
                    boundsDp: { x: 0, y: 0, width: 360, height: 640 },
                    visibility: 'visible',
                    zOrder: 1,
                    children: [
                        {
                            nodeId: 'node-0.0',
                            androidId: 'hero_img',
                            type: 'ImageView',
                            boundsDp: { x: 16, y: 20, width: 120, height: 80 },
                            visibility: 'visible',
                            zOrder: 2,
                            children: []
                        },
                        {
                            nodeId: 'node-0.1',
                            androidId: 'btn_submit',
                            type: 'Button',
                            boundsDp: { x: 16, y: 116, width: 200, height: 48 },
                            baselineDp: 31,
                            visibility: 'visible',
                            zOrder: 3,
                            children: []
                        }
                    ]
                }
            ];

            res.writeHead(200, cors);
            res.end(JSON.stringify({
                revision: payload.revision,
                renderTimeMs: 4,
                viewport: payload.viewport,
                nodes,
                ...(includeBitmap
                    ? { bitmapBase64: TINY_PNG_BYTES.toString('base64'), bitmapMime: 'image/png' }
                    : {}),
                diagnostics: []
            }));
        });
    });

    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            resolve({
                server,
                received,
                url: `http://127.0.0.1:${addr.port}`,
                close: () => new Promise((r) => server.close(() => r()))
            });
        });
    });
}

test('cssHexToAndroidHex converts CSS #RRGGBBAA back to Android #AARRGGBB', () => {
    assert.equal(cssHexToAndroidHex('#3B82F680'), '#803B82F6');
    assert.equal(cssHexToAndroidHex('#0f172a'), '#0F172A');
    assert.equal(cssHexToAndroidHex('#fff'), '#FFFFFF');
});

test('ResolvedTreeBuilder resolves strings, colors, dimens, shapes, vector, real base64 image, and constraints', async () => {
    const fsAdapter = createMemoryFS({
        '/app/src/main/res/values/strings.xml': '<resources><string name="cta">Save Now</string></resources>',
        '/app/src/main/res/values/colors.xml': '<resources><color name="brand">#802563EB</color></resources>',
        '/app/src/main/res/values/dimens.xml': '<resources><dimen name="pad_lg">16dp</dimen></resources>',
        '/app/src/main/res/drawable/card_bg.xml': `<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
            <solid android:color="@color/brand" />
            <corners android:radius="12dp" />
        </shape>`,
        '/app/src/main/res/drawable/logo.png': new Uint8Array(TINY_PNG_BYTES),
        '/app/src/main/res/layout/activity_main.xml': `<androidx.constraintlayout.widget.ConstraintLayout
            xmlns:android="http://schemas.android.com/apk/res/android"
            xmlns:app="http://schemas.android.com/apk/res-auto"
            android:id="@+id/root"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:padding="@dimen/pad_lg">
            <ImageView
                android:id="@+id/hero_img"
                android:layout_width="120dp"
                android:layout_height="80dp"
                android:src="@drawable/logo"
                android:background="@drawable/card_bg"
                app:layout_constraintStart_toStartOf="parent"
                app:layout_constraintTop_toTopOf="parent" />
            <Button
                android:id="@+id/btn_submit"
                android:layout_width="0dp"
                android:layout_height="48dp"
                android:text="@string/cta"
                android:textColor="#FFFFFF"
                tools:text="Preview CTA"
                app:layout_constraintTop_toBottomOf="@id/hero_img"
                app:layout_constraintStart_toStartOf="parent"
                app:layout_constraintEnd_toEndOf="parent" />
        </androidx.constraintlayout.widget.ConstraintLayout>`
    });

    const engine = new NativePreviewEngine({
        fs: fsAdapter,
        resPath: '/app/src/main/res',
        width: 360,
        height: 640
    });
    await engine.reloadResources();

    const xml = await fsAdapter.readFile('/app/src/main/res/layout/activity_main.xml', 'utf-8');
    const compiled = await engine.compile(xml, 360, 640);

    assert.equal(compiled.root.attributes.padding, '16dp');
    const imgNode = compiled.root.children[0];
    const btnNode = compiled.root.children[1];

    assert.match(imgNode.attributes.src, /^@resolved_drawable\//);
    const imgKey = imgNode.attributes.src.replace('@resolved_drawable/', '');
    assert.equal(compiled.drawables[imgKey].kind, 'bitmap');
    assert.equal(compiled.drawables[imgKey].base64, TINY_PNG_BYTES.toString('base64'));

    const bgKey = imgNode.attributes.background.replace('@resolved_drawable/', '');
    assert.equal(compiled.drawables[bgKey].kind, 'shape');
    assert.equal(compiled.drawables[bgKey].solidColor, '#802563EB');
    assert.equal(compiled.drawables[bgKey].corners.radius, '12dp');

    // tools:text overrides android:text for preview cleanly
    assert.equal(btnNode.attributes.text, 'Preview CTA');
    assert.equal(btnNode.constraints.layout_constraintTop_toBottomOf, 'hero_img');
    assert.equal(btnNode.constraints.layout_constraintEnd_toEndOf, 'parent');
});

test('NativePreviewEngine + NativeServerClient end-to-end render, measure, auth, hitTest, and Blueprint adapter', async () => {
    const mock = await startMockNativeServer('pair-token-42');
    try {
        // 1. Unauthorized token must fail with UNAUTHORIZED
        const badClient = new NativeServerClient({ serverUrl: mock.url, token: 'wrong-token' });
        await assert.rejects(
            () => badClient.render({ revision: 1, viewport: { widthDp: 360, heightDp: 640 }, root: { type: 'View', attributes: {}, children: [] } }),
            (err) => err.code === NativeErrorCode.UNAUTHORIZED
        );

        // 2. Full engine flow
        const engine = new NativePreviewEngine({
            serverUrl: mock.url,
            token: 'pair-token-42',
            width: 360,
            height: 640
        });

        const health = await engine.checkHealth();
        assert.equal(health.ok, true);
        assert.equal(health.apiLevel, 34);

        const xml = `<androidx.constraintlayout.widget.ConstraintLayout
            xmlns:android="http://schemas.android.com/apk/res/android"
            xmlns:app="http://schemas.android.com/apk/res-auto"
            android:id="@+id/root"
            android:layout_width="match_parent"
            android:layout_height="match_parent">
            <ImageView
                android:id="@+id/hero_img"
                android:layout_width="120dp"
                android:layout_height="80dp"
                app:layout_constraintStart_toStartOf="parent"
                app:layout_constraintTop_toTopOf="parent" />
            <Button
                android:id="@+id/btn_submit"
                android:layout_width="200dp"
                android:layout_height="48dp"
                android:text="Submit"
                app:layout_constraintTop_toBottomOf="@id/hero_img"
                app:layout_constraintStart_toStartOf="parent" />
        </androidx.constraintlayout.widget.ConstraintLayout>`;

        const res = await engine.render(xml, 360, 640, { revision: 10 });
        assert.equal(res.isNative, true);
        assert.equal(res.revision, 10);
        assert.ok(res.bitmapBase64 && res.bitmapBase64.length > 10);
        assert.match(res.html, /xhln-native-bitmap/);
        assert.match(res.html, /id="btn_submit"/);
        assert.match(res.html, /left:16px;top:116px;width:200px;height:48px/);

        // Hit-test finds the topmost native node
        const hit = engine.hitTest(40, 130);
        assert.equal(hit?.androidId, 'btn_submit');

        // Blueprint adapter feeds ConstraintExtractor cleanly
        const nodeMap = buildBlueprintNodeMap(res.nodes, engine.getLastResolvedTree().nodeIndex);
        const extracted = new ConstraintExtractor().extract(nodeMap);
        assert.equal(extracted.get('btn_submit').topToBottom, 'hero_img');
        assert.equal(extracted.get('btn_submit').y, 116);
        assert.equal(extracted.get('btn_submit').h, 48);

        // Geometry-only measure omits bitmap
        const meas = await engine.measureOnly(xml, 360, 640, { revision: 11 });
        assert.equal(meas.revision, 11);
        assert.equal(meas.bitmapBase64, null);

        // Stale revision must be rejected by client
        await assert.rejects(
            () => engine.client.render({ revision: 5, viewport: { widthDp: 360, heightDp: 640 }, root: { type: 'View', attributes: {}, children: [] } }),
            (err) => err.code === NativeErrorCode.STALE_REVISION
        );
    } finally {
        await mock.close();
    }
});
