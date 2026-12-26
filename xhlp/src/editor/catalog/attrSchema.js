/**
 * Data-driven attribute schema resolver with inheritance, parent-driven `layout_*`
 * attributes, `quick` row extraction, section grouping, and childRule metadata.
 */
import { CONTAINER_SCHEMAS } from './containerSchemas.js';
import { LAYOUT_PARENT_SCHEMAS } from './layoutParentSchemas.js';
import { WIDGET_SCHEMAS, DESIGN_TOOLS_ATTRS } from './widgetSchemas.js';

export const ATTR_SCHEMAS = {
    ...CONTAINER_SCHEMAS,
    ...WIDGET_SCHEMAS,
    ...LAYOUT_PARENT_SCHEMAS,
};

function shortTagName(tag) {
    if (!tag) return 'View';
    const raw = String(tag).trim();
    if (!raw) return 'View';
    return raw.split('.').pop();
}

function resolveSchemaEntry(name) {
    const short = shortTagName(name);
    if (ATTR_SCHEMAS[short]) return short;
    if (short.includes('ConstraintLayout')) return 'ConstraintLayout';
    if (short.includes('MotionLayout')) return 'MotionLayout';
    if (short.includes('NestedScrollView')) return 'NestedScrollView';
    if (short.includes('HorizontalScrollView')) return 'HorizontalScrollView';
    if (short.includes('ScrollView')) return 'ScrollView';
    if (short.includes('MaterialCardView')) return 'MaterialCardView';
    if (short.includes('CardView')) return 'CardView';
    if (short.includes('RecyclerView')) return 'RecyclerView';
    if (short.includes('CoordinatorLayout')) return 'CoordinatorLayout';
    if (short.includes('AppBarLayout')) return 'AppBarLayout';
    if (short.includes('CollapsingToolbarLayout')) return 'CollapsingToolbarLayout';
    if (short.includes('BottomNavigationView')) return 'BottomNavigationView';
    if (short.includes('DrawerLayout')) return 'DrawerLayout';
    if (short.includes('TabLayout')) return 'TabLayout';
    if (short.includes('ViewPager')) return 'ViewPager2';
    if (short.includes('LinearLayout')) return 'LinearLayout';
    if (short.includes('RelativeLayout')) return 'RelativeLayout';
    if (short.includes('FrameLayout')) return 'FrameLayout';
    if (short.includes('GridLayout')) return 'GridLayout';
    if (short.includes('TableRow')) return 'TableRow';
    if (short.includes('TableLayout')) return 'TableLayout';
    if (short.includes('Toolbar')) return 'Toolbar';
    if (short.includes('TextInputEditText')) return 'EditText';
    if (short.includes('MaterialButton')) return 'MaterialButton';
    if (short.includes('Button')) return 'Button';
    if (short.includes('EditText')) return 'EditText';
    if (short.includes('TextView')) return 'TextView';
    if (short.includes('ImageView')) return 'ImageView';
    if (short.includes('ImageButton')) return 'ImageButton';
    if (short.includes('CheckBox')) return 'CheckBox';
    if (short.includes('Switch')) return 'Switch';
    if (short.includes('ProgressBar')) return 'ProgressBar';
    if (short.includes('SeekBar')) return 'SeekBar';
    if (short.includes('RatingBar')) return 'RatingBar';
    if (short.includes('Slider')) return 'Slider';
    return 'View';
}

function getAttrPrefix(name, section) {
    if (name.startsWith('tools:')) return name;
    if (name.startsWith('app:') || name.startsWith('android:')) return name;
    if (section === 'design') return `tools:${name}`;
    if (
        name.startsWith('layout_constraint') ||
        name.startsWith('layout_constrained') ||
        name.startsWith('layout_goneMargin') ||
        name.startsWith('layout_scrollFlags') ||
        name.startsWith('layout_collapseMode') ||
        name.startsWith('layout_behavior') ||
        name.startsWith('layout_anchor') ||
        name.startsWith('flow_') ||
        name === 'constraint_referenced_ids' ||
        name === 'barrierDirection' ||
        name === 'barrierMargin' ||
        name === 'cardBackgroundColor' ||
        name === 'cardCornerRadius' ||
        name === 'cardElevation' ||
        name === 'cardUseCompatPadding' ||
        name === 'cardPreventCornerOverlap' ||
        name === 'cardMaxElevation' ||
        name === 'strokeColor' ||
        name === 'strokeWidth' ||
        name === 'rippleColor' ||
        name === 'cornerRadius' ||
        name === 'icon' ||
        name === 'iconGravity' ||
        name === 'srcCompat' ||
        name === 'contentScrim' ||
        name === 'liftOnScroll' ||
        name === 'tabMode' ||
        name === 'tabGravity' ||
        name === 'tabIndicatorColor' ||
        name === 'tabTextColor' ||
        name === 'tabSelectedTextColor' ||
        name === 'menu' ||
        name === 'labelVisibilityMode' ||
        name === 'itemIconTint' ||
        name === 'itemTextColor' ||
        name === 'layoutManager' ||
        name === 'spanCount' ||
        name === 'reverseLayout' ||
        name === 'stackFromEnd' ||
        name === 'layoutDescription' ||
        name === 'valueFrom' ||
        name === 'valueTo' ||
        name === 'stepSize'
    ) {
        return `app:${name}`;
    }
    return `android:${name}`;
}

/**
 * Resolves full schema for a selected node given its parent tag.
 */
export function getAttrSchemaForNode(tag, parentTag = null) {
    const key = resolveSchemaEntry(tag);
    const parentKey = parentTag ? resolveSchemaEntry(parentTag) : null;

    const extendsChain = [];
    const mergedOwn = {};
    let childRule = null;
    let parentRule = null;
    let requires = null;

    let cur = key;
    while (cur && ATTR_SCHEMAS[cur] && !extendsChain.includes(cur)) {
        extendsChain.push(cur);
        const def = ATTR_SCHEMAS[cur];
        if (!childRule && def.childRule) childRule = def.childRule;
        if (!parentRule && def.parentRule) parentRule = def.parentRule;
        if (!requires && def.requires) requires = def.requires;
        cur = def.extends;
    }

    for (let i = extendsChain.length - 1; i >= 0; i--) {
        const def = ATTR_SCHEMAS[extendsChain[i]];
        if (!def?.attrs) continue;
        for (const [attrName, meta] of Object.entries(def.attrs)) {
            mergedOwn[attrName] = { name: attrName, xmlAttr: getAttrPrefix(attrName, meta.section), ...meta };
        }
    }

    const layoutAttrs = [];
    if (parentKey) {
        const layoutDef = ATTR_SCHEMAS[`layout@${parentKey}`] || (parentKey === 'MotionLayout' ? ATTR_SCHEMAS['layout@ConstraintLayout'] : null);
        if (layoutDef) {
            for (const [attrName, meta] of Object.entries(layoutDef)) {
                layoutAttrs.push({ name: attrName, xmlAttr: getAttrPrefix(attrName, meta.section), ...meta });
            }
        }
    }

    const ownList = Object.values(mergedOwn);
    const ownAttrs = ownList.filter((a) => a.section === 'own');
    const commonAttrs = ownList.filter((a) => a.section === 'common');
    const textAttrs = ownList.filter((a) => a.section === 'text');
    const designAttrs = [
        ...ownList.filter((a) => a.section === 'design'),
        ...Object.entries(DESIGN_TOOLS_ATTRS).map(([k, meta]) => ({ name: k, xmlAttr: k, ...meta })),
    ];

    const quickAttrs = [];
    const seenQuick = new Set();
    const pushQuick = (a) => {
        if (!a || !a.quick || seenQuick.has(a.xmlAttr)) return;
        seenQuick.add(a.xmlAttr);
        quickAttrs.push(a);
    };
    ownAttrs.forEach(pushQuick);
    layoutAttrs.forEach(pushQuick);
    textAttrs.forEach(pushQuick);
    commonAttrs.forEach(pushQuick);

    const sections = [];
    if (layoutAttrs.length > 0 || parentKey === 'ConstraintLayout' || parentKey === 'MotionLayout') {
        sections.push({ id: 'layout', title: `Layout (${parentKey || 'parent'})`, attrs: layoutAttrs });
    }
    if (ownAttrs.length > 0) sections.push({ id: 'own', title: key, attrs: ownAttrs });
    if (textAttrs.length > 0) sections.push({ id: 'text', title: 'Text', attrs: textAttrs });
    sections.push({ id: 'common', title: 'Common', attrs: commonAttrs });
    sections.push({ id: 'design', title: 'Design (tools:)', attrs: designAttrs });

    return {
        schemaKey: key,
        parentSchemaKey: parentKey,
        extendsChain,
        childRule,
        parentRule,
        requires,
        quickAttrs,
        layoutAttrs,
        ownAttrs,
        textAttrs,
        commonAttrs,
        designAttrs,
        sections,
        allAttrs: [...layoutAttrs, ...ownAttrs, ...textAttrs, ...commonAttrs, ...designAttrs],
    };
}
