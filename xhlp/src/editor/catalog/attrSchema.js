/**
 * Data-driven attribute schema resolver with inheritance, parent-driven `layout_*`
 * attributes, `quick` row extraction, section grouping (including `transform`), and childRule metadata.
 */
import { CONTAINER_SCHEMAS } from './containerSchemas.js';
import { LAYOUT_PARENT_SCHEMAS } from './layoutParentSchemas.js';
import { MATERIAL_PARENT_SCHEMAS } from './materialParentSchemas.js';
import { WIDGET_SCHEMAS, DESIGN_TOOLS_ATTRS } from './widgetSchemas.js';

const MERGED_PARENT_SCHEMAS = {};
for (const src of [LAYOUT_PARENT_SCHEMAS, MATERIAL_PARENT_SCHEMAS]) {
    for (const [k, v] of Object.entries(src)) {
        MERGED_PARENT_SCHEMAS[k] = { ...(MERGED_PARENT_SCHEMAS[k] || {}), ...v };
    }
}

export const ATTR_SCHEMAS = {
    ...CONTAINER_SCHEMAS,
    ...WIDGET_SCHEMAS,
    ...MERGED_PARENT_SCHEMAS,
};

function shortTagName(tag) {
    if (!tag) return 'View';
    const raw = String(tag).trim();
    return raw ? raw.split('.').pop() : 'View';
}

const FALLBACK_MATCHERS = [
    ['ConstraintLayout', 'ConstraintLayout'], ['MotionLayout', 'MotionLayout'],
    ['NestedScrollView', 'NestedScrollView'], ['HorizontalScrollView', 'HorizontalScrollView'],
    ['ScrollView', 'ScrollView'], ['MaterialCardView', 'MaterialCardView'], ['CardView', 'CardView'],
    ['RecyclerView', 'RecyclerView'], ['CoordinatorLayout', 'CoordinatorLayout'],
    ['AppBarLayout', 'AppBarLayout'], ['CollapsingToolbarLayout', 'CollapsingToolbarLayout'],
    ['BottomNavigationView', 'BottomNavigationView'], ['NavigationRailView', 'NavigationRailView'],
    ['NavigationView', 'NavigationView'], ['DrawerLayout', 'DrawerLayout'],
    ['TabLayout', 'TabLayout'], ['ViewPager', 'ViewPager2'],
    ['ChipGroup', 'ChipGroup'], ['Chip', 'Chip'], ['TextInputLayout', 'TextInputLayout'],
    ['TextInputEditText', 'EditText'], ['LinearProgressIndicator', 'LinearProgressIndicator'],
    ['CircularProgressIndicator', 'CircularProgressIndicator'], ['MaterialDivider', 'MaterialDivider'],
    ['ExtendedFloatingActionButton', 'ExtendedFloatingActionButton'],
    ['FloatingActionButton', 'FloatingActionButton'], ['MaterialButtonToggleGroup', 'MaterialButtonToggleGroup'],
    ['MaterialButton', 'MaterialButton'], ['BottomAppBar', 'BottomAppBar'], ['SearchBar', 'SearchBar'],
    ['SearchView', 'SearchView'], ['Toolbar', 'Toolbar'], ['LinearLayout', 'LinearLayout'],
    ['RelativeLayout', 'RelativeLayout'], ['FrameLayout', 'FrameLayout'], ['GridLayout', 'GridLayout'],
    ['TableRow', 'TableRow'], ['TableLayout', 'TableLayout'], ['RadioGroup', 'RadioGroup'],
    ['RangeSlider', 'RangeSlider'], ['Slider', 'Slider'], ['ShapeableImageView', 'ShapeableImageView'],
    ['ImageFilterButton', 'ImageFilterButton'], ['ImageFilterView', 'ImageFilterView'],
    ['FragmentContainerView', 'FragmentContainerView'], ['SwipeRefreshLayout', 'SwipeRefreshLayout'],
    ['AutoCompleteTextView', 'AutoCompleteTextView'], ['CheckedTextView', 'CheckedTextView'],
    ['EditText', 'EditText'], ['TextView', 'TextView'], ['ImageButton', 'ImageButton'],
    ['ImageView', 'ImageView'], ['ToggleButton', 'ToggleButton'], ['Button', 'Button'],
    ['CheckBox', 'CheckBox'], ['RadioButton', 'RadioButton'], ['Switch', 'Switch'],
    ['SeekBar', 'SeekBar'], ['RatingBar', 'RatingBar'], ['ProgressBar', 'ProgressBar'],
];

function resolveSchemaEntry(name) {
    const short = shortTagName(name);
    if (ATTR_SCHEMAS[short]) return short;
    for (const [needle, target] of FALLBACK_MATCHERS) {
        if (short.includes(needle)) return target;
    }
    return 'View';
}

const APP_PREFIX_EXACT = new Set([
    'constraint_referenced_ids', 'barrierDirection', 'barrierMargin', 'barrierAllowsGoneWidgets',
    'cardBackgroundColor', 'cardCornerRadius', 'cardElevation', 'cardUseCompatPadding',
    'cardPreventCornerOverlap', 'cardMaxElevation', 'strokeColor', 'strokeWidth', 'rippleColor',
    'cornerRadius', 'icon', 'iconSize', 'iconPadding', 'iconTint', 'iconGravity', 'srcCompat',
    'contentScrim', 'liftOnScroll', 'tabMode', 'tabGravity', 'tabIndicatorColor', 'tabTextColor',
    'tabSelectedTextColor', 'menu', 'labelVisibilityMode', 'itemIconTint', 'itemTextColor',
    'itemBackground', 'itemIconPadding', 'itemHorizontalPadding', 'itemMinHeight', 'headerLayout',
    'layoutManager', 'spanCount', 'reverseLayout', 'stackFromEnd', 'layoutDescription',
    'currentState', 'motionProgress', 'valueFrom', 'valueTo', 'stepSize', 'thumbColor',
    'thumbRadius', 'trackColorActive', 'trackColorInactive', 'trackHeight', 'tickVisible',
    'labelBehavior', 'minSeparation', 'indicatorColor', 'trackColor', 'trackThickness',
    'trackCornerRadius', 'indicatorSize', 'indicatorInset', 'indicatorDirectionCircular',
    'indeterminateAnimationType', 'showAnimationBehavior', 'hideAnimationBehavior',
    'dividerColor', 'dividerThickness', 'dividerInsetStart', 'dividerInsetEnd', 'lastItemDecorated',
    'fabSize', 'fabCustomSize', 'fabAlignmentMode', 'fabAnimationMode', 'fabCradleMargin',
    'fabCradleRoundedCornerRadius', 'hideOnScroll', 'menuAlignmentMode', 'maxImageSize',
    'borderWidth', 'ensureMinTouchTargetSize', 'extendStrategy', 'collapsedSize', 'chipBackgroundColor',
    'chipStrokeColor', 'chipStrokeWidth', 'chipCornerRadius', 'chipIcon', 'chipIconTint',
    'chipIconVisible', 'chipIconSize', 'closeIcon', 'closeIconVisible', 'closeIconTint',
    'checkedIcon', 'checkedIconVisible', 'checkedIconTint', 'chipMinHeight', 'chipStartPadding',
    'chipEndPadding', 'chipSpacing', 'chipSpacingHorizontal', 'chipSpacingVertical', 'singleSelection',
    'selectionRequired', 'checkedChip', 'checkedButton', 'boxBackgroundMode', 'boxBackgroundColor',
    'boxStrokeColor', 'boxStrokeWidth', 'boxStrokeWidthFocused', 'boxCornerRadiusTopStart',
    'boxCornerRadiusTopEnd', 'boxCornerRadiusBottomStart', 'boxCornerRadiusBottomEnd',
    'startIconDrawable', 'startIconTint', 'endIconMode', 'endIconDrawable', 'endIconTint',
    'hintEnabled', 'hintTextColor', 'helperText', 'helperTextEnabled', 'errorEnabled',
    'counterEnabled', 'counterMaxLength', 'prefixText', 'suffixText', 'placeholderText',
    'passwordToggleEnabled', 'titleCentered', 'subtitleCentered', 'navigationIconTint',
    'shapeAppearance', 'shapeAppearanceOverlay', 'thumbIcon', 'thumbIconTint', 'trackDecorationTint',
    'errorShown', 'centerIfNoTextEnabled', 'defaultNavHost', 'navGraph', 'defaultMarginsEnabled',
    'round', 'roundPercent', 'saturation', 'brightness', 'contrast', 'warmth', 'altSrc', 'crossfade',
    'placeholder_emptyVisibility', 'autoSizeTextType', 'autoSizeMinTextSize', 'autoSizeMaxTextSize',
    'autoSizeStepGranularity', 'firstBaselineToTopHeight', 'lastBaselineToBottomHeight', 'lineHeight',
    'fontVariationSettings', 'textAllCaps', 'constraintSet', 'layout_optimizationLevel',
    'contentPadding', 'insetLeft', 'insetRight', 'menuGravity',
]);

const APP_PREFIX_START = [
    'layout_constraint', 'layout_constrained', 'layout_goneMargin', 'layout_scrollFlags',
    'layout_collapseMode', 'layout_collapseParallax', 'layout_behavior', 'layout_anchor',
    'layout_insetEdge', 'layout_dodgeInsetEdges', 'layout_keyline', 'flow_',
];

function getAttrPrefix(name, section) {
    if (name.startsWith('tools:') || name.startsWith('app:') || name.startsWith('android:')) return name;
    if (section === 'design') return `tools:${name}`;
    if (APP_PREFIX_EXACT.has(name) || APP_PREFIX_START.some((p) => name.startsWith(p))) return `app:${name}`;
    return `android:${name}`;
}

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
    const transformAttrs = ownList.filter((a) => a.section === 'transform');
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
    transformAttrs.forEach(pushQuick);

    const sections = [];
    if (layoutAttrs.length > 0 || parentKey === 'ConstraintLayout' || parentKey === 'MotionLayout') {
        sections.push({ id: 'layout', title: `Layout (${parentKey || 'parent'})`, attrs: layoutAttrs });
    }
    if (ownAttrs.length > 0) sections.push({ id: 'own', title: key, attrs: ownAttrs });
    if (textAttrs.length > 0) sections.push({ id: 'text', title: 'Text', attrs: textAttrs });
    if (transformAttrs.length > 0) sections.push({ id: 'transform', title: 'Transforms', attrs: transformAttrs });
    sections.push({ id: 'common', title: 'Common', attrs: commonAttrs });
    sections.push({ id: 'design', title: 'Design (tools:)', attrs: designAttrs });

    return {
        schemaKey: key, parentSchemaKey: parentKey, extendsChain, childRule, parentRule, requires,
        quickAttrs, layoutAttrs, ownAttrs, textAttrs, transformAttrs, commonAttrs, designAttrs, sections,
        allAttrs: [...layoutAttrs, ...ownAttrs, ...textAttrs, ...transformAttrs, ...commonAttrs, ...designAttrs],
    };
}
