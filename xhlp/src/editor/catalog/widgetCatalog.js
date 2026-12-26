/**
 * Complete insertable palette catalog per ABP_EDITOR_PANELS_SPEC.md §4.
 * Includes layouts, scrolling, widgets, Material, ConstraintLayout helpers,
 * structure tags (<include>, <merge>, <ViewStub>, <requestFocus/>), fragments,
 * snippets, search synonyms, and insert-validity rules.
 */
import { CONTAINER_SCHEMAS } from './containerSchemas.js';

export const WIDGET_CATALOG = [
    {
        id: 'layouts',
        name: 'Layouts',
        items: [
            { label: 'LinearLayout (V)', prefix: 'll_v', tag: 'LinearLayout', keywords: ['column', 'stack', 'vertical'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:orientation': 'vertical', 'android:padding': '8dp' } },
            { label: 'LinearLayout (H)', prefix: 'll_h', tag: 'LinearLayout', keywords: ['row', 'horizontal'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:orientation': 'horizontal', 'android:padding': '8dp' } },
            { label: 'ConstraintLayout', prefix: 'cl', tag: 'androidx.constraintlayout.widget.ConstraintLayout', keywords: ['constraints', 'responsive'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'RelativeLayout', prefix: 'rl', tag: 'RelativeLayout', keywords: ['align', 'rules'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'FrameLayout', prefix: 'fl', tag: 'FrameLayout', keywords: ['overlay', 'box'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'GridLayout', prefix: 'grid', tag: 'GridLayout', keywords: ['table', 'matrix'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:columnCount': '2' } },
            { label: 'TableLayout', prefix: 'tbl', tag: 'TableLayout', keywords: ['rows', 'grid'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'TableRow', prefix: 'row', tag: 'TableRow', keywords: ['tr'], allowedParents: ['TableLayout'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'CoordinatorLayout', prefix: 'coord', tag: 'androidx.coordinatorlayout.widget.CoordinatorLayout', requires: 'androidx.coordinatorlayout:coordinatorlayout', attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'match_parent' } },
            { label: 'DrawerLayout', prefix: 'drawer', tag: 'androidx.drawerlayout.widget.DrawerLayout', requires: 'androidx.drawerlayout:drawerlayout', attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'match_parent' } },
        ],
    },
    {
        id: 'scrolling',
        name: 'Scrolling',
        items: [
            { label: 'ScrollView', prefix: 'scroll', tag: 'ScrollView', keywords: ['scroll', 'vertical'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'match_parent', 'android:fillViewport': 'true' } },
            { label: 'HorizontalScrollView', prefix: 'hscroll', tag: 'HorizontalScrollView', keywords: ['scroll', 'horizontal'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'NestedScrollView', prefix: 'nscroll', tag: 'androidx.core.widget.NestedScrollView', requires: 'androidx.core:core', attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'match_parent', 'android:fillViewport': 'true' } },
            { label: 'RecyclerView', prefix: 'rv', tag: 'androidx.recyclerview.widget.RecyclerView', keywords: ['list', 'feed', 'grid'], requires: 'androidx.recyclerview:recyclerview', attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': '0dp' } },
            { label: 'ViewPager2', prefix: 'pager', tag: 'androidx.viewpager2.widget.ViewPager2', keywords: ['swipe', 'tabs', 'pages'], requires: 'androidx.viewpager2:viewpager2', attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'match_parent' } },
            { label: 'ListView', prefix: 'lv', tag: 'ListView', keywords: ['list'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
        ],
    },
    {
        id: 'text',
        name: 'Text & Input',
        items: [
            { label: 'TextView', prefix: 'tv', tag: 'TextView', keywords: ['label', 'heading', 'text'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:text': 'TextView', 'android:textSize': '14sp' } },
            { label: 'Heading (H1)', prefix: 'h1', tag: 'TextView', keywords: ['title', 'header'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:text': 'Heading', 'android:textSize': '22sp', 'android:textStyle': 'bold' } },
            { label: 'EditText', prefix: 'edit', tag: 'EditText', keywords: ['input', 'field', 'textbox'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:hint': 'Enter text', 'android:inputType': 'text' } },
            { label: 'Password Field', prefix: 'pwd', tag: 'EditText', keywords: ['password', 'input'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:hint': 'Password', 'android:inputType': 'textPassword' } },
            { label: 'TextInputLayout', prefix: 'til', tag: 'com.google.android.material.textfield.TextInputLayout', requires: 'com.google.android.material:material', keywords: ['input', 'outlined', 'material'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:hint': 'Label' }, childrenXml: '<com.google.android.material.textfield.TextInputEditText android:layout_width="match_parent" android:layout_height="wrap_content" />' },
        ],
    },
    {
        id: 'buttons',
        name: 'Buttons & Selection',
        items: [
            { label: 'Button', prefix: 'btn', tag: 'Button', keywords: ['action', 'cta', 'submit'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:text': 'Button' } },
            { label: 'MaterialButton', prefix: 'mbtn', tag: 'com.google.android.material.button.MaterialButton', requires: 'com.google.android.material:material', keywords: ['button', 'filled'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:text': 'Action' } },
            { label: 'ImageButton', prefix: 'ibtn', tag: 'ImageButton', keywords: ['icon', 'button'], attrs: { 'android:layout_width': '48dp', 'android:layout_height': '48dp', 'android:contentDescription': 'Button' } },
            { label: 'FAB', prefix: 'fab', tag: 'com.google.android.material.floatingactionbutton.FloatingActionButton', requires: 'com.google.android.material:material', keywords: ['floating', 'plus', 'add'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:contentDescription': 'Add' } },
            { label: 'CheckBox', prefix: 'chk', tag: 'CheckBox', keywords: ['check', 'tick'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:text': 'Option' } },
            { label: 'Switch', prefix: 'sw', tag: 'Switch', keywords: ['toggle', 'on', 'off'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:text': 'Toggle' } },
            { label: 'RadioGroup', prefix: 'rg', tag: 'RadioGroup', keywords: ['radio', 'choice'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content' }, childrenXml: '<RadioButton android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="Option 1" /><RadioButton android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="Option 2" />' },
            { label: 'Spinner', prefix: 'spin', tag: 'Spinner', keywords: ['dropdown', 'select'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'SeekBar', prefix: 'seek', tag: 'SeekBar', keywords: ['slider', 'range'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:max': '100', 'android:progress': '40' } },
            { label: 'RatingBar', prefix: 'rate', tag: 'RatingBar', keywords: ['stars', 'review'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:numStars': '5', 'android:rating': '3.5' } },
            { label: 'Chip', prefix: 'chip', tag: 'com.google.android.material.chip.Chip', requires: 'com.google.android.material:material', keywords: ['tag', 'pill'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:text': 'Chip' } },
        ],
    },
    {
        id: 'media',
        name: 'Images & Progress',
        items: [
            { label: 'ImageView', prefix: 'img', tag: 'ImageView', keywords: ['photo', 'picture', 'icon'], attrs: { 'android:layout_width': '96dp', 'android:layout_height': '96dp', 'android:scaleType': 'centerCrop', 'android:background': '#E2E8F0' } },
            { label: 'ProgressBar', prefix: 'prog', tag: 'ProgressBar', keywords: ['spinner', 'loader', 'loading'], attrs: { 'android:layout_width': '48dp', 'android:layout_height': '48dp' } },
            { label: 'ProgressBar (H)', prefix: 'hprog', tag: 'ProgressBar', keywords: ['progress', 'bar', 'horizontal'], attrs: { 'style': '?android:attr/progressBarStyleHorizontal', 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:max': '100', 'android:progress': '50' } },
            { label: 'View / Divider', prefix: 'div', tag: 'View', keywords: ['line', 'separator', 'divider'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': '1dp', 'android:background': '#CBD5E1' } },
            { label: 'Space', prefix: 'sp', tag: 'Space', keywords: ['gap', 'spacer'], attrs: { 'android:layout_width': '16dp', 'android:layout_height': '16dp' } },
        ],
    },
    {
        id: 'material',
        name: 'Material & Bars',
        items: [
            { label: 'CardView', prefix: 'card', tag: 'androidx.cardview.widget.CardView', requires: 'androidx.cardview:cardview', keywords: ['card', 'panel'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'app:cardCornerRadius': '12dp', 'app:cardElevation': '2dp', 'app:contentPadding': '12dp' } },
            { label: 'MaterialCardView', prefix: 'mcard', tag: 'com.google.android.material.card.MaterialCardView', requires: 'com.google.android.material:material', keywords: ['card', 'outlined'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'app:cardCornerRadius': '12dp', 'app:strokeWidth': '1dp', 'app:strokeColor': '#CBD5E1' } },
            { label: 'Toolbar', prefix: 'toolbar', tag: 'androidx.appcompat.widget.Toolbar', keywords: ['appbar', 'header', 'nav'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': '56dp', 'app:title': 'Title' } },
            { label: 'TabLayout', prefix: 'tabs', tag: 'com.google.android.material.tabs.TabLayout', requires: 'com.google.android.material:material', keywords: ['tabs', 'pager'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: 'BottomNav', prefix: 'bnav', tag: 'com.google.android.material.bottomnavigation.BottomNavigationView', requires: 'com.google.android.material:material', keywords: ['navigation', 'footer'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
        ],
    },
    {
        id: 'helpers',
        name: 'Constraint Helpers',
        items: [
            { label: 'Guideline (H)', prefix: 'guide_h', tag: 'androidx.constraintlayout.widget.Guideline', allowedParents: ['ConstraintLayout', 'MotionLayout'], noId: false, attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:orientation': 'horizontal', 'app:layout_constraintGuide_percent': '0.5' } },
            { label: 'Guideline (V)', prefix: 'guide_v', tag: 'androidx.constraintlayout.widget.Guideline', allowedParents: ['ConstraintLayout', 'MotionLayout'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'android:orientation': 'vertical', 'app:layout_constraintGuide_percent': '0.5' } },
            { label: 'Barrier', prefix: 'bar', tag: 'androidx.constraintlayout.widget.Barrier', allowedParents: ['ConstraintLayout', 'MotionLayout'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'app:barrierDirection': 'end', 'app:constraint_referenced_ids': '' } },
            { label: 'Group', prefix: 'grp', tag: 'androidx.constraintlayout.widget.Group', allowedParents: ['ConstraintLayout', 'MotionLayout'], attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content', 'app:constraint_referenced_ids': '' } },
            { label: 'Flow', prefix: 'flow', tag: 'androidx.constraintlayout.helper.widget.Flow', allowedParents: ['ConstraintLayout', 'MotionLayout'], attrs: { 'android:layout_width': '0dp', 'android:layout_height': 'wrap_content', 'app:flow_wrapMode': 'chain', 'app:constraint_referenced_ids': '' } },
        ],
    },
    {
        id: 'structure',
        name: 'Structure & Fragments',
        items: [
            { label: '<include>', prefix: 'inc', tag: 'include', keywords: ['layout', 'reuse', 'partial'], noId: true, attrs: { 'layout': '@layout/layout_part', 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content' } },
            { label: '<merge>', prefix: 'merge', tag: 'merge', keywords: ['flatten', 'root'], noId: true, attrs: {} },
            { label: 'ViewStub', prefix: 'stub', tag: 'ViewStub', keywords: ['lazy', 'inflate'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'wrap_content', 'android:layout': '@layout/layout_stub' } },
            { label: 'FragmentContainerView', prefix: 'frag', tag: 'androidx.fragment.app.FragmentContainerView', keywords: ['fragment', 'nav'], attrs: { 'android:layout_width': 'match_parent', 'android:layout_height': 'match_parent' } },
            { label: '<requestFocus/>', prefix: 'focus', tag: 'requestFocus', keywords: ['autofocus'], noId: true, attrs: {} },
        ],
    },
];

export function searchWidgetCatalog(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return WIDGET_CATALOG;
    return WIDGET_CATALOG.map((cat) => ({
        ...cat,
        items: cat.items.filter((i) =>
            i.label.toLowerCase().includes(q) ||
            i.tag.toLowerCase().includes(q) ||
            (i.keywords || []).some((k) => k.toLowerCase().includes(q))
        ),
    })).filter((c) => c.items.length > 0);
}

/**
 * Validates inserting `item` into `parentNode` (`{ tag, shortTag, children }`).
 */
export function validateInsertTarget(item, parentNode) {
    if (!item || !parentNode) return { ok: true, action: 'insert' };
    const parentShort = String(parentNode.shortTag || parentNode.tag || '').split('.').pop();
    if (item.allowedParents && !item.allowedParents.includes(parentShort)) {
        return {
            ok: false,
            reason: `${item.label} must be placed inside ${item.allowedParents.join(' or ')}`,
            action: 'block',
        };
    }
    const pSchema = CONTAINER_SCHEMAS[parentShort];
    const maxChildren = pSchema?.childRule?.maxChildren;
    const childCount = Array.isArray(parentNode.children) ? parentNode.children.length : 0;
    if (maxChildren && childCount >= maxChildren) {
        return {
            ok: false,
            reason: `${parentShort} supports only ${maxChildren} direct child. Wrap in LinearLayout first?`,
            action: 'wrap',
        };
    }
    return { ok: true, action: 'insert' };
}

export function buildCatalogSnippet(item, existingXml = '') {
    const attrs = { ...(item.attrs || {}) };
    let id = null;
    if (!item.noId) {
        const prefix = item.prefix || 'view';
        const used = new Set();
        const re = /@(?:\+)?id\/([A-Za-z0-9_]+)/g;
        let m;
        while ((m = re.exec(String(existingXml || '')))) used.add(m[1]);
        let n = 1;
        while (used.has(`${prefix}_${n}`)) n++;
        id = `${prefix}_${n}`;
        attrs['android:id'] = `@+id/${id}`;
    }
    const attrStr = Object.entries(attrs).map(([k, v]) => ` ${k}="${String(v).replace(/"/g, '&quot;')}"`).join('');
    const snippet = item.childrenXml
        ? `<${item.tag}${attrStr}>\n    ${item.childrenXml}\n</${item.tag}>`
        : `<${item.tag}${attrStr} />`;
    return { id, snippet, tag: item.tag };
}
