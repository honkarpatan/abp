/**
 * Widget-specific and `tools:` design-time attribute schemas per §2.3.
 */
export const WIDGET_SCHEMAS = {
    TextView: {
        extends: 'View',
        attrs: {
            text: { type: 'string', section: 'text', quick: true },
            textSize: { type: 'dimen', section: 'text', quick: true },
            textColor: { type: 'color', section: 'text', quick: true },
            textStyle: { type: 'enum', values: ['normal', 'bold', 'italic', 'bold|italic'], section: 'text' },
            fontFamily: { type: 'string', section: 'text', advanced: true },
            gravity: { type: 'gravity9', section: 'text' },
            maxLines: { type: 'int', min: 1, section: 'text' },
            ellipsize: { type: 'enum', values: ['end', 'start', 'middle', 'marquee'], section: 'text', advanced: true },
            lines: { type: 'int', min: 1, section: 'text', advanced: true },
            minLines: { type: 'int', min: 1, section: 'text', advanced: true },
            textAllCaps: { type: 'bool', section: 'text', advanced: true },
            lineSpacingExtra: { type: 'dimen', section: 'text', advanced: true },
            drawableStart: { type: 'drawable', section: 'text', advanced: true },
            drawableEnd: { type: 'drawable', section: 'text', advanced: true },
            drawablePadding: { type: 'dimen', section: 'text', advanced: true },
        },
    },
    MaterialTextView: { extends: 'TextView', attrs: {} },
    Button: {
        extends: 'TextView',
        attrs: {
            backgroundTint: { type: 'color', section: 'own', quick: true },
        },
    },
    MaterialButton: {
        extends: 'Button',
        requires: 'com.google.android.material:material',
        attrs: {
            cornerRadius: { type: 'dimen', section: 'own', quick: true },
            strokeColor: { type: 'color', section: 'own' },
            strokeWidth: { type: 'dimen', section: 'own' },
            icon: { type: 'drawable', section: 'own' },
            iconGravity: { type: 'enum', values: ['start', 'textStart', 'end', 'textEnd', 'top', 'textTop'], section: 'own', advanced: true },
        },
    },
    EditText: {
        extends: 'TextView',
        attrs: {
            hint: { type: 'string', section: 'text', quick: true },
            textColorHint: { type: 'color', section: 'text' },
            inputType: { type: 'enum', values: ['text', 'textEmailAddress', 'textPassword', 'number', 'phone', 'textMultiLine'], section: 'text', quick: true },
            imeOptions: { type: 'enum', values: ['actionDone', 'actionNext', 'actionSearch', 'actionSend', 'actionGo'], section: 'text', advanced: true },
        },
    },
    TextInputEditText: { extends: 'EditText', attrs: {} },
    CheckBox: {
        extends: 'TextView',
        attrs: {
            checked: { type: 'bool', section: 'own', quick: true },
            buttonTint: { type: 'color', section: 'own' },
        },
    },
    RadioButton: { extends: 'CheckBox', attrs: {} },
    Switch: {
        extends: 'CheckBox',
        attrs: {
            thumbTint: { type: 'color', section: 'own' },
            trackTint: { type: 'color', section: 'own' },
        },
    },
    SwitchCompat: { extends: 'Switch', attrs: {} },
    MaterialSwitch: { extends: 'Switch', requires: 'com.google.android.material:material', attrs: {} },
    ImageView: {
        extends: 'View',
        attrs: {
            src: { type: 'drawable', section: 'own', quick: true },
            srcCompat: { type: 'drawable', section: 'own' },
            scaleType: { type: 'enum', values: ['fitCenter', 'centerCrop', 'centerInside', 'fitXY', 'center', 'fitStart', 'fitEnd'], section: 'own', quick: true },
            adjustViewBounds: { type: 'bool', section: 'own' },
            tint: { type: 'color', section: 'own' },
        },
    },
    ImageButton: { extends: 'ImageView', attrs: {} },
    ShapeableImageView: { extends: 'ImageView', requires: 'com.google.android.material:material', attrs: {} },
    FloatingActionButton: {
        extends: 'ImageButton',
        requires: 'com.google.android.material:material',
        attrs: {
            backgroundTint: { type: 'color', section: 'own', quick: true },
            fabSize: { type: 'enum', values: ['normal', 'mini', 'auto'], section: 'own' },
        },
    },
    ProgressBar: {
        extends: 'View',
        attrs: {
            max: { type: 'int', min: 1, section: 'own', quick: true },
            progress: { type: 'int', min: 0, section: 'own', quick: true },
            indeterminate: { type: 'bool', section: 'own', quick: true },
            progressTint: { type: 'color', section: 'own' },
            indeterminateTint: { type: 'color', section: 'own' },
        },
    },
    SeekBar: { extends: 'ProgressBar', attrs: { thumbTint: { type: 'color', section: 'own' } } },
    Slider: {
        extends: 'View',
        requires: 'com.google.android.material:material',
        attrs: {
            valueFrom: { type: 'float', section: 'own', quick: true },
            valueTo: { type: 'float', section: 'own', quick: true },
            value: { type: 'float', section: 'own', quick: true },
            stepSize: { type: 'float', section: 'own' },
        },
    },
    RatingBar: {
        extends: 'ProgressBar',
        attrs: {
            numStars: { type: 'int', min: 1, section: 'own', quick: true },
            rating: { type: 'float', min: 0, step: 0.5, section: 'own', quick: true },
            stepSize: { type: 'float', min: 0.1, step: 0.5, section: 'own' },
        },
    },
    Toolbar: {
        extends: 'ViewGroup',
        attrs: {
            title: { type: 'string', section: 'own', quick: true },
            subtitle: { type: 'string', section: 'own' },
            titleTextColor: { type: 'color', section: 'own' },
            navigationIcon: { type: 'drawable', section: 'own', advanced: true },
        },
    },
    MaterialToolbar: { extends: 'Toolbar', requires: 'com.google.android.material:material', attrs: {} },
};

export const DESIGN_TOOLS_ATTRS = {
    'tools:text': { type: 'string', section: 'design', doc: 'Preview-only text' },
    'tools:src': { type: 'drawable', section: 'design', doc: 'Preview-only image source' },
    'tools:visibility': { type: 'enum', values: ['visible', 'invisible', 'gone'], section: 'design', doc: 'Preview-only visibility' },
    'tools:listitem': { type: 'string', section: 'design', doc: 'RecyclerView/ListView item preview layout' },
    'tools:itemCount': { type: 'int', min: 0, section: 'design', doc: 'Preview item count' },
    'tools:layout': { type: 'string', section: 'design', doc: 'Fragment preview layout' },
    'tools:background': { type: 'colorOrDrawable', section: 'design', doc: 'Preview-only background' },
    'tools:context': { type: 'string', section: 'design', doc: 'Associated Activity/Fragment class' },
};
