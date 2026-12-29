/**
 * Complete Android View & ViewGroup core attribute schemas.
 * Split from containerSchemas.js to keep every catalog module <= 300 lines.
 */
export const VIEW_CORE_ATTRS = {
    // Identity & Layout Sizing
    id: { type: 'id', section: 'common', doc: 'Unique view identifier (@+id/...)' },
    layout_width: { type: 'dimenMode', section: 'common', quick: true, values: ['wrap_content', 'match_parent', '0dp'], doc: 'View width mode or dp' },
    layout_height: { type: 'dimenMode', section: 'common', quick: true, values: ['wrap_content', 'match_parent', '0dp'], doc: 'View height mode or dp' },
    tag: { type: 'string', section: 'common', advanced: true, doc: 'Arbitrary view tag string' },
    style: { type: 'string', section: 'common', advanced: true, doc: 'Style resource (@style/...)' },
    theme: { type: 'string', section: 'common', advanced: true, doc: 'View-scoped theme overlay' },
    minWidth: { type: 'dimen', section: 'common', advanced: true },
    minHeight: { type: 'dimen', section: 'common', advanced: true },

    // Visibility, Alpha & Elevation
    visibility: { type: 'enum', values: ['visible', 'invisible', 'gone'], section: 'common', quick: true },
    alpha: { type: 'float', min: 0, max: 1, step: 0.05, section: 'common', doc: 'Opacity (0.0 to 1.0)' },
    elevation: { type: 'dimen', section: 'common', doc: 'Material shadow elevation' },
    outlineProvider: { type: 'enum', values: ['background', 'bounds', 'none', 'paddedBounds'], section: 'common', advanced: true },
    clipToOutline: { type: 'bool', section: 'common', doc: 'Clip content to view outline' },
    stateListAnimator: { type: 'string', section: 'common', advanced: true },
    transitionName: { type: 'string', section: 'common', advanced: true },

    // Transforms (rendered as dedicated Transforms section in Attributes Sidebar)
    rotation: { type: 'float', min: -360, max: 360, step: 1, section: 'transform', quick: true, doc: 'Z-axis rotation in degrees' },
    rotationX: { type: 'float', min: -360, max: 360, step: 1, section: 'transform', doc: 'X-axis 3D tilt in degrees' },
    rotationY: { type: 'float', min: -360, max: 360, step: 1, section: 'transform', doc: 'Y-axis 3D tilt in degrees' },
    scaleX: { type: 'float', min: 0, max: 5, step: 0.05, section: 'transform', doc: 'Horizontal scale multiplier' },
    scaleY: { type: 'float', min: 0, max: 5, step: 0.05, section: 'transform', doc: 'Vertical scale multiplier' },
    translationX: { type: 'dimen', section: 'transform', doc: 'Horizontal offset after layout' },
    translationY: { type: 'dimen', section: 'transform', doc: 'Vertical offset after layout' },
    translationZ: { type: 'dimen', section: 'transform', doc: 'Depth offset after layout' },
    transformPivotX: { type: 'dimen', section: 'transform', doc: 'Horizontal pivot for rotate/scale' },
    transformPivotY: { type: 'dimen', section: 'transform', doc: 'Vertical pivot for rotate/scale' },

    // Background & Foreground
    background: { type: 'colorOrDrawable', section: 'common', doc: 'Background color or drawable' },
    backgroundTint: { type: 'color', section: 'common', doc: 'Tint applied to background' },
    backgroundTintMode: { type: 'enum', values: ['src_over', 'src_in', 'src_atop', 'multiply', 'screen', 'add'], section: 'common', advanced: true },
    foreground: { type: 'colorOrDrawable', section: 'common', advanced: true },
    foregroundGravity: { type: 'gravity9', section: 'common', advanced: true },
    foregroundTint: { type: 'color', section: 'common', advanced: true },
    foregroundTintMode: { type: 'enum', values: ['src_over', 'src_in', 'src_atop', 'multiply', 'screen', 'add'], section: 'common', advanced: true },

    // Padding & Margin
    padding: { type: 'dimen', section: 'common' },
    paddingHorizontal: { type: 'dimen', section: 'common', advanced: true },
    paddingVertical: { type: 'dimen', section: 'common', advanced: true },
    paddingStart: { type: 'dimen', section: 'common', advanced: true },
    paddingEnd: { type: 'dimen', section: 'common', advanced: true },
    paddingTop: { type: 'dimen', section: 'common', advanced: true },
    paddingBottom: { type: 'dimen', section: 'common', advanced: true },
    paddingLeft: { type: 'dimen', section: 'common', advanced: true },
    paddingRight: { type: 'dimen', section: 'common', advanced: true },
    layout_margin: { type: 'dimen', section: 'common' },
    layout_marginHorizontal: { type: 'dimen', section: 'common', advanced: true },
    layout_marginVertical: { type: 'dimen', section: 'common', advanced: true },
    layout_marginStart: { type: 'dimen', section: 'common', advanced: true },
    layout_marginEnd: { type: 'dimen', section: 'common', advanced: true },
    layout_marginTop: { type: 'dimen', section: 'common', advanced: true },
    layout_marginBottom: { type: 'dimen', section: 'common', advanced: true },
    layout_marginLeft: { type: 'dimen', section: 'common', advanced: true },
    layout_marginRight: { type: 'dimen', section: 'common', advanced: true },

    // Direction & Text Defaults
    layoutDirection: { type: 'enum', values: ['inherit', 'locale', 'ltr', 'rtl'], section: 'common', advanced: true },
    textDirection: { type: 'enum', values: ['inherit', 'firstStrong', 'anyRtl', 'ltr', 'rtl', 'locale', 'firstStrongLtr', 'firstStrongRtl'], section: 'common', doc: 'BiDi text directionality' },
    textAlignment: { type: 'enum', values: ['inherit', 'gravity', 'textStart', 'textEnd', 'center', 'viewStart', 'viewEnd'], section: 'common', doc: 'Text alignment mode' },

    // Interaction, State & Focus
    enabled: { type: 'bool', section: 'common', advanced: true },
    clickable: { type: 'bool', section: 'common', advanced: true },
    longClickable: { type: 'bool', section: 'common', advanced: true },
    contextClickable: { type: 'bool', section: 'common', advanced: true },
    focusable: { type: 'bool', section: 'common', advanced: true },
    focusableInTouchMode: { type: 'bool', section: 'common', advanced: true },
    focusedByDefault: { type: 'bool', section: 'common', advanced: true },
    defaultFocusHighlightEnabled: { type: 'bool', section: 'common', advanced: true },
    selected: { type: 'bool', section: 'common', advanced: true },
    activated: { type: 'bool', section: 'common', advanced: true },
    duplicateParentState: { type: 'bool', section: 'common', advanced: true },
    saveEnabled: { type: 'bool', section: 'common', advanced: true },
    keepScreenOn: { type: 'bool', section: 'common', advanced: true },
    fitsSystemWindows: { type: 'bool', section: 'common', advanced: true },
    filterTouchesWhenObscured: { type: 'bool', section: 'common', advanced: true },
    hapticFeedbackEnabled: { type: 'bool', section: 'common', advanced: true },
    soundEffectsEnabled: { type: 'bool', section: 'common', advanced: true },
    nextFocusUp: { type: 'idRef', section: 'common', advanced: true },
    nextFocusDown: { type: 'idRef', section: 'common', advanced: true },
    nextFocusLeft: { type: 'idRef', section: 'common', advanced: true },
    nextFocusRight: { type: 'idRef', section: 'common', advanced: true },
    nextFocusForward: { type: 'idRef', section: 'common', advanced: true },

    // Scrollbars & Over-scroll
    scrollbars: { type: 'enum', values: ['none', 'horizontal', 'vertical'], section: 'common', advanced: true },
    scrollbarStyle: { type: 'enum', values: ['insideOverlay', 'insideInset', 'outsideOverlay', 'outsideInset'], section: 'common', advanced: true },
    scrollbarSize: { type: 'dimen', section: 'common', advanced: true },
    fadeScrollbars: { type: 'bool', section: 'common', advanced: true },
    overScrollMode: { type: 'enum', values: ['always', 'ifContentScrolls', 'never'], section: 'common', advanced: true },
    requiresFadingEdge: { type: 'flag', values: ['none', 'horizontal', 'vertical'], section: 'common', advanced: true },
    fadingEdgeLength: { type: 'dimen', section: 'common', advanced: true },
    nestedScrollingEnabled: { type: 'bool', section: 'common', advanced: true },
    isScrollContainer: { type: 'bool', section: 'common', advanced: true },

    // Accessibility & Autofill
    contentDescription: { type: 'string', section: 'common', doc: 'Accessibility label for TalkBack' },
    tooltipText: { type: 'string', section: 'common', advanced: true },
    importantForAccessibility: { type: 'enum', values: ['auto', 'yes', 'no', 'noHideDescendants'], section: 'common', advanced: true },
    accessibilityHeading: { type: 'bool', section: 'common', advanced: true },
    accessibilityLiveRegion: { type: 'enum', values: ['none', 'polite', 'assertive'], section: 'common', advanced: true },
    screenReaderFocusable: { type: 'bool', section: 'common', advanced: true },
    labelFor: { type: 'idRef', section: 'common', advanced: true },
    autofillHints: { type: 'string', section: 'common', advanced: true },
    importantForAutofill: { type: 'enum', values: ['auto', 'yes', 'no', 'yesExcludeDescendants', 'noExcludeDescendants'], section: 'common', advanced: true },

    // Rendering & Misc
    layerType: { type: 'enum', values: ['none', 'software', 'hardware'], section: 'common', advanced: true },
    forceDarkAllowed: { type: 'bool', section: 'common', advanced: true },
    pointerIcon: { type: 'enum', values: ['none', 'arrow', 'hand', 'text', 'crosshair', 'wait', 'grab', 'grabbing'], section: 'common', advanced: true },
};

export const VIEW_GROUP_EXTRA_ATTRS = {
    clipChildren: { type: 'bool', section: 'own', advanced: true, doc: 'Clip child views to parent bounds' },
    clipToPadding: { type: 'bool', section: 'own', advanced: true, doc: 'Clip child views to padding area' },
    animateLayoutChanges: { type: 'bool', section: 'own', advanced: true, doc: 'Enable default layout animations' },
    layoutAnimation: { type: 'string', section: 'own', advanced: true },
    descendantFocusability: { type: 'enum', values: ['beforeDescendants', 'afterDescendants', 'blocksDescendants'], section: 'own', advanced: true },
    splitMotionEvents: { type: 'bool', section: 'own', advanced: true },
    addStatesFromChildren: { type: 'bool', section: 'own', advanced: true },
    transitionGroup: { type: 'bool', section: 'own', advanced: true },
    touchscreenBlocksFocus: { type: 'bool', section: 'own', advanced: true },
};
