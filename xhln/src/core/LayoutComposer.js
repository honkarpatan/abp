import { LogManager } from './LogManager.js';
import { getAttr } from '../utils/htmlUtils.js';

/**
 * Expands Android layout composition tags (<include>, <merge>, <fragment>,
 * FragmentContainerView tools:layout, ViewStub) and applies tools:* preview
 * attributes cleanly before rendering.
 */
export class LayoutComposer {
    constructor(parser, resolver) {
        this.parser = parser;
        this.resolver = resolver;
    }

    async expandInclude(includeNode, includeStack = new Set()) {
        const attr = includeNode.attributes || {};
        const layoutRef = getAttr(attr, 'layout');
        if (!layoutRef || !layoutRef.startsWith('@layout/')) {
            LogManager.w('LayoutComposer', '<include> missing valid @layout/ attribute.');
            return {
                type: 'UnsupportedInclude',
                attributes: attr,
                children: []
            };
        }

        const layoutName = layoutRef.slice('@layout/'.length);
        if (includeStack.has(layoutName)) {
            LogManager.e('LayoutComposer', `Circular <include> detected: @layout/${layoutName}`);
            return null;
        }

        const rawXml = await this.resolver.getLayout(layoutName);
        if (!rawXml) {
            LogManager.w('LayoutComposer', `Included layout not found: @layout/${layoutName}`);
            return {
                type: 'TextView',
                attributes: {
                    'android:layout_width': getAttr(attr, 'layout_width') || 'match_parent',
                    'android:layout_height': getAttr(attr, 'layout_height') || 'wrap_content',
                    'android:text': `Missing layout: @layout/${layoutName}`,
                    'android:textColor': '#B45309',
                    'android:background': '#FEF3C7',
                    'android:padding': '8dp',
                    'android:gravity': 'center'
                },
                children: []
            };
        }

        const includedAst = this.parser.parse(rawXml);
        if (!includedAst) return null;

        const nextStack = new Set(includeStack);
        nextStack.add(layoutName);

        // Android <include> override rules: id, visibility, layout_* override root attrs
        const mergedAttrs = { ...(includedAst.attributes || {}) };
        for (const [k, v] of Object.entries(attr)) {
            if (k === 'layout' || k === 'android:layout' || k === 'app:layout') continue;
            if (
                k.includes('layout_') ||
                k === 'id' || k === 'android:id' ||
                k === 'visibility' || k === 'android:visibility'
            ) {
                mergedAttrs[k] = v;
            }
        }

        return {
            node: { ...includedAst, attributes: mergedAttrs },
            includeStack: nextStack
        };
    }

    async expandFragmentOrStub(node, includeStack = new Set()) {
        const attr = node.attributes || {};
        const previewLayout = attr['tools:layout'] || getAttr(attr, 'layout');
        if (!previewLayout || !previewLayout.startsWith('@layout/')) return null;

        const layoutName = previewLayout.slice('@layout/'.length);
        if (includeStack.has(layoutName)) return null;
        const rawXml = await this.resolver.getLayout(layoutName);
        if (!rawXml) return null;

        const subAst = this.parser.parse(rawXml);
        if (!subAst) return null;

        const nextStack = new Set(includeStack);
        nextStack.add(layoutName);
        return { node: subAst, includeStack: nextStack };
    }

    /**
     * Merges safe tools:* preview overrides onto a shallow copy of node attributes
     * without destroying the underlying XML semantics.
     */
    applyToolsOverrides(node) {
        if (!node || !node.attributes) return node;
        const src = node.attributes;
        const copy = { ...src };

        if (src['tools:text'] !== undefined) copy['android:text'] = src['tools:text'];
        if (src['tools:src'] !== undefined) copy['android:src'] = src['tools:src'];
        if (src['tools:srcCompat'] !== undefined) copy['app:srcCompat'] = src['tools:srcCompat'];
        if (src['tools:visibility'] !== undefined) copy['android:visibility'] = src['tools:visibility'];
        if (src['tools:background'] !== undefined) copy['android:background'] = src['tools:background'];

        return { ...node, attributes: copy };
    }
}
