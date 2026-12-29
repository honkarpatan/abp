// // BETA 2.4V - Logcat Integrated
import { BaseView } from './BaseView.js';
import { LogManager } from '../../core/LogManager.js';
import { TextMeasurer } from '../../text/TextMeasurer.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';
import { sanitizeInlineFormatting } from '../../utils/xmlValues.js';

export class TextView extends BaseView {
    
    async render(node, parentType, parentWidth, parentHeight) {
        const rawAttr = node.attributes || {};
        const taRef = rawAttr['android:textAppearance'] || rawAttr.textAppearance;
        const taAttrs = (taRef && this.resolver?.themeResolver)
            ? this.resolver.themeResolver.resolveStyleHierarchy(taRef)
            : {};
        const attr = { ...taAttrs, ...rawAttr };
        const baseStyle = await this.getBaseStyles(attr, parentType);

        const get = (name) => getAttr(attr, name, true);
        const viewId = cleanId(get('id')) || 'NO_ID';

        // Store parent dimensions for width constraint
        const availableWidth = parentWidth || 360;
        const availableHeight = parentHeight || 640;

        // Text Content resolution (escape HTML while allowing safe <b>/<i>/<u> spans)
        let text = this.resolver.resolveString(get('text') || '');
        if (text) {
            text = text.replace(/\\n/g, '\n').trim();
        }
        
        // ✅ Text All Caps
        const textAllCaps = get('textAllCaps') === 'true';
        if (textAllCaps) {
            text = text.toUpperCase();
            LogManager.v('TextView', `textAllCaps=true, converting text.`);
        }

        let css = `
            flex-direction: column;
            overflow: visible;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            text-rendering: optimizeLegibility;
        `;

        // Add max-width constraint for wrap_content in LinearLayout
        const layoutWidth = get('layout_width');
        if (parentType === 'LinearLayout' && layoutWidth === 'wrap_content') {
            css += `max-width: 100%; `;
        }

        // ✅ Font Family & Typeface
        const fontFamily = get('fontFamily');
        const typeface = get('typeface');
        
        if (fontFamily) {
            css += `font-family: ${fontFamily}; `;
            LogManager.d('Typeface', `Applying font-family: ${fontFamily}`);
        } else if (typeface) {
            const typefaceMap = {
                'monospace': 'monospace',
                'serif': 'serif',
                'sans': 'sans-serif',
                'sans-serif': 'sans-serif'
            };
            const mappedFont = typefaceMap[typeface] || 'Roboto, sans-serif';
            css += `font-family: ${mappedFont}; `;
            LogManager.v('Typeface', `Applying typeface: ${typeface} -> ${mappedFont}`);
        } else {
            css += `font-family: Roboto, sans-serif; `;
        }

        // Use Converter for Default Size (resolves @dimen/)
        const textSize = get('textSize');
        let resolvedFontSizePx = parseFloat(this.converter.parse(textSize || '14sp', this.resolver)) || 14;
        const autoSizeType = get('autoSizeTextType');
        if (autoSizeType === 'uniform' && text) {
            const fitted = this._computeAutoTextSize(text, attr, get, availableWidth, availableHeight, resolvedFontSizePx);
            if (Number.isFinite(fitted) && fitted > 0) {
                resolvedFontSizePx = fitted;
            }
        }
        css += `font-size: ${Number(resolvedFontSizePx.toFixed(2))}px; `;

        // ✅ Text Color logic
        const textColor = get('textColor');
        if (textColor) {
            const ov = rawAttr.__theme_overlay__;
            const pushed = Boolean(ov && this.resolver?.themeResolver?.pushOverlay?.(ov));
            let resolvedColor;
            try {
                resolvedColor = this.resolver.resolveColor(textColor);
            } finally {
                if (pushed) this.resolver.themeResolver.popOverlay();
            }
            css += `color: ${resolvedColor}; `;
            // LogManager.v('TextView', `setTextColor: ${resolvedColor}`);
        } else {
            if (this.constructor.name === 'Button') {
                css += `color: var(--btn-text-default, #212121); `;
            } else {
                css += `color: var(--auto-text, #212121); `;
            }
        }

        // ✅ Text Style (Bold/Italic)
        const textStyleAttr = get('textStyle') || '';
        if (textStyleAttr.includes('bold')) css += `font-weight: bold; `;
        if (textStyleAttr.includes('italic')) css += `font-style: italic; `;

        // ✅ Letter Spacing
        const letterSpacing = get('letterSpacing');
        if (letterSpacing) {
            const spacing = parseFloat(letterSpacing);
            css += `letter-spacing: ${spacing}em; `;
        }

        // ✅ Text Scale X (applied on inner span so it never clobbers BaseView rotation/scale/translate)
        const textScaleX = get('textScaleX');
        const textScaleXVal = textScaleX && parseFloat(textScaleX) !== 1.0 ? parseFloat(textScaleX) : null;

        // ✅ Font Feature Settings
        const fontFeatureSettings = get('fontFeatureSettings');
        if (fontFeatureSettings) {
            const formatted = fontFeatureSettings.split(',').map((s) => s.trim()).filter(Boolean).map((s) => (s.startsWith('"') || s.startsWith("'") ? s : `"${s}"`)).join(', ');
            if (formatted) css += `font-feature-settings: ${formatted}; `;
        }

        // ✅ Text Direction (BiDi) & Mixed RTL/LTR Detection
        const textDirection = get('textDirection');
        const hasRtlScript = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
        const hasLtrScript = /[A-Za-z0-9\u0980-\u09FF\u0900-\u097F]/.test(text);
        const isMixedBidi = hasRtlScript && hasLtrScript;
        if (textDirection === 'rtl' || textDirection === 'anyRtl' || textDirection === 'firstStrongRtl') {
            css += `direction: rtl; unicode-bidi: ${textDirection === 'rtl' ? 'bidi-override' : 'plaintext'}; `;
        } else if (textDirection === 'ltr' || textDirection === 'firstStrongLtr') {
            css += `direction: ltr; unicode-bidi: plaintext; `;
        } else if (textDirection === 'firstStrong' || textDirection === 'locale') {
            css += `unicode-bidi: plaintext; `;
        } else if (isMixedBidi) {
            css += `unicode-bidi: plaintext; `;
        }

        // ✅ Text Shadow
        const shadowColor = get('shadowColor');
        const shadowDx = get('shadowDx');
        const shadowDy = get('shadowDy');
        const shadowRadius = get('shadowRadius');
        
        if (shadowColor && (shadowDx || shadowDy || shadowRadius)) {
            const dx = this.converter.parse(shadowDx || '0dp');
            const dy = this.converter.parse(shadowDy || '0dp');
            const radius = this.converter.parse(shadowRadius || '0dp');
            const color = this.resolver.resolveColor(shadowColor);
            css += `text-shadow: ${dx} ${dy} ${radius} ${color}; `;
        }

        // ✅ Text Alignment
        const gravity = get('gravity') || '';
        const textAlignment = get('textAlignment');
        
        let align = 'left';
        const isExactCenter = /\bcenter\b/.test(gravity);
        if (textAlignment) {
            if (textAlignment.includes('center')) align = 'center';
            else if (textAlignment.includes('textEnd') || textAlignment.includes('viewEnd')) align = 'right';
        } else if (gravity) {
            if (gravity.includes('center_horizontal') || isExactCenter) align = 'center';
            else if (gravity.includes('end') || gravity.includes('right')) align = 'right';
        }
        css += `text-align: ${align}; `;

        // ✅ Vertical Gravity
        if (gravity.includes('center_vertical') || isExactCenter) {
            css += `justify-content: center; `;
        } else if (gravity.includes('bottom')) {
            css += `justify-content: flex-end; `;
        }

        // ✅ Line Spacing / Explicit lineHeight
        const explicitLineHeight = get('lineHeight');
        const lineSpacingExtra = this.converter.parse(get('lineSpacingExtra') || '0dp');
        const lineSpacingMultiplier = parseFloat(get('lineSpacingMultiplier') || '1.0');
        const includeFontPadding = get('includeFontPadding') !== 'false';

        const baseLH = includeFontPadding ? '1.35' : '1.2';
        const lhValue = explicitLineHeight
            ? this.converter.parse(explicitLineHeight, this.resolver)
            : (lineSpacingMultiplier !== 1.0 || lineSpacingExtra !== '0px')
                ? `calc(1.2em * ${lineSpacingMultiplier} + ${lineSpacingExtra})`
                : baseLH;
        
        css += `line-height: ${lhValue}; `;

        // ✅ Wrapping & Ellipsizing Logic
        const isButton = this.constructor.name === 'Button';
        const singleLine = get('singleLine') === 'true';
        const maxLines = parseInt(get('maxLines') || '0');
        const lines = parseInt(get('lines') || '0');
        const minLines = parseInt(get('minLines') || '0');
        
        const hasNewline = text.includes('\n');
        const isShortText = text.length < 30 && !hasNewline;
        const ellipsize = get('ellipsize');
        const shouldNotWrap = isButton || singleLine || lines === 1 || maxLines === 1 || (layoutWidth === 'wrap_content' && isShortText);

        let innerSpanCss = '';
        if (shouldNotWrap) {
            css += `white-space: nowrap !important; overflow: hidden; min-width: 0; `;
            if (ellipsize && ellipsize !== 'none') {
                css += `text-overflow: ellipsis; `;
                innerSpanCss += `display: block; width: 100%; max-width: 100%; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; `;
            }
        } else {
            css += `white-space: pre-wrap; word-wrap: break-word; overflow: hidden; `;
            if (maxLines > 1 || lines > 1) {
                const limit = lines > 0 ? lines : maxLines;
                innerSpanCss += `display: -webkit-box; -webkit-line-clamp: ${limit}; -webkit-box-orient: vertical; overflow: hidden; width: 100%; max-width: 100%; max-height: 100%; `;
                if (ellipsize === 'end') innerSpanCss += `text-overflow: ellipsis; `;
            }
        }

        if (lines > 1) css += `min-height: calc(${lines} * ${lhValue} * 1em); `;
        if (minLines > 1) css += `min-height: calc(${minLines} * ${lhValue} * 1em); `;

        // ✅ Break Strategy & Hyphenation
        const breakStrategy = get('breakStrategy');
        if (breakStrategy === 'balanced') css += `text-wrap: balance; `;
        else if (breakStrategy === 'high_quality') css += `text-wrap: pretty; `;

        const hyphenationFrequency = get('hyphenationFrequency');
        if (hyphenationFrequency === 'full') css += `hyphens: auto; `;
        else if (hyphenationFrequency === 'none') css += `hyphens: none; `;

        const justificationMode = get('justificationMode');
        if (justificationMode === 'inter_word') css += `text-align: justify; text-justify: inter-word; `;

        // ✅ Selection & Colors
        const textIsSelectable = get('textIsSelectable') === 'true';
        css += textIsSelectable ? `user-select: text; cursor: text; ` : `user-select: none; `;

        const textColorLink = get('textColorLink');
        if (textColorLink) css += `--link-color: ${this.resolver.resolveColor(textColorLink)}; `;

        const textColorHighlight = get('textColorHighlight');
        if (textColorHighlight) {
            const highlightColor = this.resolver.resolveColor(textColorHighlight);
            css += `::selection { background-color: ${highlightColor}; } `;
        }

        // Ellipsize start / middle / end support
        if (ellipsize === 'start') {
            innerSpanCss += `direction: rtl; unicode-bidi: plaintext; text-overflow: ellipsis; `;
        } else if ((ellipsize === 'end' || ellipsize === 'marquee') && !innerSpanCss.includes('text-overflow: ellipsis')) {
            innerSpanCss += `text-overflow: ellipsis; `;
        }
        if (isMixedBidi && !textDirection && ellipsize !== 'start') {
            innerSpanCss += `unicode-bidi: isolate; `;
        }

        // Middle truncation when single-line text exceeds explicit width
        let displayText = text;
        if (ellipsize === 'middle' && shouldNotWrap && text.length > 4) {
            const explicitW = layoutWidth && !['match_parent', 'fill_parent', 'wrap_content', '0dp'].includes(layoutWidth)
                ? parseFloat(this.converter.parse(layoutWidth, this.resolver))
                : availableWidth;
            if (Number.isFinite(explicitW) && explicitW > 0) {
                const measurer = this._textMeasurer || (this._textMeasurer = new TextMeasurer(this.resolver));
                const full = measurer.measure(text, { ...attr, textSize: `${resolvedFontSizePx}px`, singleLine: 'false' }, Number.MAX_SAFE_INTEGER);
                if (full.width > explicitW) {
                    const chars = Array.from(text);
                    let keep = Math.max(2, chars.length - 2);
                    while (keep > 2) {
                        const head = Math.ceil(keep / 2);
                        const tail = Math.floor(keep / 2);
                        const cand = `${chars.slice(0, head).join('')}…${chars.slice(chars.length - tail).join('')}`;
                        const cm = measurer.measure(cand, { ...attr, textSize: `${resolvedFontSizePx}px`, singleLine: 'false' }, Number.MAX_SAFE_INTEGER);
                        if (cm.width <= explicitW) {
                            displayText = cand;
                            break;
                        }
                        keep -= 1;
                    }
                }
            }
        }

        // Escape text safely BEFORE applying autoLink/formatting tags
        let safeText = sanitizeInlineFormatting(escapeHtml(displayText));
        const autoLink = get('autoLink');
        if (autoLink && autoLink !== 'none') {
            safeText = this._applyAutoLink(safeText, autoLink);
        }

        // Drawable Support
        const drawableLeft = get('drawableLeft') || get('drawableStart');
        const drawableTop = get('drawableTop');
        const drawableRight = get('drawableRight') || get('drawableEnd');
        const drawableBottom = get('drawableBottom');
        const drawablePadding = this.converter.parse(get('drawablePadding') || '4dp', this.resolver);
        const drawableTint = get('drawableTint');

        let drawableHtml = '';
        const hasDrawables = drawableLeft || drawableTop || drawableRight || drawableBottom;

        if (hasDrawables) {
            css += `display: flex; flex-direction: row; align-items: center; gap: ${drawablePadding}; `;
            if (drawableTop || drawableBottom) css += `flex-direction: column; `;

            if (drawableTop) drawableHtml += await this._renderDrawable(drawableTop, drawableTint, '16px', '16px');
            if (drawableLeft) drawableHtml += await this._renderDrawable(drawableLeft, drawableTint, '16px', '16px');
            drawableHtml += `<span${innerSpanCss ? ` style="${innerSpanCss}"` : ''}>${safeText}</span>`;
            if (drawableRight) drawableHtml += await this._renderDrawable(drawableRight, drawableTint, '16px', '16px');
            if (drawableBottom) drawableHtml += await this._renderDrawable(drawableBottom, drawableTint, '16px', '16px');
        }

        const finalStyle = `${baseStyle} ${css}`;
        const className = this.constructor.name === 'EditText' ? 'edit-text' :
            this.constructor.name === 'Button' ? 'android-button' : 'text-view';
        const safeId = cleanId(get('id'));
        const idStr = safeId ? `id="${escapeAttr(safeId)}"` : '';
        const contentDesc = get('contentDescription');
        const ariaAttr = contentDesc ? `aria-label="${escapeAttr(this.resolver.resolveString(contentDesc))}"` : '';

        const selectAllOnFocus = get('selectAllOnFocus') === 'true';
        const focusEvent = selectAllOnFocus ? 'onfocus="this.select()"' : '';

        if (textScaleXVal !== null) {
            innerSpanCss += `display:inline-block;transform:scaleX(${textScaleXVal});transform-origin:left center;`;
        }
        const spanStyleAttr = innerSpanCss ? ` style="${innerSpanCss}"` : '';
        return `<div class="android-view ${className}" ${idStr} ${ariaAttr} style="${finalStyle}" ${focusEvent}>${hasDrawables ? drawableHtml : `<span${spanStyleAttr}>${safeText}</span>`}</div>`;
    }

    _applyAutoLink(text, autoLink) {
        if (!text) return text;
        const linkStyle = 'color: var(--link-color, #2196F3); text-decoration: underline; cursor: pointer;';
        const replaceOutsideTags = (html, regex, replacer) =>
            html.split(/(<[^>]+>)/g).map((seg) => (seg.startsWith('<') ? seg : seg.replace(regex, replacer))).join('');

        if (autoLink.includes('web') || autoLink.includes('all')) {
            text = replaceOutsideTags(text, /(https?:\/\/[^\s<]+)/g, `<a href="$1" style="${linkStyle}" target="_blank">$1</a>`);
        }
        if (autoLink.includes('email') || autoLink.includes('all')) {
            text = replaceOutsideTags(text, /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/g, `<a href="mailto:$1" style="${linkStyle}">$1</a>`);
        }
        if (autoLink.includes('phone') || autoLink.includes('all')) {
            text = replaceOutsideTags(text, /(\+?\d[\d\s\-()]{7,})/g, `<a href="tel:$1" style="${linkStyle}">$1</a>`);
        }
        return text;
    }

    async _renderDrawable(drawableRef, tint, width, height) {
        LogManager.d('Resources', `Loading compound drawable: ${drawableRef}`);
        
        const drawable = await this.resolver.resolveDrawable(drawableRef);
        if (!drawable) {
            LogManager.w('Resources', `Failed to load drawable: ${drawableRef}`);
            return '';
        }
        
        const style = `width: ${width}; height: ${height}; flex-shrink: 0; `;
        if (drawable.type === 'svg') {
            let svg = drawable.value;
            if (tint) {
                const tintColor = this.resolver.resolveColor(tint);
                svg = svg
                    .replace(/fill="(?!none)[^"]*"/g, `fill="${tintColor}"`)
                    .replace(/stroke="(?!none)[^"]*"/g, `stroke="${tintColor}"`);
            }
            const encoded = encodeURIComponent(svg);
            return `<img src="data:image/svg+xml;utf8,${encoded}" style="${style}" />`;
        } else if (drawable.type === 'bitmap') {
            return `<img src="${drawable.value}" style="${style}" />`;
        }
        return '';
    }

    _getInnerHeightPx(get, parentHeight) {
        const parseDim = (val) => {
            if (!val || val === 'match_parent' || val === 'fill_parent' || val === 'wrap_content' || val === '0dp' || val === '0px' || val === '0') return null;
            const px = parseFloat(this.converter.parse(String(val), this.resolver));
            return Number.isFinite(px) && px > 0 ? px : null;
        };
        const parsePad = (val) => {
            if (val === undefined || val === null || val === '') return null;
            const px = parseFloat(this.converter.parse(String(val), this.resolver));
            return Number.isFinite(px) && px >= 0 ? px : null;
        };
        const rawH = get('layout_height');
        const explicitH = parseDim(rawH);
        const isConstrainedH = rawH === 'match_parent' || rawH === 'fill_parent' || rawH === '0dp' || rawH === '0px' || rawH === '0';
        const boxH = explicitH !== null
            ? explicitH
            : (isConstrainedH && Number.isFinite(parentHeight) && parentHeight > 0 ? parentHeight : null);
        if (boxH === null) return null;
        const pAll = parsePad(get('padding')) ?? 0;
        const pV = parsePad(get('paddingVertical'));
        const pT = parsePad(get('paddingTop')) ?? pV ?? pAll;
        const pB = parsePad(get('paddingBottom')) ?? pV ?? pAll;
        return Math.max(0, boxH - pT - pB);
    }

    _computeAutoTextSize(text, attr, get, parentWidth, parentHeight, baseFontSizePx) {
        const parseDim = (val) => {
            if (!val || val === 'match_parent' || val === 'fill_parent' || val === 'wrap_content' || val === '0dp' || val === '0px' || val === '0') return null;
            const px = parseFloat(this.converter.parse(String(val), this.resolver));
            return Number.isFinite(px) && px > 0 ? px : null;
        };
        const parsePad = (val) => {
            if (val === undefined || val === null || val === '') return null;
            const px = parseFloat(this.converter.parse(String(val), this.resolver));
            return Number.isFinite(px) && px >= 0 ? px : null;
        };

        const rawW = get('layout_width');
        const explicitW = parseDim(rawW);
        const boxW = explicitW !== null
            ? explicitW
            : (Number.isFinite(parentWidth) && parentWidth > 0 ? parentWidth : 360);

        const pAll = parsePad(get('padding')) ?? 0;
        const pH = parsePad(get('paddingHorizontal'));
        const pL = parsePad(get('paddingLeft') || get('paddingStart')) ?? pH ?? pAll;
        const pR = parsePad(get('paddingRight') || get('paddingEnd')) ?? pH ?? pAll;

        const innerW = Math.max(8, boxW - pL - pR);
        const rawInnerH = this._getInnerHeightPx(get, parentHeight);
        const innerH = rawInnerH !== null ? Math.max(8, rawInnerH) : null;

        const minPx = parseDim(get('autoSizeMinTextSize')) ?? parseDim('12sp') ?? 12;
        const maxPx = parseDim(get('autoSizeMaxTextSize')) ?? Math.max(minPx, baseFontSizePx || parseDim('112sp') || 112);
        const stepPx = Math.max(0.5, parseDim(get('autoSizeStepGranularity')) ?? parseDim('1sp') ?? 1);

        const maxLines = parseInt(get('maxLines') || get('lines') || '0', 10) || 0;
        const isSingleLine = get('singleLine') === 'true' || maxLines === 1 || text.includes('\n') === false && innerH === null && maxLines === 0 && (rawW && rawW !== 'wrap_content');

        const presetRaw = get('autoSizePresetSizes');
        let candidates = [];
        if (presetRaw) {
            let items = [];
            if (String(presetRaw).startsWith('@array/') && this.resolver?.resolveStringArray) {
                items = this.resolver.resolveStringArray(String(presetRaw));
            } else {
                items = String(presetRaw).split(',').map((s) => s.trim()).filter(Boolean);
            }
            candidates = items
                .map((s) => parseDim(s))
                .filter((n) => n !== null)
                .sort((a, b) => b - a);
        }

        if (candidates.length === 0) {
            const hi = Math.max(minPx, maxPx);
            const steps = Math.max(0, Math.floor((hi - minPx + 0.001) / stepPx));
            for (let i = steps; i >= 0; i--) {
                candidates.push(Number((minPx + i * stepPx).toFixed(2)));
            }
        }

        const measurer = this._textMeasurer || (this._textMeasurer = new TextMeasurer(this.resolver));
        const baseMeasureAttrs = {
            ...attr,
            padding: '0dp',
            paddingLeft: '0dp',
            paddingRight: '0dp',
            paddingTop: '0dp',
            paddingBottom: '0dp',
            paddingHorizontal: '0dp',
            paddingVertical: '0dp',
            paddingStart: '0dp',
            paddingEnd: '0dp',
            singleLine: 'false',
            maxLines: '0',
            lines: '0'
        };
        delete baseMeasureAttrs['android:textSize'];
        delete baseMeasureAttrs['app:textSize'];

        for (const sz of candidates) {
            const probeAttrs = { ...baseMeasureAttrs, textSize: `${sz}px` };
            if (isSingleLine && maxLines <= 1 && !text.includes('\n')) {
                const m = measurer.measure(text, probeAttrs, Number.MAX_SAFE_INTEGER);
                const fitsW = m.width <= innerW + 0.5;
                const fitsH = innerH === null || m.height <= innerH + 0.5;
                if (fitsW && fitsH) return sz;
            } else {
                const m = measurer.measure(text, probeAttrs, innerW);
                const fitsLines = maxLines <= 0 || m.lineCount <= maxLines;
                const fitsH = innerH === null || m.height <= innerH + 0.5;
                const fitsW = m.width <= innerW + 0.5;
                if (fitsLines && fitsH && fitsW) return sz;
            }
        }

        return candidates[candidates.length - 1] ?? minPx;
    }
}