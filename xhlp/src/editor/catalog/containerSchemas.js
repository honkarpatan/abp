/**
 * Container attribute schemas with inheritance (`extends`) and `childRule` validation.
 * Covers every container and ConstraintLayout helper listed in ABP_EDITOR_PANELS_SPEC.md §2.1.
 */
export const CONTAINER_SCHEMAS = {
    View: {
        extends: null,
        attrs: {
            id: { type: 'id', section: 'common', doc: 'Unique view identifier (@+id/...)' },
            layout_width: { type: 'dimenMode', section: 'common', quick: true, values: ['wrap_content', 'match_parent', '0dp'], doc: 'View width mode or dp' },
            layout_height: { type: 'dimenMode', section: 'common', quick: true, values: ['wrap_content', 'match_parent', '0dp'], doc: 'View height mode or dp' },
            background: { type: 'colorOrDrawable', section: 'common', doc: 'Background color or drawable' },
            visibility: { type: 'enum', values: ['visible', 'invisible', 'gone'], section: 'common', quick: true },
            alpha: { type: 'float', min: 0, max: 1, step: 0.05, section: 'common' },
            elevation: { type: 'dimen', section: 'common' },
            padding: { type: 'dimen', section: 'common' },
            paddingStart: { type: 'dimen', section: 'common', advanced: true },
            paddingEnd: { type: 'dimen', section: 'common', advanced: true },
            paddingTop: { type: 'dimen', section: 'common', advanced: true },
            paddingBottom: { type: 'dimen', section: 'common', advanced: true },
            layout_margin: { type: 'dimen', section: 'common' },
            layout_marginStart: { type: 'dimen', section: 'common', advanced: true },
            layout_marginEnd: { type: 'dimen', section: 'common', advanced: true },
            layout_marginTop: { type: 'dimen', section: 'common', advanced: true },
            layout_marginBottom: { type: 'dimen', section: 'common', advanced: true },
            clickable: { type: 'bool', section: 'common', advanced: true },
            focusable: { type: 'bool', section: 'common', advanced: true },
            enabled: { type: 'bool', section: 'common', advanced: true },
            contentDescription: { type: 'string', section: 'common', advanced: true },
            tag: { type: 'string', section: 'common', advanced: true },
            style: { type: 'string', section: 'common', advanced: true },
        },
    },
    ViewGroup: {
        extends: 'View',
        attrs: {
            clipChildren: { type: 'bool', section: 'own', advanced: true },
            clipToPadding: { type: 'bool', section: 'own', advanced: true },
        },
    },
    LinearLayout: {
        extends: 'ViewGroup',
        attrs: {
            orientation: { type: 'enum', values: ['horizontal', 'vertical'], section: 'own', quick: true, doc: 'Stacking axis' },
            gravity: { type: 'gravity9', section: 'own', quick: true, doc: 'Child alignment inside container' },
            weightSum: { type: 'float', min: 0, step: 0.5, section: 'own', quick: true },
            baselineAligned: { type: 'bool', section: 'own' },
            divider: { type: 'colorOrDrawable', section: 'own', advanced: true },
            showDividers: { type: 'flag', values: ['none', 'beginning', 'middle', 'end'], section: 'own', advanced: true },
            dividerPadding: { type: 'dimen', section: 'own', advanced: true },
            measureWithLargestChild: { type: 'bool', section: 'own', advanced: true },
            baselineAlignedChildIndex: { type: 'int', min: 0, section: 'own', advanced: true },
        },
    },
    RelativeLayout: {
        extends: 'ViewGroup',
        attrs: {
            gravity: { type: 'gravity9', section: 'own', quick: true },
            ignoreGravity: { type: 'idRef', section: 'own' },
        },
    },
    ConstraintLayout: {
        extends: 'ViewGroup',
        attrs: {
            minWidth: { type: 'dimen', section: 'own', quick: true },
            minHeight: { type: 'dimen', section: 'own', quick: true },
            maxWidth: { type: 'dimen', section: 'own' },
            maxHeight: { type: 'dimen', section: 'own' },
            constraintSet: { type: 'string', section: 'own', advanced: true },
            layout_optimizationLevel: { type: 'string', section: 'own', advanced: true },
            barrierAllowsGoneWidgets: { type: 'bool', section: 'own', advanced: true },
        },
    },
    MotionLayout: {
        extends: 'ConstraintLayout',
        attrs: {
            layoutDescription: { type: 'string', section: 'own', quick: true, doc: 'MotionScene XML reference' },
            currentState: { type: 'string', section: 'own' },
            motionProgress: { type: 'float', min: 0, max: 1, step: 0.05, section: 'own' },
        },
    },
    FrameLayout: {
        extends: 'ViewGroup',
        attrs: {
            foreground: { type: 'colorOrDrawable', section: 'own', quick: true },
            foregroundGravity: { type: 'gravity9', section: 'own' },
            measureAllChildren: { type: 'bool', section: 'own', advanced: true },
        },
    },
    GridLayout: {
        extends: 'ViewGroup',
        attrs: {
            columnCount: { type: 'int', min: 1, section: 'own', quick: true },
            rowCount: { type: 'int', min: 1, section: 'own', quick: true },
            orientation: { type: 'enum', values: ['horizontal', 'vertical'], section: 'own', quick: true },
            alignmentMode: { type: 'enum', values: ['alignBounds', 'alignMargins'], section: 'own' },
            useDefaultMargins: { type: 'bool', section: 'own' },
            rowOrderPreserved: { type: 'bool', section: 'own', advanced: true },
            columnOrderPreserved: { type: 'bool', section: 'own', advanced: true },
        },
    },
    TableLayout: {
        extends: 'LinearLayout',
        attrs: {
            stretchColumns: { type: 'string', section: 'own', quick: true },
            shrinkColumns: { type: 'string', section: 'own' },
            collapseColumns: { type: 'string', section: 'own' },
        },
    },
    TableRow: {
        extends: 'LinearLayout',
        parentRule: { allowedParents: ['TableLayout'] },
        attrs: {},
    },
    ScrollView: {
        extends: 'FrameLayout',
        childRule: { maxChildren: 1, onViolation: 'wrap' },
        attrs: {
            fillViewport: { type: 'bool', section: 'own', quick: true, doc: 'Stretch direct child to fill viewport height' },
            scrollbars: { type: 'enum', values: ['vertical', 'horizontal', 'none'], section: 'own', quick: true },
            overScrollMode: { type: 'enum', values: ['always', 'ifContentScrolls', 'never'], section: 'own', quick: true },
            fadeScrollbars: { type: 'bool', section: 'own' },
            nestedScrollingEnabled: { type: 'bool', section: 'own' },
            scrollbarStyle: { type: 'enum', values: ['insideOverlay', 'insideInset', 'outsideOverlay', 'outsideInset'], section: 'own', advanced: true },
            scrollbarSize: { type: 'dimen', section: 'own', advanced: true },
            requiresFadingEdge: { type: 'flag', values: ['none', 'vertical', 'horizontal'], section: 'own', advanced: true },
            isScrollContainer: { type: 'bool', section: 'own', advanced: true, doc: 'Hint for windowSoftInputMode=adjustResize (not a direct IME resizer)' },
            smoothScrollbar: { type: 'bool', section: 'own', advanced: true },
        },
    },
    NestedScrollView: {
        extends: 'ScrollView',
        childRule: { maxChildren: 1, onViolation: 'wrap' },
        attrs: {},
    },
    HorizontalScrollView: {
        extends: 'FrameLayout',
        childRule: { maxChildren: 1, onViolation: 'wrap' },
        attrs: {
            fillViewport: { type: 'bool', section: 'own', quick: true, doc: 'Stretch direct child to fill viewport width' },
            scrollbars: { type: 'enum', values: ['horizontal', 'none', 'vertical'], section: 'own', quick: true },
            overScrollMode: { type: 'enum', values: ['always', 'ifContentScrolls', 'never'], section: 'own', quick: true },
            fadeScrollbars: { type: 'bool', section: 'own' },
            nestedScrollingEnabled: { type: 'bool', section: 'own' },
            isScrollContainer: { type: 'bool', section: 'own', advanced: true },
        },
    },
    CardView: {
        extends: 'FrameLayout',
        attrs: {
            cardBackgroundColor: { type: 'color', section: 'own', quick: true },
            cardCornerRadius: { type: 'dimen', section: 'own', quick: true },
            cardElevation: { type: 'dimen', section: 'own', quick: true },
            contentPadding: { type: 'dimen', section: 'own' },
            cardUseCompatPadding: { type: 'bool', section: 'own' },
            cardPreventCornerOverlap: { type: 'bool', section: 'own', advanced: true },
            cardMaxElevation: { type: 'dimen', section: 'own', advanced: true },
        },
    },
    MaterialCardView: {
        extends: 'CardView',
        attrs: {
            strokeColor: { type: 'color', section: 'own', quick: true },
            strokeWidth: { type: 'dimen', section: 'own', quick: true },
            rippleColor: { type: 'color', section: 'own', advanced: true },
            checkable: { type: 'bool', section: 'own', advanced: true },
        },
    },
    RecyclerView: {
        extends: 'ViewGroup',
        attrs: {
            layoutManager: { type: 'string', section: 'own', quick: true, doc: 'LinearLayoutManager / GridLayoutManager' },
            spanCount: { type: 'int', min: 1, section: 'own', quick: true },
            orientation: { type: 'enum', values: ['vertical', 'horizontal'], section: 'own', quick: true },
            scrollbars: { type: 'enum', values: ['vertical', 'horizontal', 'none'], section: 'own' },
            reverseLayout: { type: 'bool', section: 'own', advanced: true },
            stackFromEnd: { type: 'bool', section: 'own', advanced: true },
            fastScrollEnabled: { type: 'bool', section: 'own', advanced: true },
        },
    },
    CoordinatorLayout: {
        extends: 'ViewGroup',
        attrs: {
            fitsSystemWindows: { type: 'bool', section: 'own', quick: true },
            statusBarBackground: { type: 'colorOrDrawable', section: 'own' },
        },
    },
    AppBarLayout: {
        extends: 'LinearLayout',
        attrs: {
            liftOnScroll: { type: 'bool', section: 'own', quick: true },
            expanded: { type: 'bool', section: 'own' },
        },
    },
    CollapsingToolbarLayout: {
        extends: 'FrameLayout',
        attrs: {
            contentScrim: { type: 'colorOrDrawable', section: 'own', quick: true },
            expandedTitleGravity: { type: 'gravity9', section: 'own' },
            collapsedTitleGravity: { type: 'gravity9', section: 'own', advanced: true },
            title: { type: 'string', section: 'own', quick: true },
        },
    },
    TabLayout: {
        extends: 'HorizontalScrollView',
        attrs: {
            tabMode: { type: 'enum', values: ['fixed', 'scrollable', 'auto'], section: 'own', quick: true },
            tabGravity: { type: 'enum', values: ['fill', 'center', 'start'], section: 'own', quick: true },
            tabIndicatorColor: { type: 'color', section: 'own', quick: true },
            tabTextColor: { type: 'color', section: 'own' },
            tabSelectedTextColor: { type: 'color', section: 'own' },
        },
    },
    BottomNavigationView: {
        extends: 'FrameLayout',
        attrs: {
            menu: { type: 'string', section: 'own', quick: true },
            labelVisibilityMode: { type: 'enum', values: ['auto', 'selected', 'labeled', 'unlabeled'], section: 'own', quick: true },
            itemIconTint: { type: 'color', section: 'own' },
            itemTextColor: { type: 'color', section: 'own' },
        },
    },
    DrawerLayout: {
        extends: 'ViewGroup',
        attrs: {
            openDrawer: { type: 'enum', values: ['start', 'end'], section: 'design', quick: true },
            scrimColor: { type: 'color', section: 'own', advanced: true },
        },
    },
    ViewPager2: {
        extends: 'ViewGroup',
        attrs: {
            orientation: { type: 'enum', values: ['horizontal', 'vertical'], section: 'own', quick: true },
        },
    },
    Guideline: {
        extends: 'View',
        parentRule: { allowedParents: ['ConstraintLayout', 'MotionLayout'] },
        attrs: {
            orientation: { type: 'enum', values: ['horizontal', 'vertical'], section: 'own', quick: true },
            layout_constraintGuide_begin: { type: 'dimen', section: 'own', quick: true },
            layout_constraintGuide_end: { type: 'dimen', section: 'own' },
            layout_constraintGuide_percent: { type: 'float', min: 0, max: 1, step: 0.05, section: 'own', quick: true },
        },
    },
    Barrier: {
        extends: 'View',
        parentRule: { allowedParents: ['ConstraintLayout', 'MotionLayout'] },
        attrs: {
            barrierDirection: { type: 'enum', values: ['start', 'end', 'top', 'bottom', 'left', 'right'], section: 'own', quick: true },
            constraint_referenced_ids: { type: 'string', section: 'own', quick: true },
            barrierMargin: { type: 'dimen', section: 'own' },
        },
    },
    Group: {
        extends: 'View',
        parentRule: { allowedParents: ['ConstraintLayout', 'MotionLayout'] },
        attrs: {
            constraint_referenced_ids: { type: 'string', section: 'own', quick: true },
        },
    },
    Flow: {
        extends: 'View',
        parentRule: { allowedParents: ['ConstraintLayout', 'MotionLayout'] },
        attrs: {
            constraint_referenced_ids: { type: 'string', section: 'own', quick: true },
            flow_wrapMode: { type: 'enum', values: ['none', 'chain', 'aligned'], section: 'own', quick: true },
            flow_horizontalStyle: { type: 'enum', values: ['spread', 'spread_inside', 'packed'], section: 'own' },
            flow_verticalStyle: { type: 'enum', values: ['spread', 'spread_inside', 'packed'], section: 'own' },
            flow_maxElementsWrap: { type: 'int', min: 1, section: 'own' },
            flow_horizontalGap: { type: 'dimen', section: 'own' },
            flow_verticalGap: { type: 'dimen', section: 'own' },
            flow_horizontalAlign: { type: 'enum', values: ['start', 'end', 'center'], section: 'own', advanced: true },
        },
    },
    Layer: {
        extends: 'View',
        parentRule: { allowedParents: ['ConstraintLayout', 'MotionLayout'] },
        attrs: {
            constraint_referenced_ids: { type: 'string', section: 'own', quick: true },
        },
    },
};
