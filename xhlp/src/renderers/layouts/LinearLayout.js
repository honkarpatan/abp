import { BaseView } from '../widgets/BaseView.js';
import { LinearSolver } from '../../solvers/LinearSolver.js';
import { cleanId, escapeAttr, getAttr, patchRootElement } from '../../utils/htmlUtils.js';

export class LinearLayout extends BaseView {
    constructor(resolver) {
        super(resolver);
        this.solver = new LinearSolver(resolver);
    }

    render(node, renderChildCallback, parentType) {
        return this.renderWithBounds(node, 360, 640, renderChildCallback, parentType);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes;
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const get = (name) => attr[name] || attr[`android:${name}`] || attr[`app:${name}`];

        const orientation = get('orientation') || 'horizontal';
        const isVert = orientation === 'vertical';

        // Respect explicit fixed dimensions on nested LinearLayout
        const ownWAttr = get('layout_width');
        const ownHAttr = get('layout_height');
        let resolvedW = width || 360;
        let resolvedH = height || 640;
        if (ownWAttr && ownWAttr !== 'match_parent' && ownWAttr !== 'wrap_content' && ownWAttr !== '0dp' && ownWAttr !== '0px' && ownWAttr !== '0') {
            const parsedW = this._parseVal(ownWAttr);
            if (parsedW > 0) resolvedW = parsedW;
        }
        if (ownHAttr && ownHAttr !== 'match_parent' && ownHAttr !== 'wrap_content' && ownHAttr !== '0dp' && ownHAttr !== '0px' && ownHAttr !== '0') {
            const parsedH = this._parseVal(ownHAttr);
            if (parsedH > 0) resolvedH = parsedH;
        }

        // Padding calculation (resolves @dimen/ cleanly)
        const p = getAttr(attr, 'padding');
        const pH = getAttr(attr, 'paddingHorizontal');
        const pV = getAttr(attr, 'paddingVertical');
        const pl = this._parseVal(getAttr(attr, 'paddingLeft') || getAttr(attr, 'paddingStart') || pH || p);
        const pr = this._parseVal(getAttr(attr, 'paddingRight') || getAttr(attr, 'paddingEnd') || pH || p);
        const pt = this._parseVal(getAttr(attr, 'paddingTop') || pV || p);
        const pb = this._parseVal(getAttr(attr, 'paddingBottom') || pV || p);

        const childAvailableW = Math.max(0, resolvedW - pl - pr);
        const childAvailableH = Math.max(0, resolvedH - pt - pb);
        
        // --- Gravity Handling ---
        const gravity = get('gravity') || '';
        let justify = 'flex-start'; // Main Axis alignment
        let align = 'flex-start';   // Cross Axis alignment

        const isTrueCenter = /\bcenter\b/.test(gravity); 
        const isCenterH = gravity.includes('center_horizontal');
        const isCenterV = gravity.includes('center_vertical');
        const isEnd = gravity.includes('end') || gravity.includes('right');
        const isBottom = gravity.includes('bottom');
        
        if (isVert) {
            if (isBottom) justify = 'flex-end';
            else if (isCenterV || isTrueCenter) justify = 'center';
            if (isEnd) align = 'flex-end';
            else if (isCenterH || isTrueCenter) align = 'center';
        } else {
            if (isEnd) justify = 'flex-end';
            else if (isCenterH || isTrueCenter) justify = 'center';
            if (isBottom) align = 'flex-end';
            else if (isCenterV || isTrueCenter) align = 'center';
        }

        // Baseline Alignment check
        const baselineAligned = get('baselineAligned') !== 'false';
        if (!isVert) {
            const hasGraphics = node.children.some(c => c.type.includes('CardView') || c.type.includes('ImageView') || c.type.includes('Layout'));
            if (baselineAligned && align === 'flex-start' && !hasGraphics) {
                align = 'baseline'; 
            }
        }

        let layoutStyle = `
            display: flex;
            flex-direction: ${isVert ? 'column' : 'row'};
            overflow: hidden;
            justify-content: ${justify};
            align-items: ${align};
        `;

        // --- Weight Sum & Per-Child Bound Pre-pass ---
        const isGone = (c) => (c.attributes?.['android:visibility'] || c.attributes?.visibility) === 'gone';
        let weightSumAttr = parseFloat(get('weightSum') || '0');
        let sumChildWeights = 0;
        let totalFixedMain = 0;

        const childMetrics = node.children.map((child) => {
            const cAttr = child.attributes || {};
            const cGet = (n) => cAttr[n] || cAttr[`android:${n}`] || cAttr[`app:${n}`];
            const mAll = cGet('layout_margin');
            const mH = cGet('layout_marginHorizontal');
            const mV = cGet('layout_marginVertical');
            const ml = this._parseVal(cGet('layout_marginStart') || cGet('layout_marginLeft') || mH || mAll);
            const mr = this._parseVal(cGet('layout_marginEnd') || cGet('layout_marginRight') || mH || mAll);
            const mt = this._parseVal(cGet('layout_marginTop') || mV || mAll);
            const mb = this._parseVal(cGet('layout_marginBottom') || mV || mAll);
            const weight = isGone(child) ? 0 : (parseFloat(cGet('layout_weight') || '0') || 0);
            const mainAttr = isVert ? cGet('layout_height') : cGet('layout_width');
            const crossAttr = isVert ? cGet('layout_width') : cGet('layout_height');
            const isZeroMain = mainAttr === '0dp' || mainAttr === '0px' || mainAttr === '0';
            const isFixedMain = mainAttr && mainAttr !== 'match_parent' && mainAttr !== 'wrap_content' && !isZeroMain;
            const fixedMainPx = isFixedMain ? this._parseVal(mainAttr) : 0;
            const isFixedCross = crossAttr && crossAttr !== 'match_parent' && crossAttr !== 'wrap_content' && crossAttr !== '0dp' && crossAttr !== '0px' && crossAttr !== '0';
            const fixedCrossPx = isFixedCross ? this._parseVal(crossAttr) : 0;

            if (!isGone(child)) {
                sumChildWeights += weight;
                totalFixedMain += (isVert ? mt + mb : ml + mr);
                if (weight === 0 && isFixedMain) totalFixedMain += fixedMainPx;
            }
            return { ml, mr, mt, mb, weight, isZeroMain, isFixedMain, fixedMainPx, isFixedCross, fixedCrossPx };
        });

        const totalWeight = weightSumAttr > 0 ? weightSumAttr : sumChildWeights;
        const availableMain = isVert ? childAvailableH : childAvailableW;
        const remainingMain = Math.max(0, availableMain - totalFixedMain);
        const hasUnweightedDynamicSibling = node.children.some((child, idx) => {
            if (isGone(child)) return false;
            const m = childMetrics[idx];
            return m.weight === 0 && !m.isFixedMain;
        });
        const canUseExactWeightCalc = totalWeight > 0 && !hasUnweightedDynamicSibling;

        const childrenHtmlArray = await Promise.all(node.children.map(async (child, idx) => {
            const m = childMetrics[idx];
            let nextW = Math.max(0, childAvailableW - m.ml - m.mr);
            let nextH = Math.max(0, childAvailableH - m.mt - m.mb);

            if (isVert) {
                if (m.isFixedCross) nextW = m.fixedCrossPx;
                if (m.weight > 0 && totalWeight > 0) {
                    nextH = Math.max(0, Math.floor((m.weight / totalWeight) * remainingMain));
                } else if (m.isFixedMain) {
                    nextH = m.fixedMainPx;
                }
            } else {
                if (m.isFixedCross) nextH = m.fixedCrossPx;
                if (m.weight > 0 && totalWeight > 0) {
                    nextW = Math.max(0, Math.floor((m.weight / totalWeight) * remainingMain));
                } else if (m.isFixedMain) {
                    nextW = m.fixedMainPx;
                }
            }

            let childHtml = await renderChildCallback(child, 'LinearLayout', nextW, nextH);
            let flexStyle = this.solver.getFlexStyle(child.attributes, orientation, gravity, totalWeight);
            if (canUseExactWeightCalc && !isGone(child) && m.weight > 0 && m.isZeroMain) {
                // Android weight distributes available space on border-box; CSS flexbox clamps flex-basis:0 to padding sum.
                const ratio = m.weight / totalWeight;
                const expr = totalFixedMain > 0
                    ? `calc((100% - ${totalFixedMain}px) * ${ratio})`
                    : `calc(100% * ${ratio})`;
                const mainProp = isVert ? 'height' : 'width';
                const minProp = isVert ? 'min-height' : 'min-width';
                flexStyle = `${flexStyle.replace(/flex:\s*[^;]+;\s*/gi, '')} box-sizing: border-box !important; flex: 0 0 ${expr} !important; ${mainProp}: ${expr} !important; ${minProp}: 0px !important;`;
            }
            const safetyStyle = `max-width: 100%;`;

            return patchRootElement(childHtml, { prependStyle: `${flexStyle} ${safetyStyle}` });
        }));

        // Optional android:divider + android:showDividers support
        const showDividers = getAttr(attr, 'showDividers') || '';
        let innerHtml = childrenHtmlArray.join('');
        if (showDividers && showDividers !== 'none' && showDividers.includes('middle') && childrenHtmlArray.length > 1) {
            const divColor = this.resolver.resolveColor(getAttr(attr, 'divider') || '#E0E0E0') || '#E0E0E0';
            const divStyle = isVert
                ? `width:100%; height:1px; background:${divColor}; flex-shrink:0;`
                : `width:1px; align-self:stretch; background:${divColor}; flex-shrink:0;`;
            innerHtml = childrenHtmlArray.join(`<div class="ll-divider" style="${divStyle}"></div>`);
        }

        // Preserve unused weight fraction when android:weightSum > sum(layout_weight)
        if (weightSumAttr > 0 && sumChildWeights > 0 && weightSumAttr > sumChildWeights) {
            const remWeight = weightSumAttr - sumChildWeights;
            if (canUseExactWeightCalc) {
                const ratio = remWeight / totalWeight;
                const expr = totalFixedMain > 0
                    ? `calc((100% - ${totalFixedMain}px) * ${ratio})`
                    : `calc(100% * ${ratio})`;
                const mainProp = isVert ? 'height' : 'width';
                innerHtml += `<div class="ll-weight-spacer" aria-hidden="true" style="flex: 0 0 ${expr} !important; ${mainProp}: ${expr} !important; min-width: 0; min-height: 0; pointer-events: none;"></div>`;
            } else {
                innerHtml += `<div class="ll-weight-spacer" aria-hidden="true" style="flex: ${remWeight} ${remWeight} 0px !important; min-width: 0; min-height: 0; pointer-events: none;"></div>`;
            }
        }

        const viewId = cleanId(getAttr(attr, 'id'));
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';

        return `
            <div ${idAttr} class="android-layout linear-layout" style="${baseStyle} ${layoutStyle}">
                ${innerHtml}
            </div>
        `;
    }

    _parseVal(val) {
        if (!val) return 0;
        return parseFloat(this.converter.parse(val, this.resolver)) || 0;
    }
}


