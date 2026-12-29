// c2
import { TextMeasurer } from '../../text/TextMeasurer.js';
import { LogManager } from '../../core/LogManager.js'; 

export class DimensionEstimator {
    constructor(solver) {
        this.solver = solver;
        this.helper = solver.helper;
        this.measurer = new TextMeasurer(solver.resolver);
        this.TAG = 'DimensionEstimator';
    }

    _getMergedAttrs(node) {
        const raw = node.attributes || {};
        const merged = {};
        const ta = raw['android:textAppearance'] || raw.textAppearance;
        if (ta && this.solver.resolver?.themeResolver) {
            Object.assign(merged, this.solver.resolver.themeResolver.resolveStyleHierarchy(ta));
        }
        if (raw.style && this.solver.resolver?.themeResolver) {
            Object.assign(merged, this.solver.resolver.themeResolver.resolveStyleHierarchy(raw.style));
        }
        Object.assign(merged, raw);
        return merged;
    }

    estimateAll(children) {
        LogManager.v(this.TAG, `Creating measurement estimates for ${children.length} views...`);

        children.forEach((node, index) => {
            const id = this.helper.getId(node);
            const state = this.solver.nodeMap.get(id);
            
            if (!state) {
                LogManager.w(this.TAG, `View #${index} (id: ${id}) has no state in Solver. Skipping.`);
                return;
            }
            
            if (state.isGuideline) {
                // Guidelines don't have dimension
                return;
            }

            // 1. Estimate Width (Clamp with maxWidth)
            state.w = this.estimateWidth(node);
            
            // 2. Estimate Height (Dynamic based on Text Size)
            state.h = this.estimateHeight(node, state.w); 
            
            // 3. Estimate Baseline (Robust logic for alignment)
            state.baseline = this.estimateBaseline(node, state.h);

            // 🔍 Android Studio Style Measurement Log
            LogManager.v(this.TAG, `MEASURE: ${id} => [${state.w} x ${state.h}], baseline=${state.baseline}`);

            if (state.w === 0 && state.h === 0 && this.helper.getAttr(node.attributes, 'visibility') !== 'gone') {
                LogManager.w(this.TAG, `[Lint] View ${id} has 0x0 dimensions but is not GONE. It may not be visible.`);
            }
        });
    }

    estimateBaseline(node, containerH) {
        const type = node.type.split('.').pop();
        const attr = node.attributes;
        const id = this.helper.getId(node);
        
        // Logic 1: Text-based Views
        if (type === 'TextView' || type.includes('Button') || type.includes('EditText') || type.includes('RadioButton') || type.includes('CheckBox') || type === 'Chip') {
            const merged = this._getMergedAttrs(node);
            const textSize = this.helper.parsePx(this.helper.getAttr(merged, 'textSize')) || 14;
            const p = this.helper.parsePx(this.helper.getAttr(merged, 'padding')) || 0;
            const pV = this.helper.parsePx(this.helper.getAttr(merged, 'paddingVertical')) || 0;
            const pt = this.helper.parsePx(this.helper.getAttr(merged, 'paddingTop')) || pV || p;

            const gravity = this.helper.getAttr(attr, 'gravity') || '';
            const isButton = type.includes('Button');
            const isCenterVertical = gravity.includes('center') || gravity.includes('center_vertical') || isButton;
            const includeFontPadding = this.helper.getAttr(merged, 'includeFontPadding') !== 'false';
            const fontPadOffset = includeFontPadding ? (textSize * 0.08) : 0;
            
            let baseline;
            if (isCenterVertical) {
                const ascent = textSize * 0.75; 
                baseline = (containerH / 2) + (ascent / 2); 
            } else {
                baseline = pt + (textSize * 0.75) + fontPadOffset;
            }
            return baseline;
        }
        
        // Logic 2: Containers
        if (['ConstraintLayout', 'LinearLayout', 'FrameLayout', 'RelativeLayout'].includes(type)) {
            if (node.children && node.children.length > 0) {
                const pt = this.helper.parsePx(this.helper.getAttr(attr, 'paddingTop')) || 
                          this.helper.parsePx(this.helper.getAttr(attr, 'paddingVertical')) || 
                          this.helper.parsePx(this.helper.getAttr(attr, 'padding')) || 0;

                for (let child of node.children) {
                    if (child === node) continue;
                    if (this.helper.getAttr(child.attributes, 'visibility') === 'gone') continue;

                    const childAttr = child.attributes;
                    const mt = this.helper.parsePx(this.helper.getAttr(childAttr, 'layout_marginTop')) || 0;
                    const childH = this.estimateHeight(child, 0); 
                     
                    let childBase = this.estimateBaseline(child, childH);
                    if (childBase === undefined) childBase = childH; 

                    const topToTop = this.helper.getAttr(childAttr, 'layout_constraintTop_toTopOf');
                    const bottomToBottom = this.helper.getAttr(childAttr, 'layout_constraintBottom_toBottomOf');
                    const layoutGravity = this.helper.getAttr(childAttr, 'layout_gravity') || '';
                    const isLinearCenter = layoutGravity.includes('center') || layoutGravity.includes('center_vertical');

                    if ((topToTop === 'parent' && bottomToBottom === 'parent') || isLinearCenter) {
                        const childY = (containerH - childH) / 2;
                        LogManager.v(this.TAG, `Baseline for container ${id} determined by centered child.`);
                        return childY + childBase;
                    } else {
                        return pt + mt + childBase;
                    }
                }
            }
        }
        return containerH;
    }

    estimateWidth(node) {
        const type = node.type.split('.').pop();
        const id = this.helper.getId(node);
        
        if (type === 'Group' || type === 'Barrier' || type === 'Guideline' || type === 'Layer') return 0;

        const attr = node.attributes;
        if (this.helper.getAttr(attr, 'visibility') === 'gone') return 0;

        let measuredW = 100;

        // Container Width Logic
        const containerTypes = [
            'LinearLayout', 'ConstraintLayout', 'RelativeLayout', 'FrameLayout', 'CardView', 'MaterialCardView',
            'ViewGroup', 'HorizontalScrollView', 'ScrollView', 'NestedScrollView', 'GridLayout',
            'CoordinatorLayout', 'AppBarLayout', 'CollapsingToolbarLayout', 'DrawerLayout', 'NavigationView',
            'TextInputLayout', 'RadioGroup', 'ChipGroup', 'TableLayout', 'TableRow', 'SwipeRefreshLayout'
        ];
        if (containerTypes.includes(type)) {
            if (node.children) {
                let totalW = 0;
                let maxW = 0;
                const defaultVert = type === 'RadioGroup' || type === 'AppBarLayout' || type === 'TableLayout';
                const orient = this.helper.getAttr(attr, 'orientation') || (defaultVert ? 'vertical' : 'horizontal');
                const isVertical = orient === 'vertical';
                let isConstraintHorizontal = false;
                if (type === 'ConstraintLayout') {
                    isConstraintHorizontal = node.children.some(child => 
                        this.helper.getAttr(child.attributes, 'layout_constraintStart_toEndOf') || 
                        this.helper.getAttr(child.attributes, 'layout_constraintEnd_toStartOf') ||
                        this.helper.getAttr(child.attributes, 'layout_constraintLeft_toRightOf') ||
                        this.helper.getAttr(child.attributes, 'layout_constraintRight_toLeftOf')
                    );
                }

                const isStack = ((type === 'LinearLayout' || type === 'TableRow') && !isVertical) || isConstraintHorizontal;

                node.children.forEach(child => {
                    if (child !== node && this.helper.getAttr(child.attributes, 'visibility') !== 'gone') {
                        const childW = this.estimateWidth(child);
                        const m = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_margin')) || 0;
                        const mH = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_marginHorizontal')) || 0;
                        const ml = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_marginLeft') || this.helper.getAttr(child.attributes, 'layout_marginStart')) || mH || m;
                        const mr = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_marginRight') || this.helper.getAttr(child.attributes, 'layout_marginEnd')) || mH || m;
                        const actualChildW = childW + ml + mr;
                        
                        if (isStack) totalW += actualChildW;
                        else maxW = Math.max(maxW, actualChildW);
                    }
                });

                const p = this.helper.parsePx(this.helper.getAttr(attr, 'padding')) || 0;
                const pH = this.helper.parsePx(this.helper.getAttr(attr, 'paddingHorizontal')) || 0;
                const cp = this.helper.parsePx(this.helper.getAttr(attr, 'contentPadding')) || 0;
                const pl = this.helper.parsePx(this.helper.getAttr(attr, 'paddingLeft') || this.helper.getAttr(attr, 'paddingStart')) || pH || cp || p;
                const pr = this.helper.parsePx(this.helper.getAttr(attr, 'paddingRight') || this.helper.getAttr(attr, 'paddingEnd')) || pH || cp || p;

                const contentW = (isStack || type === 'GridLayout') ? totalW : maxW;
                
                if (type === 'GridLayout') {
                    const colCount = parseInt(this.helper.getAttr(attr, 'columnCount') || '1');
                    measuredW = Math.max(10, (maxW * colCount) + pl + pr);
                } else {
                    measuredW = Math.max(10, contentW + pl + pr);
                }
            } else {
                measuredW = 100;
            }
        }
        else if (type === 'ProgressBar') {
            measuredW = 48;
        }
        else if (type === 'FloatingActionButton') {
            measuredW = this.helper.getAttr(attr, 'fabSize') === 'mini' ? 40 : 56;
        }
        else if (type === 'ExtendedFloatingActionButton') {
            const text = this._resolveText(node);
            measuredW = Math.max(56, this.measurer.measure(text, this._getMergedAttrs(node), this.solver.parentW).width + 52);
        }
        else if (type === 'ImageView' || type === 'ImageButton' || type === 'ShapeableImageView') {
            const src = this.helper.getAttr(attr, 'src') || this.helper.getAttr(attr, 'srcCompat') || '';
            measuredW = src.startsWith('@mipmap/') ? 48 : 40;
        }
        else if (type === 'Toolbar' || type === 'MaterialToolbar' || type === 'BottomNavigationView' || type === 'TabLayout' || type === 'BottomAppBar' || type === 'SearchView') {
            measuredW = this.solver.parentW;
        }
        else if (type === 'RatingBar') {
            const stars = Math.max(1, parseInt(this.helper.getAttr(attr, 'numStars') || '5', 10));
            measuredW = stars * 24;
        }
        else if (type === 'Spinner' || type === 'AppCompatSpinner') {
            measuredW = 140;
        }
        // Text/Button/EditText/Chip Width Logic
        else if (type === 'TextView' || type.includes('TextView') || type.includes('Button') || type.includes('EditText') || type.includes('Switch') || type.includes('CheckBox') || type.includes('RadioButton') || type === 'Chip' || type === 'TextClock' || type === 'Chronometer') {
            const merged = this._getMergedAttrs(node);
            let text = this._resolveText(node);
            if (!text && type.includes('EditText')) text = this.solver.resolver ? this.solver.resolver.resolveString(this.helper.getAttr(merged, 'hint') || '') : (this.helper.getAttr(merged, 'hint') || 'Text');
            const isButton = type.includes('Button') && type !== 'ImageButton';

            if (isButton || this.helper.getAttr(merged, 'textAllCaps') === 'true') {
                text = text ? text.toUpperCase() : '';
            }

            const result = this.measurer.measure(text, merged, this.solver.parentW);
            measuredW = result.width;

            if (isButton) {
                measuredW = Math.max(64, measuredW + 32);
            } else if (type === 'Chip') {
                measuredW += (this.helper.getAttr(merged, 'closeIconVisible') === 'true' ? 40 : 24);
            } else if (type.includes('Switch') || type.includes('CheckBox') || type.includes('RadioButton')) {
                measuredW += 48;
            }
        }

        // Apply explicit layout_width
        const wAttr = this.helper.getAttr(attr, 'layout_width');
        if (wAttr && wAttr !== 'wrap_content' && wAttr !== '0dp' && wAttr !== 'match_parent') {
            measuredW = this.helper.parsePx(wAttr);
        }

        // Apply Max Width Constraint
        const maxW = this.helper.parsePx(this.helper.getAttr(attr, 'maxWidth'));
        if (maxW && measuredW > maxW) {
            LogManager.d(this.TAG, `Constraint applied: ${id} maxWidth ${maxW}px < measured ${measuredW}px`);
            measuredW = maxW;
        }

        // 🔥 FIX: Apply Min Width (Priority over Max)
        const minW = this.helper.parsePx(this.helper.getAttr(attr, 'minWidth'));
        if (minW && measuredW < minW) {
            LogManager.d(this.TAG, `Constraint applied: ${id} minWidth ${minW}px > measured ${measuredW}px`);
            measuredW = minW;
        }

        return Math.min(Math.max(0, Math.ceil(measuredW)), this.solver.parentW);
    }

    _estimateChildWidthForParent(node, parentW) {
        const attr = node.attributes || {};
        const wAttr = this.helper.getAttr(attr, 'layout_width');
        const availW = parentW > 0 ? parentW : this.solver.parentW;
        if (wAttr && wAttr !== 'wrap_content' && wAttr !== 'match_parent' && wAttr !== '0dp' && wAttr !== 'match_constraint') {
            return this.helper.parsePx(wAttr) || availW;
        }
        const wp = this.helper.getAttr(attr, 'layout_constraintWidth_percent');
        if (wp && (wAttr === '0dp' || wAttr === 'match_constraint')) {
            return Math.max(0, availW * parseFloat(wp));
        }
        return availW;
    }

    _parseRatio(ratioStr) {
        if (!ratioStr) return NaN;
        const parts = String(ratioStr).split(',');
        const val = (parts.length > 1 ? parts[1] : parts[0]).trim();
        if (val.includes(':')) {
            const [a, b] = val.split(':').map(parseFloat);
            return b > 0 && Number.isFinite(a) ? a / b : NaN;
        }
        const num = parseFloat(val);
        return Number.isFinite(num) && num > 0 ? num : NaN;
    }

    estimateHeight(node, calculatedWidth) {
        const type = node.type.split('.').pop();
        const id = this.helper.getId(node);
        
        if (type === 'Group' || type === 'Barrier' || type === 'Guideline' || type === 'Layer') return 0;

        const attr = node.attributes;
        if (this.helper.getAttr(attr, 'visibility') === 'gone') return 0;

        // Use explicit height if available
        const hAttr = this.helper.getAttr(attr, 'layout_height');
        if (hAttr && hAttr !== 'wrap_content' && hAttr !== 'match_parent' && hAttr !== '0dp' && hAttr !== 'match_constraint') {
            return this.helper.parsePx(hAttr);
        }

        // Resolve 0dp ratio height when width is known (supports recursive wrap_content parents)
        if (hAttr === '0dp' || hAttr === 'match_constraint') {
            const ratio = this._parseRatio(this.helper.getAttr(attr, 'layout_constraintDimensionRatio'));
            if (Number.isFinite(ratio) && ratio > 0) {
                const effW = this._estimateChildWidthForParent(node, calculatedWidth);
                if (effW > 0) return Math.ceil(effW / ratio);
            }
        }

        // Min Height for controls
        if (type.includes('Switch') || type.includes('CheckBox') || type.includes('RadioButton')) {
            const minH = this.helper.parsePx(this.helper.getAttr(attr, 'minHeight')) || 0;
            const textRes = this.measurer.measure(this._resolveText(node), this._getMergedAttrs(node), calculatedWidth || this.solver.parentW);
            return Math.max(32, minH, textRes.height);
        }
        if (type === 'Chip') return 32;
        if (type === 'FloatingActionButton') return this.helper.getAttr(attr, 'fabSize') === 'mini' ? 40 : 56;
        if (type === 'ExtendedFloatingActionButton') return 48;
        if (type === 'Toolbar' || type === 'MaterialToolbar' || type === 'BottomNavigationView' || type === 'BottomAppBar') return 56;
        if (type === 'TabLayout') return 48;
        if (type === 'SearchView') return 42;
        if (type === 'Spinner' || type === 'AppCompatSpinner') return 40;
        if (type === 'RatingBar') return 28;
        if (type === 'MaterialDivider') return this.helper.parsePx(this.helper.getAttr(attr, 'dividerThickness') || '1dp') || 1;
        if (type === 'ImageView' || type === 'ImageButton' || type === 'ShapeableImageView') {
            const src = this.helper.getAttr(attr, 'src') || this.helper.getAttr(attr, 'srcCompat') || '';
            return src.startsWith('@mipmap/') ? 48 : 40;
        }

        // Container Height Logic
        const containerTypes = [
            'LinearLayout', 'ConstraintLayout', 'RelativeLayout', 'FrameLayout', 'CardView', 'MaterialCardView',
            'ViewGroup', 'HorizontalScrollView', 'ScrollView', 'NestedScrollView', 'GridLayout',
            'CoordinatorLayout', 'AppBarLayout', 'CollapsingToolbarLayout', 'DrawerLayout', 'NavigationView',
            'TextInputLayout', 'RadioGroup', 'ChipGroup', 'TableLayout', 'TableRow', 'SwipeRefreshLayout'
        ];
        if (node.children && containerTypes.includes(type)) {
            let totalH = 0;
            let maxH = 0;
            const defaultVert = type === 'RadioGroup' || type === 'AppBarLayout' || type === 'TableLayout' || type === 'TextInputLayout';
            const orient = this.helper.getAttr(attr, 'orientation') || (defaultVert ? 'vertical' : 'horizontal');
            const isStack = (type === 'LinearLayout' || defaultVert) && orient === 'vertical';

            const p = this.helper.parsePx(this.helper.getAttr(attr, 'padding')) || 0;
            const pV = this.helper.parsePx(this.helper.getAttr(attr, 'paddingVertical')) || 0;
            const cp = this.helper.parsePx(this.helper.getAttr(attr, 'contentPadding')) || 0;
            const pt = this.helper.parsePx(this.helper.getAttr(attr, 'paddingTop')) || pV || cp || p;
            const pb = this.helper.parsePx(this.helper.getAttr(attr, 'paddingBottom')) || pV || cp || p;

            if (type === 'GridLayout') {
                const colCount = Math.max(1, parseInt(this.helper.getAttr(attr, 'columnCount') || '1', 10) || 1);
                const visibleChildren = node.children.filter((c) => c !== node && this.helper.getAttr(c.attributes, 'visibility') !== 'gone');
                const rowHeights = new Map();
                let cursor = 0;
                visibleChildren.forEach((child) => {
                    const ca = child.attributes || {};
                    const childW = this._estimateChildWidthForParent(child, calculatedWidth);
                    const childH = this.estimateHeight(child, childW);
                    const m = this.helper.parsePx(this.helper.getAttr(ca, 'layout_margin')) || 0;
                    const mV = this.helper.parsePx(this.helper.getAttr(ca, 'layout_marginVertical')) || 0;
                    const mt = this.helper.parsePx(this.helper.getAttr(ca, 'layout_marginTop')) || mV || m;
                    const mb = this.helper.parsePx(this.helper.getAttr(ca, 'layout_marginBottom')) || mV || m;
                    const actualChildH = childH + mt + mb;
                    const explicitRow = this.helper.getAttr(ca, 'layout_row');
                    const rowSpan = Math.max(1, parseInt(this.helper.getAttr(ca, 'layout_rowSpan') || '1', 10) || 1);
                    const colSpan = Math.max(1, parseInt(this.helper.getAttr(ca, 'layout_columnSpan') || '1', 10) || 1);
                    const row = explicitRow !== undefined && explicitRow !== null && explicitRow !== ''
                        ? parseInt(explicitRow, 10) || 0
                        : Math.floor(cursor / colCount);
                    cursor += colSpan;
                    if (rowSpan === 1) {
                        rowHeights.set(row, Math.max(rowHeights.get(row) || 0, actualChildH));
                    } else {
                        const perRow = actualChildH / rowSpan;
                        for (let r = row; r < row + rowSpan; r++) {
                            rowHeights.set(r, Math.max(rowHeights.get(r) || 0, perRow));
                        }
                    }
                });
                let gridH = 0;
                rowHeights.forEach((rh) => { gridH += rh; });
                return Math.max(20, Math.ceil(gridH + pt + pb));
            }

            node.children.forEach(child => {
                if (child !== node && this.helper.getAttr(child.attributes, 'visibility') !== 'gone') {
                    const childW = this._estimateChildWidthForParent(child, calculatedWidth);
                    const childH = this.estimateHeight(child, childW);
                    const m = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_margin')) || 0;
                    const mV = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_marginVertical')) || 0;
                    const mt = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_marginTop')) || mV || m;
                    const mb = this.helper.parsePx(this.helper.getAttr(child.attributes, 'layout_marginBottom')) || mV || m;
                    const actualChildH = childH + mt + mb;
                    if (isStack) totalH += actualChildH;
                    else maxH = Math.max(maxH, actualChildH);
                }
            });
            const extra = type === 'TextInputLayout' ? 20 : 0;
            const contentH = isStack ? totalH : maxH;
            return Math.max(20, contentH + pt + pb + extra);
        }

        if (type === 'ProgressBar') return 48;

        // Accurate Text Height Calculation using TextMeasurer (supports wrapping, \n, lineSpacing, TextAppearance)
        if (type === 'TextView' || type.includes('TextView') || type.includes('Button') || type.includes('EditText') || type === 'TextClock' || type === 'Chronometer') {
            const merged = this._getMergedAttrs(node);
            const text = this._resolveText(node);
            const wrapW = calculatedWidth > 0 ? calculatedWidth : this.solver.parentW;
            const result = this.measurer.measure(text || 'A', merged, wrapW);
            const minH = this.helper.parsePx(this.helper.getAttr(merged, 'minHeight')) || 0;
            if (type.includes('Button') && type !== 'ImageButton') {
                return Math.max(40, minH, result.height + 16);
            }
            if (type.includes('EditText')) {
                return Math.max(40, minH, result.height + 12);
            }
            return Math.max(minH, result.height);
        }

        return 48;
    }

    _resolveText(node) {
        const raw = this.helper.getAttr(node.attributes, 'text') || '';
        
        // ⚠️ Android Lint: Hardcoded text
        if (raw && !raw.startsWith('@string/') && raw.length > 0) {
            // Only warn if it's not a placeholder text tools:text (not handled here but good practice)
            // LogManager.w(this.TAG, `[Lint] Hardcoded text found in ${this.helper.getId(node)}: "${raw}". Should use @string resource.`);
        }

        return this.solver.resolver ? this.solver.resolver.resolveString(raw) : raw;
    }
}