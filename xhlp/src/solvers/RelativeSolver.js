import { DensityConverter } from '../device/DensityConverter.js';
import { TextMeasurer } from '../text/TextMeasurer.js';
import { LogManager } from '../core/LogManager.js'; // 🔥 Added Logger

export class RelativeSolver {
    constructor(resolver = null) {
        this.resolver = resolver;
        this.converter = new DensityConverter(resolver);
        this.textMeasurer = new TextMeasurer(resolver);
        this.nodes = new Map();
        this.parentW = 0;
        this.parentH = 0;
        this.padding = { left: 0, top: 0, right: 0, bottom: 0 };
        this.TEXT_WIDTH_BIAS = 1.0; // Updated from 0.96
        
        // Android Logging Tag
        this.TAG = 'RelativeLayout';
        
        if (typeof document !== 'undefined') {
            this.canvas = document.createElement('canvas');
            this.ctx = this.canvas.getContext('2d');
        }
    }

    solve(children, parentW, parentH, padding, isWrapContentHeight = false) {
        this.parentW = parentW || 360;
        this.parentH = parentH || 640;
        this.padding = padding || { left: 0, top: 0, right: 0, bottom: 0 };
        this.nodes.clear();

        LogManager.v(this.TAG, `onMeasure: parent=[${this.parentW}, ${this.parentH}], children=${children.length}`);

        // 1. Measure & Register
        children.forEach(child => {
            const id = this._getId(child);
            const size = this._measureNode(child);
            const isGone = this._getAttr(child.attributes, 'visibility') === 'gone';
            
            const textSize = this._parsePx(this._getAttr(child.attributes, 'textSize') || '14sp');
            const baseline = this._estimateBaseline(child, textSize);

            // Check for Duplicate IDs (Android Lint)
            if (this.nodes.has(id)) {
                LogManager.e(this.TAG, `Duplicate id @+id/${id}, tag null, or parent id used with View.`);
            }

            this.nodes.set(id, {
                node: child,
                id: id,
                w: isGone ? 0 : size.w,
                h: isGone ? 0 : size.h,
                baseline: baseline,
                x: null, y: null,
                solvedX: false, solvedY: false,
                isGone: isGone,
                anchorLeft: false,
                anchorRight: false,
                anchorBottom: false,
                centerX: false,
                centerY: false,
                stretchX: false,
                stretchY: false,
                leftOffset: 0,
                rightOffset: 0,
                topOffset: 0,
                bottomOffset: 0,
                rightMargin: 0,
                // 🔥 Cycle Detection Flags
                isStackX: false,
                isStackY: false
            });
        });

        // 2. Calculate Positions (X)
        this.nodes.forEach(node => {
            try {
                if (!node.solvedX) this._solveX(node);
            } catch (e) {
                LogManager.e(this.TAG, `Error solving Horizontal layout for ${node.id}: ${e.message}`);
            }
        });

        // 3. Constrain 'match_parent' width
        this.nodes.forEach(node => {
            if (node.isGone) return;
            const attr = node.node.attributes;
            const widthMode = this._getAttr(attr, 'layout_width');
            
            if (widthMode === 'match_parent') {
                const margins = this._getMargins(attr); // 🔥 Updated to use centralized margin logic
                const availableSpace = this.parentW - this.padding.right - node.x - margins.right;
                if (node.w > availableSpace) {
                    node.w = Math.max(0, availableSpace);
                }
            }
        });

        // 4. Re-measure Height
        this.nodes.forEach(node => {
            const attr = node.node.attributes;
            const widthMode = this._getAttr(attr, 'layout_width');
            const wasClamped = widthMode === 'match_parent'; 

            if (!node.isGone && (widthMode === 'wrap_content' || wasClamped)) {
                const margins = this._getMargins(attr);
                const fullAvail = Math.max(0, this.parentW - this.padding.left - this.padding.right - margins.left - margins.right);
                const pRight = this.parentW - this.padding.right;
                const availableSpace = (node.centerX || node.anchorRight || node.stretchX)
                    ? (node.stretchX ? Math.max(0, this.parentW - node.leftOffset - node.rightOffset) : fullAvail)
                    : Math.max(0, pRight - node.x);
                
                if (node.w > availableSpace || wasClamped) {
                    const clampedWidth = Math.max(0, widthMode === 'wrap_content' ? availableSpace : node.w);
                    const newSize = this._measureNode(node.node, clampedWidth);
                    
                    node.w = clampedWidth; 
                    node.h = newSize.h;
                    const textSize = this._parsePx(this._getAttr(attr, 'textSize') || '14sp');
                    node.baseline = this._estimateBaseline(node.node, textSize);
                }
            }
        });

        // 5. Two-Pass Y Solving
        if (isWrapContentHeight) {
            this.nodes.forEach(node => {
                if (!this._isVerticalParentDependent(node)) {
                    this._solveY(node);
                }
            });

            let maxBottom = 0;
            // Pass 1: Check solved nodes
            this.nodes.forEach(node => {
                if (node.solvedY && !node.isGone) {
                    const margins = this._getMargins(node.node.attributes); // 🔥 Updated
                    const bottom = node.y + node.h + margins.bottom;
                    if (bottom > maxBottom) maxBottom = bottom;
                }
            });

            // Pass 2: Estimate dependent nodes
            this.nodes.forEach(node => {
                if (!node.isGone) {
                    const isDependent = this._isVerticalParentDependent(node);
                    if (isDependent) {
                        const margins = this._getMargins(node.node.attributes); // 🔥 Updated
                        // Estimate minimal space needed
                        const minContentBottom = this.padding.top + margins.top + node.h + margins.bottom;
                        if (minContentBottom > maxBottom) maxBottom = minContentBottom;
                    }
                }
            });

            if (maxBottom > 0) {
                this.parentH = maxBottom + this.padding.bottom;
            }
        }

        this.nodes.forEach(node => {
            // Reset dependent nodes for final solve if height changed
            if (this._isVerticalParentDependent(node)) node.solvedY = false;
            try {
                if (!node.solvedY) this._solveY(node);
            } catch (e) {
                LogManager.e(this.TAG, `Error solving Vertical layout for ${node.id}: ${e.message}`);
            }
        });

        // 6. Generate CSS
        const styles = new Map();
        this.nodes.forEach(node => {
            // Validation Check
            if (isNaN(node.x) || isNaN(node.y)) {
                LogManager.w(this.TAG, `View ${node.id} has invalid coordinates (NaN). Defaulting to (0,0).`);
                node.x = node.x || 0;
                node.y = node.y || 0;
            }

            const display = node.isGone ? 'none !important' : 'flex';
            const attr = node.node.attributes;
            const margins = this._getMargins(attr);
            const widthMode = this._getAttr(attr, 'layout_width');
            const heightMode = this._getAttr(attr, 'layout_height');
            const isWrapW = widthMode === 'wrap_content';
            const isWrapH = heightMode === 'wrap_content';
            const isMatchW = widthMode === 'match_parent' || widthMode === 'fill_parent';
            const isMatchH = heightMode === 'match_parent' || heightMode === 'fill_parent';

            // Horizontal CSS — real inset/margin-auto centering eliminates JS width estimation drift
            let cssLeft = `${node.x}px`;
            let cssRight = 'auto';
            let cssWidth = isWrapW ? 'max-content' : `${node.w}px`;
            let cssMaxWidth = 'none';

            if (node.centerX) {
                const availW = Math.max(0, this.parentW - node.leftOffset - node.rightOffset);
                cssLeft = `${node.leftOffset}px`;
                cssRight = `${node.rightOffset}px`;
                cssWidth = isWrapW ? 'max-content' : (isMatchW ? 'auto' : `${node.w}px`);
                cssMaxWidth = `${availW}px`;
            } else if (node.stretchX) {
                const availW = Math.max(0, this.parentW - node.leftOffset - node.rightOffset);
                cssLeft = `${node.leftOffset}px`;
                cssRight = `${node.rightOffset}px`;
                cssWidth = isWrapW ? 'max-content' : 'auto';
                cssMaxWidth = `${availW}px`;
            } else if (node.anchorRight) {
                cssLeft = 'auto';
                cssRight = `${node.rightOffset}px`;
                if (isWrapW) {
                    const availW = Math.max(0, this.parentW - this.padding.left - margins.left - node.rightOffset);
                    cssMaxWidth = `${availW}px`;
                }
            } else if (isWrapW) {
                const availW = Math.max(0, this.parentW - this.padding.right - node.x);
                cssMaxWidth = `${availW}px`;
            }

            // Vertical CSS — real inset/margin-auto centering & bottom anchoring eliminate vertical drift
            let cssTop = `${node.y}px`;
            let cssBottom = 'auto';
            let cssHeight = isWrapH ? 'max-content' : `${node.h}px`;
            let cssMaxHeight = 'none';

            if (node.centerY && !isWrapContentHeight) {
                const availH = Math.max(0, this.parentH - node.topOffset - node.bottomOffset);
                cssTop = `${node.topOffset}px`;
                cssBottom = `${node.bottomOffset}px`;
                cssHeight = isWrapH ? 'max-content' : (isMatchH ? 'auto' : `${node.h}px`);
                cssMaxHeight = `${availH}px`;
            } else if (node.stretchY) {
                cssTop = `${node.topOffset}px`;
                cssBottom = `${node.bottomOffset}px`;
                cssHeight = 'auto';
            } else if (node.anchorBottom && !isWrapContentHeight) {
                cssTop = 'auto';
                cssBottom = `${node.bottomOffset}px`;
                if (isWrapH) {
                    const availH = Math.max(0, this.parentH - this.padding.top - margins.top - node.bottomOffset);
                    cssMaxHeight = `${availH}px`;
                }
            }

            const mLeft = node.centerX ? 'auto' : '0px';
            const mRight = node.centerX ? 'auto' : '0px';
            const mTop = (node.centerY && !isWrapContentHeight) ? 'auto' : '0px';
            const mBottom = (node.centerY && !isWrapContentHeight) ? 'auto' : '0px';

            styles.set(node.id, {
                css: `
                    position: absolute !important;
                    left: ${cssLeft} !important;
                    right: ${cssRight} !important;
                    top: ${cssTop} !important;
                    bottom: ${cssBottom} !important;
                    width: ${cssWidth} !important;
                    max-width: ${cssMaxWidth} !important;
                    height: ${cssHeight} !important;
                    max-height: ${cssMaxHeight} !important;
                    margin-top: ${mTop} !important;
                    margin-right: ${mRight} !important;
                    margin-bottom: ${mBottom} !important;
                    margin-left: ${mLeft} !important;
                    display: ${display};
                `,
                x: node.x,
                y: node.y,
                width: node.w,
                height: node.h,
                centerX: node.centerX,
                centerY: node.centerY,
                anchorRight: node.anchorRight,
                anchorBottom: node.anchorBottom,
                margins,
            });
        });

        LogManager.v(this.TAG, `onLayout: Solved ${styles.size} views.`);
        return styles;
    }

    _isVerticalParentDependent(node) {
        const attr = node.node.attributes;
        return this._getBool(attr, 'layout_centerVertical') ||
              this._getBool(attr, 'layout_centerInParent') ||
              this._getBool(attr, 'layout_alignParentBottom');
    }

    _measureNode(node, fixedWidthConstraint = null) {
        const attr = node.attributes;
        const wAttr = this._getAttr(attr, 'layout_width');
        const hAttr = this._getAttr(attr, 'layout_height');
        
        let w = fixedWidthConstraint || 0;
        let h = 0;

        const p = this._parsePx(this._getAttr(attr, 'padding'));
        const pH = this._parsePx(this._getAttr(attr, 'paddingHorizontal'));
        const pV = this._parsePx(this._getAttr(attr, 'paddingVertical'));

        const pl = this._parsePx(this._getAttr(attr, 'paddingLeft') || this._getAttr(attr, 'paddingStart')) || pH || p;
        const pr = this._parsePx(this._getAttr(attr, 'paddingRight') || this._getAttr(attr, 'paddingEnd')) || pH || p;
        const pt = this._parsePx(this._getAttr(attr, 'paddingTop')) || pV || p;
        const pb = this._parsePx(this._getAttr(attr, 'paddingBottom')) || pV || p;

        // 🔥 FIX: Use _getMargins for proper margin support (horizontal/vertical)
        const margins = this._getMargins(attr);

        if (!fixedWidthConstraint) {
            if (wAttr === 'match_parent') {
                w = Math.max(0, this.parentW - (this.padding.left + this.padding.right) - margins.left - margins.right);
            } else if (wAttr && wAttr !== 'wrap_content') {
                w = this._parsePx(wAttr);
            }
        }
        
        if (hAttr === 'match_parent') {
            h = Math.max(0, this.parentH - (this.padding.top + this.padding.bottom) - margins.top - margins.bottom);
        } else if (hAttr && hAttr !== 'wrap_content') {
            h = this._parsePx(hAttr);
        }

        // --- MEASURE TEXT & BUTTONS ---
        const simpleLeafType = (node.type || '').split('.').pop();
        const isButton = simpleLeafType.includes('Button') && simpleLeafType !== 'ImageButton';
        if ((w === 0 || h === 0) && (simpleLeafType.includes('TextView') || isButton)) {
            let maxTextWidth = Number.MAX_SAFE_INTEGER;
            if (fixedWidthConstraint) maxTextWidth = fixedWidthConstraint;
            else if (wAttr === 'match_parent') maxTextWidth = w;
            else if (w > 0) maxTextWidth = w;

            const hasUserPadding = Boolean(
                this._getAttr(attr, 'padding') ||
                this._getAttr(attr, 'paddingHorizontal') ||
                this._getAttr(attr, 'paddingVertical') ||
                this._getAttr(attr, 'paddingLeft') || this._getAttr(attr, 'paddingStart') ||
                this._getAttr(attr, 'paddingRight') || this._getAttr(attr, 'paddingEnd') ||
                this._getAttr(attr, 'paddingTop') || this._getAttr(attr, 'paddingBottom')
            );
            const measureAttrs = isButton ? {
                ...attr,
                ...(hasUserPadding ? {} : { paddingHorizontal: '16dp', paddingVertical: '8dp' }),
                textAllCaps: this._getAttr(attr, 'textAllCaps') === 'false' ? 'false' : 'true',
                letterSpacing: this._getAttr(attr, 'letterSpacing') ?? (this._getAttr(attr, 'textAllCaps') === 'false' ? '0' : '0.06'),
                fontFamily: this._getAttr(attr, 'fontFamily') || 'sans-serif-medium',
            } : attr;

            const text = this._resolveText(node).replace(/\\n/g, '\n');
            const result = this.textMeasurer.measure(text, measureAttrs, maxTextWidth);

            const minWAttr = this._parsePx(this._getAttr(attr, 'minWidth'));
            const minHAttr = this._parsePx(this._getAttr(attr, 'minHeight'));

            if (w === 0) {
                const isFixedOrMatch = wAttr && wAttr !== 'wrap_content';
                const btnMinW = (isButton && !isFixedOrMatch) ? 64 : 0;
                w = Math.max(btnMinW, minWAttr, text ? Math.ceil(result.width) + 1 : (result.width || 0));
            }
            if (h === 0) {
                const btnMinH = isButton ? 36 : 0;
                const emptyTextH = !text && !isButton ? 0 : result.height;
                h = Math.max(btnMinH, minHAttr, emptyTextH);
            }
        }

        // --- MEASURE GROUPS (LinearLayout, RelativeLayout, etc) ---
        // Preserving this logic from the original file as it was missing in the simplified snippet
        if ((w === 0 || h === 0) && node.children && node.children.length > 0) {
            const type = (node.type || '').split('.').pop();
            const isGoneChild = (c) => this._getAttr(c.attributes, 'visibility') === 'gone';
            
            if (type.includes('RelativeLayout')) {
                const availableW = (w > 0) ? w : this.parentW;
                const innerW = Math.max(0, availableW - pl - pr);
                
                const simSolver = new this.constructor(this.resolver);
                simSolver.solve(node.children, innerW, Number.MAX_SAFE_INTEGER, {left:0, top:0, right:0, bottom:0});
                
                let maxBottom = 0; 
                let maxRight = 0;
                
                simSolver.nodes.forEach(n => {
                    if (!n.isGone) {
                        const childMargins = this._getMargins(n.node.attributes);
                        if (Number.isFinite(n.y) && n.y < 1000000) { 
                            const bottom = n.y + n.h + childMargins.bottom;
                            if (bottom > maxBottom) maxBottom = bottom;
                        }
                        if (Number.isFinite(n.x)) {
                            const right = n.x + n.w + childMargins.right;
                            if (right > maxRight) maxRight = right;
                        }
                    }
                });
                
                if (h === 0 && maxBottom > 0) h = pt + maxBottom + pb;
                if (w === 0 && maxRight > 0) w = pl + maxRight + pr;
            }
            else if (type.includes('LinearLayout') || type === 'TableLayout' || type === 'RadioGroup') {
                const defaultVert = type === 'TableLayout' || type === 'RadioGroup';
                const orientation = this._getAttr(node.attributes, 'orientation') || (defaultVert ? 'vertical' : 'horizontal');
                const isVert = orientation === 'vertical';
                let maxB = 0; let sumH = 0; let maxW = 0; let sumW = 0;
                
                node.children.forEach(c => {
                    if (isGoneChild(c)) return;
                    const size = this._measureNode(c);
                    const childMargins = this._getMargins(c.attributes);
                    const effectiveH = size.h + childMargins.top + childMargins.bottom;
                    const effectiveW = size.w + childMargins.left + childMargins.right;
                    sumH += effectiveH;
                    if (effectiveH > maxB) maxB = effectiveH;
                    sumW += effectiveW;
                    if (effectiveW > maxW) maxW = effectiveW;
                });
                
                if (h === 0) h = (isVert ? sumH : maxB) + pt + pb;
                if (w === 0) w = (isVert ? maxW : sumW) + pl + pr;
            }
            else if (type === 'TableRow') {
                let maxB = 0; let sumW = 0;
                node.children.forEach(c => {
                    if (isGoneChild(c)) return;
                    const size = this._measureNode(c);
                    const cm = this._getMargins(c.attributes);
                    maxB = Math.max(maxB, size.h + cm.top + cm.bottom);
                    sumW += size.w + cm.left + cm.right;
                });
                if (h === 0) h = maxB + pt + pb;
                if (w === 0) w = sumW + pl + pr;
            }
            else if (type === 'GridLayout') {
                const colCount = Math.max(1, parseInt(this._getAttr(attr, 'columnCount') || '1', 10));
                const gapPx = this._getAttr(attr, 'useDefaultMargins') === 'true' ? 8 : 0;
                const rowHeights = [];
                const colWidths = new Array(colCount).fill(0);
                let col = 0; let row = 0;
                node.children.forEach(c => {
                    if (isGoneChild(c)) return;
                    const size = this._measureNode(c);
                    const cm = this._getMargins(c.attributes);
                    const span = Math.max(1, parseInt(this._getAttr(c.attributes, 'layout_columnSpan') || '1', 10));
                    const rAttr = this._getAttr(c.attributes, 'layout_row');
                    const cAttr = this._getAttr(c.attributes, 'layout_column');
                    const r = rAttr !== null && rAttr !== undefined && rAttr !== '' ? Math.max(0, parseInt(rAttr, 10)) : row;
                    const cc = cAttr !== null && cAttr !== undefined && cAttr !== '' ? Math.max(0, parseInt(cAttr, 10)) : col;
                    const effH = size.h + cm.top + cm.bottom;
                    const effW = size.w + cm.left + cm.right;
                    rowHeights[r] = Math.max(rowHeights[r] || 0, effH);
                    if (cc < colCount) colWidths[cc] = Math.max(colWidths[cc], effW / span);
                    col = cc + span;
                    if (col >= colCount) { col = 0; row = r + 1; }
                });
                const totalRowH = rowHeights.reduce((a, b) => a + (b || 0), 0) + gapPx * Math.max(0, rowHeights.filter(Boolean).length - 1);
                const totalColW = colWidths.reduce((a, b) => a + b, 0) + gapPx * Math.max(0, colCount - 1);
                if (h === 0) h = totalRowH + pt + pb;
                if (w === 0) w = totalColW + pl + pr;
            }
            else if (type === 'ConstraintLayout') {
                // Use node object keys + explicit ID map so anonymous children never suffer random-ID mismatches
                const idToNode = new Map();
                const childSizeMap = new Map();
                const childTopMap = new Map();
                node.children.forEach(c => {
                    if (isGoneChild(c)) return;
                    const rawId = c.attributes?.id || c.attributes?.['android:id'];
                    if (rawId) idToNode.set(rawId.replace(/@\+?id\//, '').trim(), c);
                    childSizeMap.set(c, this._measureNode(c));
                });
                const getTop = (c, depth = 0) => {
                    if (depth > 10) return 0;
                    if (childTopMap.has(c)) return childTopMap.get(c);
                    const ca = c.attributes || {};
                    const cm = this._getMargins(ca);
                    const topToBot = this._getRef(ca, 'layout_constraintTop_toBottomOf');
                    const topToTop = this._getRef(ca, 'layout_constraintTop_toTopOf');
                    let y = cm.top;
                    if (topToBot && topToBot !== 'parent') {
                        const anchor = idToNode.get(topToBot.trim());
                        if (anchor && !isGoneChild(anchor)) {
                            y = getTop(anchor, depth + 1) + (childSizeMap.get(anchor)?.h || 0) + cm.top;
                        }
                    } else if (topToTop && topToTop !== 'parent') {
                        const anchor = idToNode.get(topToTop.trim());
                        if (anchor && !isGoneChild(anchor)) {
                            y = getTop(anchor, depth + 1) + cm.top;
                        }
                    }
                    childTopMap.set(c, y);
                    return y;
                };
                let maxB = 0; let maxW = 0;
                node.children.forEach(c => {
                    if (isGoneChild(c)) return;
                    const sz = childSizeMap.get(c) || { w: 0, h: 0 };
                    const cm = this._getMargins(c.attributes);
                    const bottom = getTop(c) + sz.h + cm.bottom;
                    if (bottom > maxB) maxB = bottom;
                    maxW = Math.max(maxW, sz.w + cm.left + cm.right);
                });
                if (h === 0) h = maxB + pt + pb;
                if (w === 0) w = maxW + pl + pr;
            }
            else if (type === 'FrameLayout' || type === 'CardView' || type === 'MaterialCardView') {
                const cp = this._parsePx(attr['app:contentPadding'] || attr.contentPadding);
                const cpl = this._parsePx(attr['app:contentPaddingLeft'] || attr['app:contentPaddingStart'] || attr.contentPaddingLeft) || cp || pl;
                const cpr = this._parsePx(attr['app:contentPaddingRight'] || attr['app:contentPaddingEnd'] || attr.contentPaddingRight) || cp || pr;
                const cpt = this._parsePx(attr['app:contentPaddingTop'] || attr.contentPaddingTop) || cp || pt;
                const cpb = this._parsePx(attr['app:contentPaddingBottom'] || attr.contentPaddingBottom) || cp || pb;
                let maxB = 0; let maxW = 0;
                node.children.forEach(c => {
                    if (isGoneChild(c)) return;
                    const sz = this._measureNode(c);
                    const cm = this._getMargins(c.attributes);
                    maxB = Math.max(maxB, sz.h + cm.top + cm.bottom);
                    maxW = Math.max(maxW, sz.w + cm.left + cm.right);
                });
                if (h === 0) h = maxB + cpt + cpb;
                if (w === 0) w = maxW + cpl + cpr;
            }
        }

        if (w === 0) w = 50; 
        if (h === 0) h = 50;
        return { w, h };
    }

    _resolveText(node) {
        const raw = this._getAttr(node.attributes, 'text') || '';
        return (this.resolver && raw) ? this.resolver.resolveString(raw) : raw;
    }

    _solveX(node) {
        if (node.solvedX) return node.x;

        // Circular Dependency Detection
        if (node.isStackX) {
            LogManager.w(this.TAG, `[Lint] Circular dependency detected (Horizontal) for view: ${node.id}. Anchoring to parent start.`);
            const margins = this._getMargins(node.node.attributes);
            node.x = this.padding.left + margins.left;
            node.isStackX = false;
            node.solvedX = true;
            return node.x;
        }
        node.isStackX = true;

        const attr = node.node.attributes;
        const availableWidth = (this.parentW - this.padding.right) - this.padding.left;
        
        let x = this.padding.left; 
        
        // 🔥 Updated: Use centralized margins
        const margins = this._getMargins(attr);
        const ml = margins.left;
        const mr = margins.right;

        const toRightOf = this._getRef(attr, 'layout_toRightOf') || this._getRef(attr, 'layout_toEndOf');
        const toLeftOf = this._getRef(attr, 'layout_toLeftOf') || this._getRef(attr, 'layout_toStartOf');
        const alignLeft = this._getRef(attr, 'layout_alignLeft') || this._getRef(attr, 'layout_alignStart');
        const alignRight = this._getRef(attr, 'layout_alignRight') || this._getRef(attr, 'layout_alignEnd');
        const centerH = this._getBool(attr, 'layout_centerHorizontal');
        const centerInParent = this._getBool(attr, 'layout_centerInParent');
        const alignParentRight = this._getBool(attr, 'layout_alignParentRight') || this._getBool(attr, 'layout_alignParentEnd');
        const alignParentLeft = this._getBool(attr, 'layout_alignParentLeft') || this._getBool(attr, 'layout_alignParentStart');

        node.anchorLeft = false;
        node.anchorRight = false;
        node.centerX = false;
        node.stretchX = false;
        node.leftOffset = this.padding.left + ml;
        node.rightOffset = this.padding.right + mr;

        const hasLeftRule = Boolean(alignLeft || toRightOf || alignParentLeft);
        const hasRightRule = Boolean(alignRight || toLeftOf || alignParentRight);

        if (alignParentLeft && alignParentRight && !alignLeft && !alignRight && !toRightOf && !toLeftOf) {
            x = this.padding.left + ml;
            node.stretchX = true;
            node.w = Math.max(0, availableWidth - ml - mr);
        }
        else if (hasLeftRule && hasRightRule) {
            let leftX = this.padding.left + ml;
            if (alignLeft) {
                const anchor = this._getNode(alignLeft);
                if (anchor) leftX = (anchor.solvedX ? anchor.x : this._solveX(anchor)) + ml;
            } else if (toRightOf) {
                const anchor = this._getNode(toRightOf);
                if (anchor) leftX = (anchor.solvedX ? anchor.x : this._solveX(anchor)) + anchor.w + ml;
            }
            let rightEdge = this.parentW - this.padding.right - mr;
            if (alignRight) {
                const anchor = this._getNode(alignRight);
                if (anchor) rightEdge = (anchor.solvedX ? anchor.x : this._solveX(anchor)) + anchor.w - mr;
            } else if (toLeftOf) {
                const anchor = this._getNode(toLeftOf);
                if (anchor) rightEdge = (anchor.solvedX ? anchor.x : this._solveX(anchor)) - mr;
            }
            x = leftX;
            node.leftOffset = leftX;
            node.rightOffset = Math.max(0, this.parentW - rightEdge);
            node.stretchX = true;
            node.w = Math.max(0, rightEdge - leftX);
        }
        else if (alignLeft) {
            const anchor = this._getNode(alignLeft);
            if(anchor) x = (anchor.solvedX ? anchor.x : this._solveX(anchor)) + ml;
            else x = this.padding.left + ml;
            node.anchorLeft = true;
        }
        else if (alignRight) {
            const anchor = this._getNode(alignRight);
            if(anchor) {
                const ax = anchor.solvedX ? anchor.x : this._solveX(anchor);
                x = ax + anchor.w - node.w - mr;
                node.anchorRight = true;
                node.rightOffset = Math.max(0, this.parentW - (ax + anchor.w - mr));
                node.rightMargin = mr;
            } else {
                x = (this.parentW - this.padding.right) - node.w - mr;
                node.anchorRight = true;
                node.rightOffset = this.padding.right + mr;
                node.rightMargin = mr;
            }
        }
        else if (toRightOf) {
            const anchor = this._getNode(toRightOf);
            if(anchor) {
                const anchorX = anchor.solvedX ? anchor.x : this._solveX(anchor);
                x = anchorX + anchor.w + ml;
            }
            else x = this.padding.left + ml;
            node.anchorLeft = true;
        }
        else if (toLeftOf) {
            const anchor = this._getNode(toLeftOf);
            if(anchor) {
                const ax = anchor.solvedX ? anchor.x : this._solveX(anchor);
                x = ax - node.w - mr;
                node.anchorRight = true;
                node.rightOffset = Math.max(0, this.parentW - (ax - mr));
                node.rightMargin = mr;
            } else {
                x = (this.parentW - this.padding.right) - node.w - mr;
                node.anchorRight = true;
                node.rightOffset = this.padding.right + mr;
                node.rightMargin = mr;
            }
        }
        else if (alignParentRight) {
            x = (this.parentW - this.padding.right) - node.w - mr;
            node.anchorRight = true;
            node.rightOffset = this.padding.right + mr;
            node.rightMargin = mr;
        }
        else if (alignParentLeft) {
            x = this.padding.left + ml;
            node.anchorLeft = true;
        }
        else if (centerH || centerInParent) {
            node.centerX = true;
            node.leftOffset = this.padding.left + ml;
            node.rightOffset = this.padding.right + mr;
            const innerAvail = availableWidth - ml - mr;
            x = node.leftOffset + (innerAvail - node.w) / 2;
        }
        else {
            x = this.padding.left + ml;
        }
        node.x = x;
        node.isStackX = false; // Reset Stack
        node.solvedX = true;
        return x;
    }

    _solveY(node) {
        if (node.solvedY) return node.y;

        // Circular Dependency Detection
        if (node.isStackY) {
            LogManager.w(this.TAG, `[Lint] Circular dependency detected (Vertical) for view: ${node.id}. Anchoring to parent top.`);
            const margins = this._getMargins(node.node.attributes);
            node.y = this.padding.top + margins.top;
            node.isStackY = false;
            node.solvedY = true;
            return node.y;
        }
        node.isStackY = true;

        const attr = node.node.attributes;
        const hAttr = this._getAttr(attr, 'layout_height');
        
        // 🔥 Updated: Use centralized margins
        const margins = this._getMargins(attr);
        const mt = margins.top;
        const mb = margins.bottom;

        const below = this._getRef(attr, 'layout_below');
        const above = this._getRef(attr, 'layout_above');
        const alignTop = this._getRef(attr, 'layout_alignTop');
        const alignBottom = this._getRef(attr, 'layout_alignBottom');
        const alignBaseline = this._getRef(attr, 'layout_alignBaseline');
        
        const parentTop = this._getBool(attr, 'layout_alignParentTop');
        const parentBottom = this._getBool(attr, 'layout_alignParentBottom');
        const centerV = this._getBool(attr, 'layout_centerVertical');
        const centerInParent = this._getBool(attr, 'layout_centerInParent');

        node.anchorBottom = false;
        node.centerY = false;
        node.stretchY = false;
        node.topOffset = this.padding.top + mt;
        node.bottomOffset = this.padding.bottom + mb;

        let topY = null;
        let bottomY = null;

        if (below) {
            const anchor = this._getNode(below);
            if (anchor) topY = (anchor.solvedY ? anchor.y : this._solveY(anchor)) + anchor.h + mt;
        } else if (alignTop) {
            const anchor = this._getNode(alignTop);
            if (anchor) topY = (anchor.solvedY ? anchor.y : this._solveY(anchor)) + mt;
        } else if (parentTop) {
            topY = this.padding.top + mt;
        }

        if (above) {
            const anchor = this._getNode(above);
            if (anchor) bottomY = (anchor.solvedY ? anchor.y : this._solveY(anchor)) - mb;
        } else if (alignBottom) {
            const anchor = this._getNode(alignBottom);
            if (anchor) bottomY = (anchor.solvedY ? anchor.y : this._solveY(anchor)) + anchor.h - mb;
        } else if (parentBottom) {
            bottomY = this.parentH - this.padding.bottom - mb;
        }

        if (hAttr === 'match_parent' && topY !== null && bottomY !== null) {
            node.y = topY;
            node.h = Math.max(0, bottomY - topY);
            node.topOffset = topY;
            node.bottomOffset = Math.max(0, this.parentH - bottomY);
            node.stretchY = true;
            node.isStackY = false;
            node.solvedY = true;
            return node.y;
        }

        if (topY !== null) {
            node.y = topY;
            node.isStackY = false;
            node.solvedY = true;
            return node.y;
        }
        
        if (bottomY !== null) {
            node.y = bottomY - node.h;
            node.anchorBottom = true;
            node.bottomOffset = Math.max(0, this.parentH - bottomY);
            node.isStackY = false;
            node.solvedY = true;
            return node.y;
        }

        if (alignBaseline) {
            const anchor = this._getNode(alignBaseline);
            if (anchor) {
                const anchorY = anchor.solvedY ? anchor.y : this._solveY(anchor);
                const anchorBaseline = anchor.baseline !== undefined ? anchor.baseline : this._estimateBaseline(anchor.node, 14);
                const myBaseline = node.baseline !== undefined ? node.baseline : this._estimateBaseline(node.node, 14);
                node.y = (anchorY + anchorBaseline) - myBaseline;
                node.isStackY = false;
                node.solvedY = true;
                return node.y;
            }
        }

        if (centerV || centerInParent) {
            const pTop = this.padding.top;
            const pBottom = this.parentH - this.padding.bottom;
            node.centerY = true;
            node.topOffset = pTop + mt;
            node.bottomOffset = this.padding.bottom + mb;
            const innerAvail = (pBottom - pTop) - mt - mb;
            node.y = node.topOffset + (innerAvail - node.h) / 2;
            node.isStackY = false;
            node.solvedY = true;
            return node.y;
        }

        node.y = this.padding.top + mt;
        node.isStackY = false;
        node.solvedY = true;
        return node.y;
    }

    _estimateBaseline(node, textSize = 14) {
        const attr = node.attributes || {};
        const p = this._parsePx(this._getAttr(attr, 'padding'));
        const pV = this._parsePx(this._getAttr(attr, 'paddingVertical'));
        const pt = this._parsePx(this._getAttr(attr, 'paddingTop')) || pV || p;
        return pt + (textSize * 0.8);
    }

    _getMargins(attr) {
        const visibility = this._getAttr(attr, 'visibility');
        if (visibility === 'gone') return { left: 0, right: 0, top: 0, bottom: 0 };
        
        // 🔥 FIX: Margin Horizontal/Vertical Support (Added)
        const mAll = this._parsePx(this._getAttr(attr, 'layout_margin'));
        const mHoriz = this._parsePx(this._getAttr(attr, 'layout_marginHorizontal'));
        const mVert = this._parsePx(this._getAttr(attr, 'layout_marginVertical'));

        const ml = this._parsePx(this._getAttr(attr, 'layout_marginStart') || this._getAttr(attr, 'layout_marginLeft')) || mHoriz || mAll;
        const mr = this._parsePx(this._getAttr(attr, 'layout_marginEnd') || this._getAttr(attr, 'layout_marginRight')) || mHoriz || mAll;
        const mt = this._parsePx(this._getAttr(attr, 'layout_marginTop')) || mVert || mAll;
        const mb = this._parsePx(this._getAttr(attr, 'layout_marginBottom')) || mVert || mAll;
        
        return { left: ml, right: mr, top: mt, bottom: mb };
    }

    _getNode(id) { 
        const node = this.nodes.get(id);
        if (!node) {
            // Android Studio Warning Style
            LogManager.w(this.TAG, `No id found for view reference: @id/${id}. Make sure the ID is correct and the view exists in this RelativeLayout.`);
        }
        return node; 
    }
    _getId(node) {
        const raw = node.attributes.id || node.attributes['android:id'];
        return raw ? raw.replace(/@\+?id\//, '') : `__rel_unknown_${Math.random()}`;
    }
    _getAttr(attr, name) {
        if (!attr) return null;
        return attr[name] || attr[`android:${name}`] || attr[`app:${name}`];
    }
    _getBool(attr, name) { const val = this._getAttr(attr, name); return val === 'true'; }
    _getRef(attr, name) { const val = this._getAttr(attr, name); return val ? val.replace(/@\+?id\//, '') : null; }
    _parsePx(val) {
        if (!val) return 0;
        return parseFloat(this.converter.parse(val, this.resolver)) || 0;
    }
}