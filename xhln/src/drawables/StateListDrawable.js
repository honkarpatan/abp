import { LogManager } from '../core/LogManager.js';
import { ShapeDrawable } from './ShapeDrawable.js';
import { getAttr } from '../utils/htmlUtils.js';

export class StateListDrawable {
    constructor(resourceResolver) {
        this.resolver = resourceResolver;
        this.shapeDrawable = new ShapeDrawable(resourceResolver);
    }

    _detectState(attr) {
        if (getAttr(attr, 'state_pressed') === 'true') return 'pressed';
        if (getAttr(attr, 'state_checked') === 'true') return 'checked';
        if (getAttr(attr, 'state_selected') === 'true') return 'selected';
        if (getAttr(attr, 'state_focused') === 'true') return 'focused';
        if (getAttr(attr, 'state_activated') === 'true') return 'activated';
        if (getAttr(attr, 'state_enabled') === 'false') return 'disabled';
        return 'default';
    }

    async process(node) {
        if (!node || node.type !== 'selector') return null;

        this.shapeDrawable.resolver = this.resolver;
        const items = [];

        for (const child of node.children || []) {
            if (child.type !== 'item') continue;
            const attr = child.attributes || {};
            const state = this._detectState(attr);
            const ref = getAttr(attr, 'drawable') || getAttr(attr, 'color');

            let value = null;
            let type = 'color';

            if (ref) {
                if (ref.startsWith('#') || ref.startsWith('@color/') || ref.startsWith('@android:color/') || ref.startsWith('?')) {
                    value = this.resolver.resolveColor(ref);
                    type = 'color';
                } else if (ref.startsWith('@drawable/') || ref.startsWith('@android:drawable/') || ref.startsWith('@mipmap/')) {
                    const drawable = await this.resolver.resolveDrawable(ref);
                    if (drawable) {
                        value = drawable.value;
                        type = drawable.type;
                    }
                }
            } else if (child.children && child.children.length > 0) {
                const shapeNode = child.children.find((c) => c.type === 'shape');
                if (shapeNode) {
                    value = this.shapeDrawable.createStyle(shapeNode);
                    type = 'css';
                } else {
                    const nested = child.children.find((c) => ['vector', 'layer-list', 'ripple', 'inset', 'bitmap'].includes(c.type));
                    if (nested && this.resolver?.drawableLoader) {
                        const res = await this.resolver.drawableLoader.process(nested, this.resolver);
                        if (res) {
                            value = res.value;
                            type = res.type;
                        }
                    }
                }
            }

            if (value) {
                items.push({ state, type, value });
            }
        }

        LogManager.d('StateListDrawable', `Selector compiled with ${items.length} states.`);
        return { type: 'selector', items };
    }
}