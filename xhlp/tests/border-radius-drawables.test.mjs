import test from 'node:test';
import assert from 'node:assert/strict';
import { Button } from '../src/renderers/widgets/Button.js';
import { EditText } from '../src/renderers/widgets/EditText.js';
import { TextInputLayout, Chip, SearchView } from '../src/renderers/widgets/MaterialInputWidgets.js';
import { ToggleButton } from '../src/renderers/widgets/ExtraWidgets.js';

function createMockResolver(drawableCss) {
    return {
        density: 1,
        fontScale: 1,
        resolveString: (v) => v,
        resolveColor: (v) => {
            if (!v) return '#000000';
            if (v.startsWith('?')) return '#6200EE';
            return v;
        },
        resolveDimen: (v) => v,
        resolveDrawable: async (ref) => {
            if (ref && ref.startsWith('@drawable/')) {
                return { type: 'css', value: drawableCss };
            }
            return null;
        },
        themeResolver: { resolveStyleHierarchy: () => ({}) },
    };
}

test('Button preserves shape drawable border-radius and stroke instead of emitting border-radius: inherit', async () => {
    const resolver = createMockResolver('background-color: #1F6FEB; border-radius: 20px; border: 2px solid #3DDC84; ');
    const btn = new Button(resolver);
    const html = await btn.render({
        tag: 'Button',
        attributes: {
            'android:id': '@+id/btn_go',
            'android:layout_width': 'wrap_content',
            'android:layout_height': 'wrap_content',
            'android:text': 'Go',
            'android:background': '@drawable/btn_bg',
        },
    }, 'LinearLayout', 400, 800);

    assert.match(html, /border-radius:\s*20px;/);
    assert.match(html, /background-color:\s*#1F6FEB;/);
    assert.match(html, /border:\s*2px solid #3DDC84;/);
    assert.doesNotMatch(html, /border-radius:\s*inherit/);
    assert.doesNotMatch(html, /border:\s*none;/);
});

test('EditText and TextInputEditText preserve shape drawable border-radius, background-color, and border', async () => {
    const resolver = createMockResolver('background-color: #112233; border-radius: 16px; border: 1px solid #3DDC84; ');
    const et = new EditText(resolver);
    const html = await et.render({
        tag: 'EditText',
        attributes: {
            'android:id': '@+id/et_name',
            'android:layout_width': 'match_parent',
            'android:layout_height': 'wrap_content',
            'android:hint': 'Name',
            'android:background': '@drawable/et_bg',
        },
    }, 'LinearLayout', 400, 800);

    assert.match(html, /border-radius:\s*16px;/);
    assert.match(html, /background-color:\s*#112233;/);
    assert.match(html, /border:\s*1px solid #3DDC84;/);
    assert.doesNotMatch(html, /background-color:\s*transparent;/);
    assert.doesNotMatch(html, /borderBottomColor/);
});

test('TextInputLayout respects @drawable background and boxCornerRadius attributes', async () => {
    const resolver = createMockResolver('background-color: #20242c; border-radius: 18px; ');
    const til = new TextInputLayout(resolver);

    const htmlBg = await til.renderWithBounds({
        tag: 'TextInputLayout',
        attributes: {
            'android:id': '@+id/til_bg',
            'android:layout_width': 'match_parent',
            'android:layout_height': 'wrap_content',
            'android:background': '@drawable/til_bg',
        },
        children: [],
    }, 400, 800, async () => '', 'LinearLayout');
    assert.match(htmlBg, /border-radius:\s*18px;/);
    assert.doesNotMatch(htmlBg, /rgba\(0,0,0,0\.04\)/);

    const htmlBox = await til.renderWithBounds({
        tag: 'TextInputLayout',
        attributes: {
            'android:id': '@+id/til_box',
            'android:layout_width': 'match_parent',
            'android:layout_height': 'wrap_content',
            'app:boxBackgroundMode': 'outline',
            'app:boxCornerRadiusTopStart': '16dp',
            'app:boxCornerRadiusTopEnd': '16dp',
            'app:boxCornerRadiusBottomEnd': '8dp',
            'app:boxCornerRadiusBottomStart': '8dp',
        },
        children: [],
    }, 400, 800, async () => '', 'LinearLayout');
    assert.match(htmlBox, /border-radius:16px 16px 8px 8px;/);
});

test('Chip, SearchView, and ToggleButton preserve @drawable border-radius and fill', async () => {
    const resolver = createMockResolver('background-color: #0F9D58; border-radius: 24px; ');
    const chipHtml = await new Chip(resolver).render({
        attributes: { 'android:text': 'Tag', 'android:background': '@drawable/chip_bg' },
    }, 'LinearLayout');
    assert.match(chipHtml, /border-radius:\s*24px;/);
    assert.doesNotMatch(chipHtml, /border-radius:8px;/);

    const searchHtml = await new SearchView(resolver).render({
        attributes: { 'android:queryHint': 'Find', 'android:background': '@drawable/search_bg' },
    }, 'LinearLayout');
    assert.match(searchHtml, /border-radius:\s*24px;/);
    assert.doesNotMatch(searchHtml, /border-radius:21px;/);

    const toggleHtml = await new ToggleButton(resolver).render({
        attributes: { 'android:text': 'ON', 'android:background': '@drawable/toggle_bg' },
    }, 'LinearLayout');
    assert.match(toggleHtml, /border-radius:\s*24px;/);
    assert.doesNotMatch(toggleHtml, /border-radius:4px;/);
});
