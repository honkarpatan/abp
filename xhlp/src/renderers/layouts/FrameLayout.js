import { BaseView } from '../widgets/BaseView.js';
import { LogManager } from '../../core/LogManager.js';
import { cleanId, escapeAttr, getAttr, patchRootElement } from '../../utils/htmlUtils.js';

export class FrameLayout extends BaseView {
    
    render(node, renderChildCallback, parentType) {
        return this.renderWithBounds(node, null, null, renderChildCallback, parentType);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const TAG = 'FrameLayout';
        const attr = node.attributes;
        const id = attr.id || attr['android:id'] || 'NO_ID';

        LogManager.d(TAG, `Rendering FrameLayout (${id})...`);

        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');

        // --- 1. Parse Margins & Padding ---
        const mAll = getAttr(attr, 'layout_margin');
        const mH = getAttr(attr, 'layout_marginHorizontal');
        const mV = getAttr(attr, 'layout_marginVertical');
        const mLeft = this._parseVal(getAttr(attr, 'layout_marginLeft') || getAttr(attr, 'layout_marginStart') || mH || mAll);
        const mRight = this._parseVal(getAttr(attr, 'layout_marginRight') || getAttr(attr, 'layout_marginEnd') || mH || mAll);
        const mTop = this._parseVal(getAttr(attr, 'layout_marginTop') || mV || mAll);
        const mBottom = this._parseVal(getAttr(attr, 'layout_marginBottom') || mV || mAll);

        const pAll = getAttr(attr, 'padding') || getAttr(attr, 'contentPadding');
        const pH = getAttr(attr, 'paddingHorizontal');
        const pV = getAttr(attr, 'paddingVertical');
        const pLeft = this._parseVal(getAttr(attr, 'paddingLeft') || getAttr(attr, 'paddingStart') || pH || pAll);
        const pRight = this._parseVal(getAttr(attr, 'paddingRight') || getAttr(attr, 'paddingEnd') || pH || pAll);
        const pTop = this._parseVal(getAttr(attr, 'paddingTop') || pV || pAll);
        const pBottom = this._parseVal(getAttr(attr, 'paddingBottom') || pV || pAll);

        LogManager.v(TAG, `Margins: [${mLeft}, ${mTop}, ${mRight}, ${mBottom}], Padding: [${pLeft}, ${pTop}, ${pRight}, ${pBottom}]`);

        // --- 2. Calculate My Dimensions ---
        // Check if width/height are explicitly provided (Nested View) or null (Root View)
        const isRootWidth = (width === null || width === undefined);
        const isRootHeight = (height === null || height === undefined);

        let myW = width || 360;
        let myH = height || 640;

        const attrW = this.parsePx(attr.layout_width);
        const attrH = this.parsePx(attr.layout_height);

        // Width Logic
        if (attrW > 0) {
            myW = attrW; 
        } else if (attr.layout_width === 'match_parent') {
            // 🔥 FIX: Double Gap Issue
            // Only subtract margins if we are calculating from root/screen dimensions.
            // If 'width' was passed (e.g. from ConstraintSolver), it already accounts for constraints/margins.
            if (isRootWidth) {
                myW = Math.max(0, myW - mLeft - mRight);
            }
        }

        // Height Logic
        if (attrH > 0) {
            myH = attrH;
        } else if (attr.layout_height === 'match_parent') {
            // Same logic for height
            if (isRootHeight) {
                myH = Math.max(0, myH - mTop - mBottom);
            }
        }
        
        LogManager.v(TAG, `Final Dimensions: ${myW}px x ${myH}px`);

        // --- 3. Calculate Child Dimensions ---
        const childW = Math.max(0, myW - pLeft - pRight);
        const childH = Math.max(0, myH - pTop - pBottom);

        const measureAllChildren = getAttr(attr, 'measureAllChildren') === 'true';
        const clipChildrenAttr = getAttr(attr, 'clipChildren');
        const clipToPaddingAttr = getAttr(attr, 'clipToPadding');
        const clipChildren = clipChildrenAttr !== 'false';
        const clipToPadding = clipToPaddingAttr !== 'false';
        const hasAnyPadding = pLeft > 0 || pRight > 0 || pTop > 0 || pBottom > 0;
        let clipStyle = '';
        if (!clipChildren && !clipToPadding) {
            clipStyle = 'overflow: visible;';
        } else if (clipChildren && clipToPadding && hasAnyPadding) {
            clipStyle = `overflow: hidden; clip-path: inset(${pTop}px ${pRight}px ${pBottom}px ${pLeft}px);`;
        } else if (clipChildren) {
            clipStyle = 'overflow: hidden;';
        } else if (clipToPadding && hasAnyPadding) {
            clipStyle = `overflow: visible; clip-path: inset(${pTop}px ${pRight}px ${pBottom}px ${pLeft}px);`;
        }

        const frameStyle = `
            display: grid;
            grid-template-columns: 100%;
            grid-template-rows: ${isRootHeight || attrH > 0 || attr.layout_height === 'match_parent' ? '100%' : 'auto'};
            justify-items: stretch; 
            align-items: stretch;
            ${clipStyle}
        `;

        LogManager.v(TAG, `Processing ${node.children.length} children with FrameLayout gravity rules.`);

        const childMeta = node.children.map((child) => {
            const cAttr = child.attributes || {};
            const gravity = cAttr['android:layout_gravity'] || cAttr.layout_gravity || '';
            let justify = 'stretch';
            let align = 'stretch';
            let isCenterH = false;
            let isCenterV = false;
            if (gravity.includes('left') || gravity.includes('start')) justify = 'start';
            if (gravity.includes('right') || gravity.includes('end')) justify = 'end';
            if (gravity.includes('center_horizontal')) { justify = 'center'; isCenterH = true; }
            if (gravity.includes('top')) align = 'start';
            if (gravity.includes('bottom')) align = 'end';
            if (gravity.includes('center_vertical')) { align = 'center'; isCenterV = true; }
            if (/\bcenter\b/.test(gravity)) {
                if (justify === 'stretch') { justify = 'center'; isCenterH = true; }
                if (align === 'stretch') { align = 'center'; isCenterV = true; }
            }
            const cMAll = this._parseVal(getAttr(cAttr, 'layout_margin'));
            const cMH = this._parseVal(getAttr(cAttr, 'layout_marginHorizontal'));
            const cMV = this._parseVal(getAttr(cAttr, 'layout_marginVertical'));
            const cML = this._parseVal(getAttr(cAttr, 'layout_marginLeft') || getAttr(cAttr, 'layout_marginStart')) || cMH || cMAll;
            const cMR = this._parseVal(getAttr(cAttr, 'layout_marginRight') || getAttr(cAttr, 'layout_marginEnd')) || cMH || cMAll;
            const cMT = this._parseVal(getAttr(cAttr, 'layout_marginTop')) || cMV || cMAll;
            const cMB = this._parseVal(getAttr(cAttr, 'layout_marginBottom')) || cMV || cMAll;

            const bgRaw = cAttr['android:background'] || cAttr.background || cAttr['android:backgroundTint'] || cAttr.backgroundTint || '';
            const bgHex = bgRaw ? this.resolver.resolveColor(bgRaw) : '';
            const vis = cAttr['android:visibility'] || cAttr.visibility || '';
            return {
                child, cAttr, gravity, justify, align, isCenterH, isCenterV,
                cML, cMR, cMT, cMB, bgHex,
                isGone: vis === 'gone',
                isHidden: vis === 'gone' || vis === 'invisible'
            };
        });

        const childrenHtmlArray = await Promise.all(childMeta.map(async (meta, idx) => {
            const { child, cAttr, gravity, justify, align, isCenterH, isCenterV, cML, cMR, cMT, cMB, isGone } = meta;
            let html = await renderChildCallback(child, 'FrameLayout', childW, childH);

            if (gravity) LogManager.v(TAG, `Child #${idx} Gravity: '${gravity}' -> justify:${justify}, align:${align}`);

            // Fix invisible text (e.g. white-on-white) when an uncolored, transparent TextView sits directly over a solid-color sibling
            let contrastOverride = '';
            const simpleType = (child.type || '').split('.').pop();
            const hasExplicitTextColor = Boolean(cAttr['android:textColor'] || cAttr.textColor);
            const hasOwnBg = Boolean(cAttr['android:background'] || cAttr.background || cAttr['android:backgroundTint'] || cAttr.backgroundTint);
            if (simpleType === 'TextView' && !hasExplicitTextColor && !hasOwnBg) {
                for (let prev = idx - 1; prev >= 0; prev--) {
                    const p = childMeta[prev];
                    if (p.isHidden || !p.bgHex || !p.bgHex.startsWith('#')) continue;
                    const overlapsX = p.justify === 'stretch' || justify === 'stretch' || p.justify === justify;
                    const overlapsY = p.align === 'stretch' || align === 'stretch' || p.align === align;
                    if (overlapsX && overlapsY) {
                        const cColor = this._getContrastColor(p.bgHex);
                        if (cColor) contrastOverride = ` --auto-text: ${cColor}; color: ${cColor};`;
                        break;
                    }
                }
            }

            // Android FrameLayout.onLayout() asymmetric center gravity applies full (mL - mR) and (mT - mB),
            // whereas CSS grid centers the margin box (yielding only half the difference).
            let centerOffsetOverride = '';
            if (isCenterH && (cML !== 0 || cMR !== 0)) {
                const dx = cML - cMR;
                centerOffsetOverride += ` margin-left: 0px !important; margin-right: 0px !important; margin-inline-start: 0px !important; margin-inline-end: 0px !important; position: relative; left: ${dx}px !important;`;
            }
            if (isCenterV && (cMT !== 0 || cMB !== 0)) {
                const dy = cMT - cMB;
                centerOffsetOverride += ` margin-top: 0px !important; margin-bottom: 0px !important; position: relative; top: ${dy}px !important;`;
            }

            // Android measureAllChildren="true" keeps GONE children in layout measurement while hiding them visually.
            let measureAllOverride = '';
            if (measureAllChildren && isGone) {
                html = html.replace(/display\s*:\s*none\s*!important\s*;?/gi, '');
                measureAllOverride = ' display: flex !important; visibility: hidden !important; pointer-events: none !important;';
            }

            const childOverride = `
                grid-area: 1 / 1; 
                justify-self: ${justify} !important; 
                align-self: ${align} !important;
                z-index: auto;
            `;

            return patchRootElement(html, {
                prependStyle: childOverride,
                appendStyle: `${contrastOverride}${centerOffsetOverride}${measureAllOverride}`
            });
        }));

        const viewId = cleanId(getAttr(node.attributes, 'id'));
        const idStr = viewId ? `id="${escapeAttr(viewId)}"` : '';

        return `
            <div class="android-layout frame-layout" ${idStr} style="${baseStyle} ${frameStyle}">
                ${childrenHtmlArray.join('')}
            </div>
        `;
    }

    parsePx(val) {
        if (!val) return 0;
        if (val === 'match_parent' || val === 'wrap_content') return 0;
        return parseFloat(this.converter.parse(val, this.resolver)) || 0;
    }

    _parseVal(val) {
        if (!val) return 0;
        return parseFloat(this.converter.parse(val, this.resolver)) || 0;
    }
}