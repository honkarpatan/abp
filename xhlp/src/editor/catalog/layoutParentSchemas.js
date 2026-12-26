/**
 * Parent-driven `layout_*` attribute schemas (`layout@<ParentType>`).
 * Every entry declares type, section, quick flag, optional values/doc/advanced.
 */
export const LAYOUT_PARENT_SCHEMAS = {
    'layout@ConstraintLayout': {
        layout_constraintHorizontal_bias: { type: 'float', min: 0, max: 1, step: 0.01, section: 'layout', quick: true, doc: 'Horizontal position ratio (0 = start, 1 = end)' },
        layout_constraintVertical_bias: { type: 'float', min: 0, max: 1, step: 0.01, section: 'layout', quick: true, doc: 'Vertical position ratio (0 = top, 1 = bottom)' },
        layout_constraintDimensionRatio: { type: 'string', section: 'layout', doc: 'Aspect ratio e.g. H,16:9 or W,1:1' },
        layout_constraintWidth_percent: { type: 'float', min: 0, max: 1, step: 0.05, section: 'layout', doc: 'Fraction of parent width (with 0dp)' },
        layout_constraintHeight_percent: { type: 'float', min: 0, max: 1, step: 0.05, section: 'layout', doc: 'Fraction of parent height (with 0dp)' },
        layout_constraintHorizontal_chainStyle: { type: 'enum', values: ['spread', 'spread_inside', 'packed'], section: 'layout', doc: 'Horizontal chain distribution' },
        layout_constraintVertical_chainStyle: { type: 'enum', values: ['spread', 'spread_inside', 'packed'], section: 'layout', doc: 'Vertical chain distribution' },
        layout_constraintHorizontal_weight: { type: 'float', min: 0, step: 0.5, section: 'layout', advanced: true, doc: 'Weight inside horizontal chain' },
        layout_constraintVertical_weight: { type: 'float', min: 0, step: 0.5, section: 'layout', advanced: true, doc: 'Weight inside vertical chain' },
        layout_constrainedWidth: { type: 'bool', section: 'layout', advanced: true, doc: 'Enforce width constraints on wrap_content' },
        layout_constrainedHeight: { type: 'bool', section: 'layout', advanced: true, doc: 'Enforce height constraints on wrap_content' },
        layout_constraintWidth_min: { type: 'dimen', section: 'layout', advanced: true, doc: 'Minimum width' },
        layout_constraintWidth_max: { type: 'dimen', section: 'layout', advanced: true, doc: 'Maximum width' },
        layout_constraintHeight_min: { type: 'dimen', section: 'layout', advanced: true, doc: 'Minimum height' },
        layout_constraintHeight_max: { type: 'dimen', section: 'layout', advanced: true, doc: 'Maximum height' },
        layout_constraintCircle: { type: 'idRef', section: 'layout', advanced: true, doc: 'Circular constraint target view ID' },
        layout_constraintCircleRadius: { type: 'dimen', section: 'layout', advanced: true, doc: 'Radius from target center' },
        layout_constraintCircleAngle: { type: 'float', min: 0, max: 360, section: 'layout', advanced: true, doc: 'Angle in degrees from target top' },
        layout_goneMarginStart: { type: 'dimen', section: 'layout', advanced: true },
        layout_goneMarginEnd: { type: 'dimen', section: 'layout', advanced: true },
        layout_goneMarginTop: { type: 'dimen', section: 'layout', advanced: true },
        layout_goneMarginBottom: { type: 'dimen', section: 'layout', advanced: true },
    },
    'layout@LinearLayout': {
        layout_weight: { type: 'float', min: 0, step: 0.5, section: 'layout', quick: true, doc: 'Remaining space share (pair with 0dp)' },
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true, doc: 'Cross-axis alignment inside LinearLayout' },
        layout_marginHorizontal: { type: 'dimen', section: 'layout', advanced: true },
        layout_marginVertical: { type: 'dimen', section: 'layout', advanced: true },
    },
    'layout@RelativeLayout': {
        layout_alignParentTop: { type: 'bool', section: 'layout', quick: true },
        layout_alignParentBottom: { type: 'bool', section: 'layout', quick: true },
        layout_alignParentStart: { type: 'bool', section: 'layout', quick: true },
        layout_alignParentEnd: { type: 'bool', section: 'layout', quick: true },
        layout_centerInParent: { type: 'bool', section: 'layout', quick: true },
        layout_centerHorizontal: { type: 'bool', section: 'layout' },
        layout_centerVertical: { type: 'bool', section: 'layout' },
        layout_above: { type: 'idRef', section: 'layout' },
        layout_below: { type: 'idRef', section: 'layout' },
        layout_toStartOf: { type: 'idRef', section: 'layout' },
        layout_toEndOf: { type: 'idRef', section: 'layout' },
        layout_alignTop: { type: 'idRef', section: 'layout', advanced: true },
        layout_alignBottom: { type: 'idRef', section: 'layout', advanced: true },
        layout_alignStart: { type: 'idRef', section: 'layout', advanced: true },
        layout_alignEnd: { type: 'idRef', section: 'layout', advanced: true },
        layout_alignBaseline: { type: 'idRef', section: 'layout', advanced: true },
    },
    'layout@FrameLayout': {
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true, doc: 'Position child inside FrameLayout' },
    },
    'layout@CardView': {
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true },
    },
    'layout@ScrollView': {
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true },
    },
    'layout@HorizontalScrollView': {
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true },
    },
    'layout@NestedScrollView': {
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true },
    },
    'layout@GridLayout': {
        layout_row: { type: 'int', min: 0, section: 'layout', quick: true },
        layout_column: { type: 'int', min: 0, section: 'layout', quick: true },
        layout_rowSpan: { type: 'int', min: 1, section: 'layout', quick: true },
        layout_columnSpan: { type: 'int', min: 1, section: 'layout', quick: true },
        layout_rowWeight: { type: 'float', min: 0, step: 0.5, section: 'layout' },
        layout_columnWeight: { type: 'float', min: 0, step: 0.5, section: 'layout' },
        layout_gravity: { type: 'gravity9', section: 'layout' },
    },
    'layout@TableRow': {
        layout_column: { type: 'int', min: 0, section: 'layout', quick: true },
        layout_span: { type: 'int', min: 1, section: 'layout', quick: true },
        layout_weight: { type: 'float', min: 0, step: 0.5, section: 'layout', quick: true },
    },
    'layout@TableLayout': {
        layout_weight: { type: 'float', min: 0, step: 0.5, section: 'layout' },
    },
    'layout@CoordinatorLayout': {
        layout_behavior: { type: 'string', section: 'layout', quick: true, doc: 'Coordinator behavior class' },
        layout_anchor: { type: 'idRef', section: 'layout' },
        layout_anchorGravity: { type: 'gravity9', section: 'layout' },
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true },
    },
    'layout@AppBarLayout': {
        layout_scrollFlags: { type: 'flag', values: ['scroll', 'enterAlways', 'enterAlwaysCollapsed', 'exitUntilCollapsed', 'snap', 'noScroll'], section: 'layout', quick: true },
    },
    'layout@CollapsingToolbarLayout': {
        layout_collapseMode: { type: 'enum', values: ['none', 'pin', 'parallax'], section: 'layout', quick: true },
        layout_collapseParallaxMultiplier: { type: 'float', min: 0, max: 1, step: 0.1, section: 'layout', advanced: true },
    },
    'layout@DrawerLayout': {
        layout_gravity: { type: 'enum', values: ['start', 'end', 'left', 'right'], section: 'layout', quick: true, doc: 'Drawer edge placement' },
    },
};
