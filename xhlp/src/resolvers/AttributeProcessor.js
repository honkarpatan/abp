import { DensityConverter } from '../device/DensityConverter.js';
import { LogManager } from '../core/LogManager.js';
import { getAttr } from '../utils/htmlUtils.js';

export class AttributeProcessor {
    constructor(resolver) {
        this.resolver = resolver;
        this.converter = new DensityConverter(resolver);
        this.TAG = 'AttributeProcessor';
    }

    process(attributes, parentType) {
        const processed = {};
        const get = (key) => getAttr(attributes, key);

        // 1. Core Dimensions
        processed.width = this._processSize(get('layout_width'), parentType, 'width');
        processed.height = this._processSize(get('layout_height'), parentType, 'height');
        processed.minWidth = this._processSize(get('minWidth'));
        processed.minHeight = this._processSize(get('minHeight'));
        processed.maxWidth = this._processSize(get('maxWidth'));
        processed.maxHeight = this._processSize(get('maxHeight'));

        if (!processed.width || !processed.height) {
            LogManager.w(this.TAG, `[Lint] View is missing layout_width or layout_height attributes.`);
        }

        // 2. Padding & Margin
        processed.padding = this._processPadding(attributes);
        processed.margin = this._processMargin(attributes);

        // 3. Background & Foreground
        const bg = getAttr(attributes, 'background', true);
        if (bg) {
            const resolvedBg = this._resolveBackground(bg);
            if (resolvedBg.type === 'unknown') {
                LogManager.w(this.TAG, `[Resource] Could not resolve background: ${bg}`);
            }
            processed.background = resolvedBg;
        }

        const fg = get('foreground');
        if (fg) processed.foreground = this._resolveBackground(fg);

        const bgTint = get('backgroundTint');
        if (bgTint) processed.backgroundTint = this.resolver.resolveColor(bgTint);

        // 4. Visibility & Alpha
        const visibility = getAttr(attributes, 'visibility', true);
        if (visibility === 'gone') processed.display = 'none';
        else if (visibility === 'invisible') processed.visibility = 'hidden';

        if (get('alpha') !== undefined) processed.opacity = get('alpha');

        // 5. Gravity & Elevation
        processed.gravity = get('gravity');
        processed.layout_gravity = get('layout_gravity');
        if (get('elevation')) processed.elevation = get('elevation');

        // 6. Transforms
        let transform = '';
        const rot = get('rotation'), rotX = get('rotationX'), rotY = get('rotationY');
        const sx = get('scaleX'), sy = get('scaleY');
        const tx = get('translationX'), ty = get('translationY'), tz = get('translationZ');
        if (rotX || rotY || tz) transform += `perspective(800px) `;
        if (rot) transform += `rotate(${parseFloat(rot)}deg) `;
        if (rotX) transform += `rotateX(${parseFloat(rotX)}deg) `;
        if (rotY) transform += `rotateY(${parseFloat(rotY)}deg) `;
        if (sx) transform += `scaleX(${parseFloat(sx)}) `;
        if (sy) transform += `scaleY(${parseFloat(sy)}) `;
        if (tx) transform += `translateX(${this.converter.parse(tx, this.resolver)}) `;
        if (ty) transform += `translateY(${this.converter.parse(ty, this.resolver)}) `;
        if (tz) transform += `translateZ(${this.converter.parse(tz, this.resolver)}) `;
        if (transform.trim()) processed.transform = transform.trim();

        const px = get('transformPivotX') ?? get('pivotX');
        const py = get('transformPivotY') ?? get('pivotY');
        if (px !== undefined || py !== undefined) {
            const ox = px !== undefined ? this.converter.parse(px, this.resolver) : '50%';
            const oy = py !== undefined ? this.converter.parse(py, this.resolver) : '50%';
            processed.transformOrigin = `${ox} ${oy}`;
        }

        if (get('clipToOutline') === 'true') processed.clipToOutline = true;

        return processed;
    }

    _processSize(val, parentType) {
        if (!val) return null;
        if (val.startsWith('?')) {
            const raw = this.resolver?.resolveAnyAttr?.(val);
            if (!raw || raw === 'transparent') return null;
            return this.converter.parse(raw, this.resolver);
        }
        if (val === 'match_parent' || val === 'fill_parent') return '100%';
        if (val === 'wrap_content') {
            return parentType === 'LinearLayout' ? 'auto' : 'max-content';
        }
        return this.converter.parse(val, this.resolver);
    }

    _processPadding(attr) {
        const style = {};
        const p = getAttr(attr, 'padding');
        const pl = getAttr(attr, 'paddingLeft') || getAttr(attr, 'paddingStart');
        const pt = getAttr(attr, 'paddingTop');
        const pr = getAttr(attr, 'paddingRight') || getAttr(attr, 'paddingEnd');
        const pb = getAttr(attr, 'paddingBottom');
        const ph = getAttr(attr, 'paddingHorizontal');
        const pv = getAttr(attr, 'paddingVertical');
        const d = (v) => this.converter.parse(v, this.resolver);

        if (p) style.all = d(p);
        if (pl) style.left = d(pl);
        if (pt) style.top = d(pt);
        if (pr) style.right = d(pr);
        if (pb) style.bottom = d(pb);
        if (ph) { const v = d(ph); style.left = v; style.right = v; }
        if (pv) { const v = d(pv); style.top = v; style.bottom = v; }
        return style;
    }

    _processMargin(attr) {
        const style = {};
        const m = getAttr(attr, 'layout_margin');
        const ml = getAttr(attr, 'layout_marginLeft') || getAttr(attr, 'layout_marginStart');
        const mt = getAttr(attr, 'layout_marginTop');
        const mr = getAttr(attr, 'layout_marginRight') || getAttr(attr, 'layout_marginEnd');
        const mb = getAttr(attr, 'layout_marginBottom');
        const mh = getAttr(attr, 'layout_marginHorizontal');
        const mv = getAttr(attr, 'layout_marginVertical');
        const d = (v) => this.converter.parse(v, this.resolver);

        if (m) style.all = d(m);
        if (ml) style.left = d(ml);
        if (mt) style.top = d(mt);
        if (mr) style.right = d(mr);
        if (mb) style.bottom = d(mb);
        if (mh) { const v = d(mh); style.left = v; style.right = v; }
        if (mv) { const v = d(mv); style.top = v; style.bottom = v; }
        return style;
    }

    _resolveBackground(bgVal) {
        if (!bgVal) return null;
        if (bgVal.startsWith('#') || bgVal.startsWith('@color/') || bgVal.startsWith('@android:color/')) {
            return { type: 'color', value: this.resolver.resolveColor(bgVal) };
        }
        if (bgVal.startsWith('?')) {
            const raw = this.resolver?.resolveAnyAttr?.(bgVal);
            if (raw && (raw.startsWith('@drawable/') || raw.startsWith('@mipmap/'))) {
                return { type: 'drawable', value: raw };
            }
            return { type: 'color', value: this.resolver.resolveColor(bgVal) };
        }
        if (bgVal.startsWith('@drawable/') || bgVal.startsWith('@android:drawable/') || bgVal.startsWith('@mipmap/')) {
            return { type: 'drawable', value: bgVal };
        }
        return { type: 'unknown', value: bgVal };
    }
}