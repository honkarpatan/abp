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
                // Android LinearLayout always adds non-zero measured/fixed basis before distributing delta (positive OR negative).
                if (isFixedMain) totalFixedMain += fixedMainPx;
            }
            const baseMainPx = isFixedMain ? fixedMainPx : 0;
            return { ml, mr, mt, mb, weight, isZeroMain, isFixedMain, fixedMainPx, baseMainPx, isFixedCross, fixedCrossPx };
        });

        const totalWeight = weightSumAttr > 0 ? weightSumAttr : sumChildWeights;
        const availableMain = isVert ? childAvailableH : childAvailableW;
        // Delta CAN be negative (e.g. 360dp of children inside 300dp parent -> -60dp redistributed by weight).
        const deltaMain = availableMain - totalFixedMain;
        const hasUnweightedDynamicSibling = node.children.some((child, idx) => {
            if (isGone(child)) return false;
            const m = childMetrics[idx];
            return m.weight === 0 && !m.isFixedMain;
        });
        const canUseExactWeightCalc = totalWeight > 0 && !hasUnweightedDynamicSibling;

        const isHorizWrapH = !isVert && (ownHAttr === 'wrap_content' || !ownHAttr);
        const computeChildNextBounds = (idx, overrideH = null) => {
            const m = childMetrics[idx];
            let nextW = Math.max(0, childAvailableW - m.ml - m.mr);
            let nextH = overrideH !== null ? Math.max(0, overrideH - m.mt - m.mb) : Math.max(0, childAvailableH - m.mt - m.mb);
            if (isVert) {
                if (m.isFixedCross) nextW = m.fixedCrossPx;
                if (m.weight > 0 && totalWeight > 0) {
                    const share = (m.weight / totalWeight) * deltaMain;
                    nextH = Math.max(0, Math.round(m.baseMainPx + share));
                } else if (m.isFixedMain) {
                    nextH = m.fixedMainPx;
                }
            } else {
                if (m.isFixedCross) nextH = m.fixedCrossPx;
                if (m.weight > 0 && totalWeight > 0) {
                    const share = (m.weight / totalWeight) * deltaMain;
                    nextW = Math.max(0, Math.round(m.baseMainPx + share));
                } else if (m.isFixedMain) {
                    nextW = m.fixedMainPx;
                }
            }
            return { nextW, nextH };
        };

        const buildChildHtml = (child, idx, childHtml, resolvedMatchH = null) => {
            const m = childMetrics[idx];
            let flexStyle = this.solver.getFlexStyle(child.attributes, orientation, gravity, totalWeight);
            if (canUseExactWeightCalc && !isGone(child) && m.weight > 0 && (m.isZeroMain || m.isFixedMain)) {
                const ratio = m.weight / totalWeight;
                const mainProp = isVert ? 'height' : 'width';
                const minProp = isVert ? 'min-height' : 'min-width';
                const maxProp = isVert ? 'max-height' : 'max-width';
                const computedPx = m.baseMainPx + deltaMain * ratio;
                let expr;
                if (computedPx <= 0) {
                    expr = '0px';
                } else {
                    const deltaExpr = totalFixedMain > 0 ? `(100% - ${totalFixedMain}px)` : '100%';
                    expr = m.baseMainPx > 0
                        ? `calc(${m.baseMainPx}px + ${deltaExpr} * ${ratio})`
                        : `calc(${deltaExpr} * ${ratio})`;
                }
                const stripRe = isVert
                    ? /(?:flex|height|min-height|max-height)\s*:[^;]+;\s*/gi
                    : /(?:flex|width|min-width|max-width)\s*:[^;]+;\s*/gi;
                flexStyle = `${flexStyle.replace(stripRe, '')} box-sizing: border-box !important; flex: 0 0 ${expr} !important; ${mainProp}: ${expr} !important; ${minProp}: 0px !important; ${maxProp}: none !important;`;
            }
            if (resolvedMatchH !== null) {
                flexStyle = flexStyle.replace(/height\s*:[^;]+;\s*/gi, '');
                flexStyle += ` height: ${resolvedMatchH}px !important; min-height: ${resolvedMatchH}px !important; align-self: stretch !important;`;
            }
            const safetyStyle = isVert ? '' : 'max-width: 100%;';
            return patchRootElement(childHtml, { prependStyle: `${flexStyle} ${safetyStyle}` });
        };

        const extractRenderedHeightPx = (html) => {
            const sm = String(html || '').match(/^\s*<[a-zA-Z][\w-]*[^>]*?\sstyle="([^"]*)"/);
            if (!sm) return 0;
            const styleStr = sm[1];
            const hm = styleStr.match(/(?:^|;|\s)height\s*:\s*([\d.]+)px/i);
            if (hm) return parseFloat(hm[1]) || 0;
            const mhm = styleStr.match(/(?:^|;|\s)min-height\s*:\s*([\d.]+)px/i);
            if (mhm) return parseFloat(mhm[1]) || 0;
            return 0;
        };

        const childrenHtmlArray = new Array(node.children.length);
        const matchParentHIndices = [];

        if (isHorizWrapH) {
            // Pass 1: measure non-match_parent-height children first with their final horizontal width
            let maxRowH = 0;
            await Promise.all(node.children.map(async (child, idx) => {
                if (isGone(child)) {
                    childrenHtmlArray[idx] = buildChildHtml(child, idx, await renderChildCallback(child, 'LinearLayout', 0, 0));
                    return;
                }
                const cHAttr = child.attributes?.['android:layout_height'] || child.attributes?.layout_height;
                if (cHAttr === 'match_parent' || cHAttr === 'fill_parent') {
                    matchParentHIndices.push(idx);
                    return;
                }
                const { nextW, nextH } = computeChildNextBounds(idx);
                const rawHtml = await renderChildCallback(child, 'LinearLayout', nextW, nextH);
                const m = childMetrics[idx];
                const measuredH = m.isFixedCross ? m.fixedCrossPx : extractRenderedHeightPx(rawHtml);
                const totalH = measuredH + m.mt + m.mb;
                if (totalH > maxRowH) maxRowH = totalH;
                childrenHtmlArray[idx] = buildChildHtml(child, idx, rawHtml);
            }));

            // Pass 2: re-render match_parent-height children using the resolved sibling row height
            if (matchParentHIndices.length > 0) {
                await Promise.all(matchParentHIndices.map(async (idx) => {
                    const child = node.children[idx];
                    const m = childMetrics[idx];
                    const { nextW } = computeChildNextBounds(idx, maxRowH > 0 ? maxRowH : null);
                    const targetH = maxRowH > 0 ? Math.max(0, Math.round(maxRowH - m.mt - m.mb)) : null;
                    const rawHtml = await renderChildCallback(child, 'LinearLayout', nextW, targetH !== null ? targetH : childAvailableH);
                    childrenHtmlArray[idx] = buildChildHtml(child, idx, rawHtml, targetH);
                }));
            }
            if (maxRowH > 0) {
                layoutStyle += ` min-height: ${Math.ceil(maxRowH + pt + pb)}px;`;
            }
        } else {
            await Promise.all(node.children.map(async (child, idx) => {
                const { nextW, nextH } = computeChildNextBounds(idx);
                const childHtml = await renderChildCallback(child, 'LinearLayout', nextW, nextH);
                childrenHtmlArray[idx] = buildChildHtml(child, idx, childHtml);
            }));
        }

        // Optional android:divider + android:showDividers support (beginning | middle | end)
        const showDividers = getAttr(attr, 'showDividers') || '';
        const divTokens = new Set(showDividers.split('|').map((t) => t.trim()).filter(Boolean));
        let innerHtml = childrenHtmlArray.join('');
        if (showDividers && !divTokens.has('none') && childrenHtmlArray.length > 0) {
            const divColor = this.resolver.resolveColor(getAttr(attr, 'divider') || '#E0E0E0') || '#E0E0E0';
            const divStyle = isVert
                ? `width:100%; height:1px; background:${divColor}; flex-shrink:0;`
                : `width:1px; align-self:stretch; background:${divColor}; flex-shrink:0;`;
            const divEl = `<div class="ll-divider" style="${divStyle}"></div>`;
            if (divTokens.has('middle') && childrenHtmlArray.length > 1) innerHtml = childrenHtmlArray.join(divEl);
            if (divTokens.has('beginning')) innerHtml = divEl + innerHtml;
            if (divTokens.has('end')) innerHtml = innerHtml + divEl;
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


