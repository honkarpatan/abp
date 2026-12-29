/**
 * Pure, DOM-free alignment, centering, match-size, and ConstraintLayout Guideline helpers.
 * Adapts accurately to ConstraintLayout / MotionLayout, RelativeLayout, LinearLayout
 * (respecting Android's true default orientations), FrameLayout / CardView / CoordinatorLayout,
 * and hides invalid alignment chips on ScrollView / RecyclerView / ListView / GridView / root.
 */
import { buildSourceMap, findNodeByPath } from '../source/sourceMap.js';
import { setAttr, insertChildAt } from '../source/patcher.js';
import { setConstraintAnchor, clearAllConstraints } from './constraintGraph.js';

const REL_H_RULES = [
    'android:layout_alignParentStart', 'android:layout_alignParentLeft',
    'android:layout_alignParentEnd', 'android:layout_alignParentRight',
    'android:layout_toStartOf', 'android:layout_toEndOf',
    'android:layout_toLeftOf', 'android:layout_toRightOf',
    'android:layout_alignStart', 'android:layout_alignEnd',
    'android:layout_alignLeft', 'android:layout_alignRight',
];
const REL_H_MARGINS = [
    'android:layout_marginStart', 'android:layout_marginLeft',
    'android:layout_marginEnd', 'android:layout_marginRight',
    'android:layout_marginHorizontal',
];
const REL_V_RULES = [
    'android:layout_alignParentTop', 'android:layout_alignParentBottom',
    'android:layout_above', 'android:layout_below',
    'android:layout_alignTop', 'android:layout_alignBottom',
    'android:layout_alignBaseline',
];
const REL_V_MARGINS = [
    'android:layout_marginTop', 'android:layout_marginBottom',
    'android:layout_marginVertical',
];
const REL_CENTER_RULES = [
    'android:layout_centerInParent',
    'android:layout_centerHorizontal',
    'android:layout_centerVertical',
];

const NO_ALIGN_PARENTS = new Set([
    'ScrollView', 'HorizontalScrollView', 'NestedScrollView',
    'RecyclerView', 'ListView', 'GridView', 'ExpandableListView',
    'ViewPager', 'ViewPager2', 'Spinner', 'AdapterViewFlipper', 'StackView',
]);

const LINEAR_PARENTS = new Set(['LinearLayout', 'RadioGroup', 'TableLayout', 'TableRow', 'ChipGroup']);

const GRAVITY_PARENTS = new Set([
    'FrameLayout', 'CardView', 'MaterialCardView', 'CoordinatorLayout',
    'DrawerLayout', 'GridLayout', 'AppBarLayout', 'CollapsingToolbarLayout',
    'Toolbar', 'MaterialToolbar', 'TabLayout', 'TextInputLayout', 'ViewFlipper',
]);

function shortTagOf(tag) {
    return String(tag || '').split('.').pop();
}

function parentNodeOf(map, node) {
    if (!node?.parentPath) return null;
    return findNodeByPath(map, node.parentPath);
}

function mergeGravity(existing, addTokens, removeTokens) {
    const set = new Set(
        String(existing || '')
            .split('|')
            .map((t) => t.trim())
            .filter(Boolean),
    );
    removeTokens.forEach((t) => set.delete(t));
    addTokens.forEach((t) => set.add(t));
    if (set.has('center_horizontal') && set.has('center_vertical')) {
        set.delete('center_horizontal');
        set.delete('center_vertical');
        set.add('center');
    }
    return [...set].join('|');
}

/**
 * Single source of truth for parent-aware alignment UI (QuickAlignBar & Tree context menu).
 */
export function getAlignBarMode(parentTag = '', parentAttrs = {}) {
    const pShort = shortTagOf(parentTag);
    if (!pShort || NO_ALIGN_PARENTS.has(pShort)) {
        return {
            mode: 'none',
            orientation: null,
            showCenterH: false,
            showCenterV: false,
            showCenterBoth: false,
            showMatchW: false,
            showMatchH: false,
            showGuides: false,
            clearKind: null,
        };
    }
    if (pShort === 'ConstraintLayout' || pShort === 'MotionLayout') {
        return {
            mode: 'constraint',
            orientation: null,
            showCenterH: true,
            showCenterV: true,
            showCenterBoth: true,
            showMatchW: true,
            showMatchH: true,
            showGuides: true,
            clearKind: 'constraints',
        };
    }
    if (pShort === 'RelativeLayout') {
        return {
            mode: 'relative',
            orientation: null,
            showCenterH: true,
            showCenterV: true,
            showCenterBoth: true,
            showMatchW: true,
            showMatchH: true,
            showGuides: false,
            clearKind: 'relative',
        };
    }
    if (LINEAR_PARENTS.has(pShort)) {
        // Android defaults: RadioGroup & TableLayout default to vertical; LinearLayout & TableRow default to horizontal.
        const defaultOrient = (pShort === 'RadioGroup' || pShort === 'TableLayout') ? 'vertical' : 'horizontal';
        const rawOrient = parentAttrs?.['android:orientation'] || parentAttrs?.orientation || defaultOrient;
        const orientation = rawOrient === 'vertical' ? 'vertical' : 'horizontal';
        const isVert = orientation === 'vertical';
        return {
            mode: 'linear',
            orientation,
            showCenterH: isVert,
            showCenterV: !isVert,
            showCenterBoth: false,
            showMatchW: isVert,
            showMatchH: !isVert,
            showGuides: false,
            clearKind: null,
        };
    }
    if (GRAVITY_PARENTS.has(pShort)) {
        return {
            mode: 'gravity',
            orientation: null,
            showCenterH: true,
            showCenterV: true,
            showCenterBoth: true,
            showMatchW: true,
            showMatchH: true,
            showGuides: false,
            clearKind: null,
        };
    }
    return {
        mode: 'none',
        orientation: null,
        showCenterH: false,
        showCenterV: false,
        showCenterBoth: false,
        showMatchW: false,
        showMatchH: false,
        showGuides: false,
        clearKind: null,
    };
}

/**
 * Clears all RelativeLayout alignment, sibling-anchor, and centering rules on a node.
 */
export function clearRelativeRules(xml, nodePath) {
    let out = xml;
    const all = [...REL_H_RULES, ...REL_V_RULES, ...REL_CENTER_RULES, 'android:layout_alignWithParentIfMissing'];
    for (const attr of all) out = setAttr(out, nodePath, attr, '');
    return out;
}

/**
 * Centers a node horizontally ('h'), vertically ('v'), or both ('both')
 * using the idiomatic XML attributes for its parent container, and removes
 * conflicting positioning rules (crucial for RelativeLayout!).
 */
export function applyCenter(xml, nodePath, mode = 'both') {
    const map = buildSourceMap(xml);
    const node = findNodeByPath(map, nodePath);
    if (!node) return xml;
    const parent = parentNodeOf(map, node);
    const info = getAlignBarMode(parent?.tag || '', parent?.attrs || {});
    if (info.mode === 'none') return xml;

    const doH = mode === 'h' || mode === 'horizontal' || mode === 'both';
    const doV = mode === 'v' || mode === 'vertical' || mode === 'both';

    if (info.mode === 'constraint') {
        let out = xml;
        if (doH) {
            out = setConstraintAnchor(out, nodePath, 'start', 'parent', 'same', '0dp').xml;
            out = setConstraintAnchor(out, nodePath, 'end', 'parent', 'same', '0dp').xml;
            out = setAttr(out, nodePath, 'app:layout_constraintHorizontal_bias', '0.5');
        }
        if (doV) {
            out = setConstraintAnchor(out, nodePath, 'top', 'parent', 'same', '0dp').xml;
            out = setConstraintAnchor(out, nodePath, 'bottom', 'parent', 'same', '0dp').xml;
            out = setAttr(out, nodePath, 'app:layout_constraintVertical_bias', '0.5');
        }
        return out;
    }

    if (info.mode === 'relative') {
        const a = node.attrs || {};
        const hadBoth = a['android:layout_centerInParent'] === 'true';
        const hadH = a['android:layout_centerHorizontal'] === 'true';
        const hadV = a['android:layout_centerVertical'] === 'true';
        let out = xml;
        if (doH) {
            for (const k of [...REL_H_RULES, ...REL_H_MARGINS]) out = setAttr(out, nodePath, k, '');
        }
        if (doV) {
            for (const k of [...REL_V_RULES, ...REL_V_MARGINS]) out = setAttr(out, nodePath, k, '');
        }
        if (doH && doV) {
            out = setAttr(out, nodePath, 'android:layout_centerInParent', 'true');
            out = setAttr(out, nodePath, 'android:layout_centerHorizontal', '');
            out = setAttr(out, nodePath, 'android:layout_centerVertical', '');
        } else if (doH) {
            if (hadV && !hadBoth) {
                out = setAttr(out, nodePath, 'android:layout_centerInParent', 'true');
                out = setAttr(out, nodePath, 'android:layout_centerHorizontal', '');
                out = setAttr(out, nodePath, 'android:layout_centerVertical', '');
            } else {
                out = setAttr(out, nodePath, 'android:layout_centerHorizontal', 'true');
                out = setAttr(out, nodePath, 'android:layout_centerInParent', '');
                out = setAttr(out, nodePath, 'android:layout_centerVertical', '');
            }
        } else if (doV) {
            if (hadH && !hadBoth) {
                out = setAttr(out, nodePath, 'android:layout_centerInParent', 'true');
                out = setAttr(out, nodePath, 'android:layout_centerHorizontal', '');
                out = setAttr(out, nodePath, 'android:layout_centerVertical', '');
            } else {
                out = setAttr(out, nodePath, 'android:layout_centerVertical', 'true');
                out = setAttr(out, nodePath, 'android:layout_centerInParent', '');
                out = setAttr(out, nodePath, 'android:layout_centerHorizontal', '');
            }
        }
        return out;
    }

    const cur = node.attrs?.['android:layout_gravity'] || '';
    if (info.mode === 'linear') {
        if (info.orientation === 'vertical') {
            if (!doH) return xml;
            return setAttr(xml, nodePath, 'android:layout_gravity', mergeGravity(cur, ['center_horizontal'], ['start', 'end', 'left', 'right', 'center', 'fill_horizontal']));
        }
        if (!doV) return xml;
        return setAttr(xml, nodePath, 'android:layout_gravity', mergeGravity(cur, ['center_vertical'], ['top', 'bottom', 'center', 'fill_vertical']));
    }

    // gravity mode (FrameLayout / CardView / MaterialCardView / CoordinatorLayout / etc.)
    if (doH && doV) {
        return setAttr(xml, nodePath, 'android:layout_gravity', 'center');
    }
    if (doH) {
        return setAttr(xml, nodePath, 'android:layout_gravity', mergeGravity(cur, ['center_horizontal'], ['start', 'end', 'left', 'right', 'center', 'fill_horizontal']));
    }
    if (doV) {
        return setAttr(xml, nodePath, 'android:layout_gravity', mergeGravity(cur, ['center_vertical'], ['top', 'bottom', 'center', 'fill_vertical']));
    }
    return xml;
}

/**
 * Expands width ('width') or height ('height') to fill parent cleanly:
 * ConstraintLayout uses `0dp` + opposing parent anchors; others use `match_parent`.
 */
export function applyMatchSize(xml, nodePath, axis = 'width') {
    const map = buildSourceMap(xml);
    const node = findNodeByPath(map, nodePath);
    if (!node) return xml;
    const parent = parentNodeOf(map, node);
    const pType = parent?.shortTag || '';
    const isW = axis === 'width' || axis === 'w';

    if (/ConstraintLayout|MotionLayout/.test(pType)) {
        let out = xml;
        if (isW) {
            out = setConstraintAnchor(out, nodePath, 'start', 'parent', 'same', '0dp').xml;
            out = setConstraintAnchor(out, nodePath, 'end', 'parent', 'same', '0dp').xml;
            out = setAttr(out, nodePath, 'android:layout_width', '0dp');
        } else {
            out = setConstraintAnchor(out, nodePath, 'top', 'parent', 'same', '0dp').xml;
            out = setConstraintAnchor(out, nodePath, 'bottom', 'parent', 'same', '0dp').xml;
            out = setAttr(out, nodePath, 'android:layout_height', '0dp');
        }
        return out;
    }
    return setAttr(xml, nodePath, isW ? 'android:layout_width' : 'android:layout_height', 'match_parent');
}

/**
 * Inserts a ConstraintLayout Guideline helper at 50% (horizontal or vertical) with a unique ID.
 */
export function addGuidelineHelper(xml, parentPath = '0', orientation = 'horizontal', percent = 0.5) {
    const map = buildSourceMap(xml);
    const parent = findNodeByPath(map, parentPath);
    if (!parent) return { ok: false, xml, reason: 'No parent container found' };
    if (!/ConstraintLayout|MotionLayout/.test(parent.shortTag)) {
        return { ok: false, xml, reason: 'Guideline requires ConstraintLayout / MotionLayout' };
    }
    const orient = orientation === 'vertical' ? 'vertical' : 'horizontal';
    const prefix = orient === 'vertical' ? 'guideline_v' : 'guideline_h';
    let idx = 1;
    while (map.byId.has(`${prefix}_${idx}`)) idx++;
    const id = `${prefix}_${idx}`;
    const snippet = [
        '<androidx.constraintlayout.widget.Guideline',
        `    android:id="@+id/${id}"`,
        '    android:layout_width="wrap_content"',
        '    android:layout_height="wrap_content"',
        `    android:orientation="${orient}"`,
        `    app:layout_constraintGuide_percent="${percent}" />`,
    ].join('\n');
    const nextXml = insertChildAt(xml, parent.path, snippet, -1);
    return { ok: true, id, xml: nextXml };
}

export function clearViewConstraints(xml, nodePath) {
    return clearAllConstraints(xml, nodePath);
}
