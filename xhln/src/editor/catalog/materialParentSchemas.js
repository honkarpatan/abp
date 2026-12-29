/**
 * Extended parent-driven `layout_*` attribute schemas for ConstraintLayout,
 * RelativeLayout, CoordinatorLayout, ChipGroup, LinearLayoutCompat, etc.
 */
export const MATERIAL_PARENT_SCHEMAS = {
    'layout@ConstraintLayout': {
        layout_constraintStart_toStartOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintStart_toEndOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintEnd_toEndOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintEnd_toStartOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintLeft_toLeftOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintLeft_toRightOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintRight_toRightOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintRight_toLeftOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintTop_toTopOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintTop_toBottomOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintBottom_toBottomOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintBottom_toTopOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintBaseline_toBaselineOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintBaseline_toTopOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintBaseline_toBottomOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_constraintWidth_default: { type: 'enum', values: ['spread', 'wrap', 'percent'], section: 'layout', advanced: true },
        layout_constraintHeight_default: { type: 'enum', values: ['spread', 'wrap', 'percent'], section: 'layout', advanced: true },
        layout_constraintWidth: { type: 'enum', values: ['match_constraint', 'wrap_content', 'wrap_content_constrained', 'match_parent'], section: 'layout', advanced: true },
        layout_constraintHeight: { type: 'enum', values: ['match_constraint', 'wrap_content', 'wrap_content_constrained', 'match_parent'], section: 'layout', advanced: true },
        layout_goneMarginLeft: { type: 'dimen', section: 'layout', advanced: true },
        layout_goneMarginRight: { type: 'dimen', section: 'layout', advanced: true },
        layout_goneMarginBaseline: { type: 'dimen', section: 'layout', advanced: true },
        layout_constraintTag: { type: 'string', section: 'layout', advanced: true },
        layout_constraintGuide_begin: { type: 'dimen', section: 'layout', advanced: true },
        layout_constraintGuide_end: { type: 'dimen', section: 'layout', advanced: true },
        layout_constraintGuide_percent: { type: 'float', min: 0, max: 1, step: 0.05, section: 'layout', advanced: true },
    },
    'layout@RelativeLayout': {
        layout_alignParentLeft: { type: 'bool', section: 'layout', advanced: true },
        layout_alignParentRight: { type: 'bool', section: 'layout', advanced: true },
        layout_toLeftOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_toRightOf: { type: 'idRef', section: 'layout', advanced: true },
        layout_alignLeft: { type: 'idRef', section: 'layout', advanced: true },
        layout_alignRight: { type: 'idRef', section: 'layout', advanced: true },
        layout_alignWithParentIfMissing: { type: 'bool', section: 'layout', advanced: true },
    },
    'layout@CoordinatorLayout': {
        layout_insetEdge: { type: 'enum', values: ['none', 'top', 'bottom', 'left', 'right', 'start', 'end'], section: 'layout' },
        layout_dodgeInsetEdges: { type: 'flag', values: ['none', 'top', 'bottom', 'left', 'right', 'start', 'end', 'all'], section: 'layout' },
        layout_keyline: { type: 'int', min: 0, section: 'layout', advanced: true },
    },
    'layout@LinearLayoutCompat': {
        layout_weight: { type: 'float', min: 0, step: 0.5, section: 'layout', quick: true },
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true },
    },
    'layout@GridLayout': {
        layout_rowSpec: { type: 'string', section: 'layout', advanced: true },
        layout_columnSpec: { type: 'string', section: 'layout', advanced: true },
    },
    'layout@MaterialCardView': {
        layout_gravity: { type: 'gravity9', section: 'layout', quick: true },
    },
    'layout@ChipGroup': {
        layout_gravity: { type: 'gravity9', section: 'layout' },
    },
    'layout@NavigationView': {
        layout_gravity: { type: 'enum', values: ['start', 'end', 'left', 'right'], section: 'layout', quick: true },
    },
    'layout@FragmentContainerView': {
        layout_gravity: { type: 'gravity9', section: 'layout' },
    },
    'layout@TabLayout': {
        layout_gravity: { type: 'gravity9', section: 'layout' },
    },
    'layout@AbsoluteLayout': {
        layout_x: { type: 'dimen', section: 'layout', quick: true },
        layout_y: { type: 'dimen', section: 'layout', quick: true },
    },
};
