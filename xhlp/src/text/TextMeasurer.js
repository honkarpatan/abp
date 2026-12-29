// import { DensityConverter } from '../device/DensityConverter.js';

// /**
// * Advanced Text Measurement Engine for Android XML Preview.
// * Simulates Android's StaticLayout, Typeface, and FontMetrics.
// * * UPGRADE LOG:
// * - Removed phantom font padding to sync with CSS rendering.
// * - This fixes the "Shifted Up" vertical centering issue.
// */
// export class TextMeasurer {
//     constructor() {
//         this.converter = new DensityConverter();
        
//         if (typeof document !== 'undefined') {
//             this.canvas = document.createElement('canvas');
//             this.ctx = this.canvas.getContext('2d');
//         }

//         this.fontMap = {
//             'sans-serif': 'Roboto, "Noto Sans", sans-serif',
//             'sans-serif-medium': 'Roboto Medium, "Noto Sans Medium", sans-serif',
//             'sans-serif-light': 'Roboto Light, "Noto Sans Light", sans-serif',
//             'serif': '"Noto Serif", serif',
//             'monospace': '"Droid Sans Mono", monospace',
//             'casual': '"Coming Soon", cursive',
//             'cursive': '"Dancing Script", cursive',
//         };

//         this.config = {
//             // Width Bias: Keeps horizontal positioning accurate
//             widthBias: 0.955, 
            
//             // Line Height: Matches TextView.js CSS line-height (1.35)
//             lineHeightMultiplier: 1.35, 
            
//             //  Font Padding Ratio
//             // Previous: 0.1 (Added extra phantom height, pushing centered items UP)
//             // New: 0.0 (Matches CSS 'box-sizing: border-box' exactly)
//             fontPaddingRatio: 0.0 
//         };

//         // Linear Trend (~0.14 increment)
//         this.biasMap = [
//             { spacing: 0.0, bias: 0.846 },
//             { spacing: 0.1, bias: 0.986 },
//             { spacing: 0.2, bias: 1.126 },
//             { spacing: 0.3, bias: 1.266 },
//             { spacing: 0.4, bias: 1.406 }
//         ];
//     }

//     measure(text, attrs, maxWidth = Number.MAX_SAFE_INTEGER) {
//         if (!this.ctx) return { width: 0, height: 0, baseline: 0, lineCount: 0 };

//         let processedText = text || "";
//         if (attrs.textAllCaps === 'true') {
//             processedText = processedText.toUpperCase();
//         }

//         const textSize = this._parsePx(attrs.textSize || '14sp');
//         const textStyle = attrs.textStyle || 'normal';
//         const fontFamily = this._resolveFontFamily(attrs);
//         const letterSpacing = parseFloat(attrs.letterSpacing || '0');
        
//         const fontWeight = textStyle.includes('bold') ? 'bold' : 'normal';
//         const fontStyle = textStyle.includes('italic') ? 'italic' : 'normal';
//         this.ctx.font = `${fontStyle} ${fontWeight} ${textSize}px ${fontFamily}`;

//         const padding = this._resolvePadding(attrs);
//         const rawWidth = this.ctx.measureText(processedText).width;
        
//         // Calculate Dynamic Bias
//         const dynamicBias = this._calculateBias(letterSpacing);
//         const adjustedWidth = Math.ceil(rawWidth * dynamicBias);

//         const availableContentWidth = maxWidth - (padding.left + padding.right);
//         let lineCount = 1;
//         let finalContentWidth = adjustedWidth;

//         if (availableContentWidth > 0 && adjustedWidth > availableContentWidth) {
//             lineCount = this._countWrappedLines(processedText, availableContentWidth, dynamicBias);
//             finalContentWidth = availableContentWidth; 
//         }

//         // Height Calculation
//         const includeFontPadding = attrs.includeFontPadding !== 'false';
//         const fontPad = includeFontPadding ? (textSize * this.config.fontPaddingRatio) : 0;
        
//         // 🔥 FIX: Exact Height Match with CSS
//         const contentHeight = (lineCount * textSize * this.config.lineHeightMultiplier);
        
//         // Note: We remove extra fontPadding from total height to match CSS visuals
//         // but keep padding.top/bottom which are real View paddings.
//         const totalHeight = contentHeight + padding.top + padding.bottom + (fontPad * 2);
//         const totalWidth = finalContentWidth + padding.left + padding.right;

//         const ascent = textSize * 0.8;
//         const baseline = padding.top + fontPad + ascent;

//         return {
//             width: Math.ceil(totalWidth),
//             height: Math.ceil(totalHeight),
//             baseline: Math.ceil(baseline),
//             lineCount: lineCount
//         };
//     }

//     _calculateBias(spacing) {
//         if (spacing <= this.biasMap[0].spacing) return this.biasMap[0].bias;
//         const last = this.biasMap[this.biasMap.length - 1];
//         if (spacing >= last.spacing) {
//             const prev = this.biasMap[this.biasMap.length - 2];
//             const slope = (last.bias - prev.bias) / (last.spacing - prev.spacing);
//             return last.bias + ((spacing - last.spacing) * slope);
//         }
//         for (let i = 0; i < this.biasMap.length - 1; i++) {
//             const curr = this.biasMap[i];
//             const next = this.biasMap[i + 1];
//             if (spacing >= curr.spacing && spacing <= next.spacing) {
//                 const ratio = (spacing - curr.spacing) / (next.spacing - curr.spacing);
//                 return curr.bias + (ratio * (next.bias - curr.bias));
//             }
//         }
//         return this.config.widthBias;
//     }

//     _countWrappedLines(text, limit, bias) {
//         if (!text) return 1;
//         const words = text.split(/\s+/);
//         let line = '';
//         let count = 1;

//         for (let i = 0; i < words.length; i++) {
//             const w = words[i];
//             const wordWidth = this.ctx.measureText(w).width * bias;
//             if (wordWidth > limit) {
//                 const extraLines = Math.ceil(wordWidth / limit);
//                 count += extraLines;
//                 line = ''; 
//                 continue;
//             }
//             const testLine = line ? line + ' ' + w : w;
//             const testWidth = this.ctx.measureText(testLine).width * bias;
//             if (testWidth > limit && i > 0) {
//                 count++;
//                 line = w;
//             } else {
//                 line = testLine;
//             }
//         }
//         return count;
//     }

//     _resolveFontFamily(attrs) {
//         const family = attrs.fontFamily || attrs.typeface || 'sans-serif';
//         const cleanFamily = family.replace('@font/', '');
//         return this.fontMap[cleanFamily] || this.fontMap['sans-serif'];
//     }

//     _resolvePadding(attrs) {
//         const p = this._parsePx(attrs.padding);
//         const pH = this._parsePx(attrs.paddingHorizontal);
//         const pV = this._parsePx(attrs.paddingVertical);
//         return {
//             left: this._parsePx(attrs.paddingLeft || attrs.paddingStart) || pH || p,
//             right: this._parsePx(attrs.paddingRight || attrs.paddingEnd) || pH || p,
//             top: this._parsePx(attrs.paddingTop) || pV || p,
//             bottom: this._parsePx(attrs.paddingBottom) || pV || p
//         };
//     }

//     _parsePx(val) {
//         if (!val) return 0;
//         return parseFloat(this.converter.parse(val)) || 0;
//     }

//     registerFont(name, cssFamily) {
//         this.fontMap[name] = cssFamily;
//     }
// }




import { DensityConverter } from '../device/DensityConverter.js';

/**
 * TextMeasurer - Final Calibrated Edition
 * * LOGIC:
 * - DimensionEstimator no longer adds double padding (FIXED).
 * - Therefore, we must NOT use negative bias (< 1.0).
 * - We use a slight positive bias (~1.035) to account for Browser Anti-aliasing
 * which often makes DOM text slightly wider than Canvas measurements.
 */
export class TextMeasurer {
    constructor(resolver = null) {
        this.resolver = resolver;
        this.converter = new DensityConverter(resolver);
        
        if (typeof document !== 'undefined') {
            this.canvas = document.createElement('canvas');
            this.ctx = this.canvas.getContext('2d');
        }

        this.fontMap = {
            'sans-serif': 'Roboto, sans-serif',
            'sans-serif-medium': 'Roboto Medium, "Noto Sans Medium", sans-serif',
            'sans-serif-light': 'Roboto Light, "Noto Sans Light", sans-serif',
            'sans-serif-thin': 'Roboto Thin, "Noto Sans Thin", sans-serif',
            'sans-serif-condensed': '"Roboto Condensed", sans-serif',
            'serif': '"Noto Serif", serif',
            'monospace': '"Droid Sans Mono", monospace',
            'casual': '"Coming Soon", cursive',
            'cursive': '"Dancing Script", cursive',
        };

        this.charWidthRatioMap = {
            'monospace': 0.61,
            'serif': 0.53,
            'sans-serif-condensed': 0.48,
            'sans-serif-light': 0.52,
            'sans-serif-thin': 0.50,
            'sans-serif-medium': 0.58,
            'sans-serif': 0.57,
            'casual': 0.55,
            'cursive': 0.50
        };

        this.config = {
            widthBias: 1.0,
            lineHeightMultiplier: 1.35,
            fontPaddingRatio: 0.0
        };

        this.biasMap = [
            { spacing: 0.0, bias: 1.0 },
            { spacing: 0.1, bias: 1.1 },
            { spacing: 0.2, bias: 1.2 },
            { spacing: 0.3, bias: 1.3 },
            { spacing: 0.4, bias: 1.4 }
        ];
    }

    _getAttr(attrs, name) {
        return attrs[name] ?? attrs[`android:${name}`] ?? attrs[`app:${name}`];
    }

    measure(text, attrs = {}, maxWidth = Number.MAX_SAFE_INTEGER) {
        let processedText = String(text ?? '');
        if (this._getAttr(attrs, 'textAllCaps') === 'true') {
            processedText = processedText.toUpperCase();
        }
        processedText = processedText.replace(/\\n/g, '\n');

        const textSize = this._parsePx(this._getAttr(attrs, 'textSize') || '14sp') || 14;
        const padding = this._resolvePadding(attrs);
        const textStyle = this._getAttr(attrs, 'textStyle') || 'normal';
        const fontFamily = this._resolveFontFamily(attrs);
        const rawFamily = String(this._getAttr(attrs, 'fontFamily') || this._getAttr(attrs, 'typeface') || 'sans-serif').replace('@font/', '');
        const letterSpacing = parseFloat(this._getAttr(attrs, 'letterSpacing') || '0') || 0;
        const includeFontPadding = this._getAttr(attrs, 'includeFontPadding') !== 'false';
        const lineSpacingExtra = this._parsePx(this._getAttr(attrs, 'lineSpacingExtra') || '0dp') || 0;
        const lineSpacingMultiplier = parseFloat(this._getAttr(attrs, 'lineSpacingMultiplier') || '1.0') || 1.0;

        const baseLH = includeFontPadding ? this.config.lineHeightMultiplier : 1.2;
        const lineHeightPx = (lineSpacingMultiplier !== 1.0 || lineSpacingExtra !== 0)
            ? (textSize * 1.2 * lineSpacingMultiplier) + lineSpacingExtra
            : textSize * baseLH;

        const singleLine = this._getAttr(attrs, 'singleLine') === 'true';
        const maxLines = parseInt(this._getAttr(attrs, 'maxLines') || '0', 10) || 0;
        const linesAttr = parseInt(this._getAttr(attrs, 'lines') || '0', 10) || 0;
        const minLines = parseInt(this._getAttr(attrs, 'minLines') || '0', 10) || 0;

        const availableContentWidth = Number.isFinite(maxWidth) && maxWidth > 0 && maxWidth < Number.MAX_SAFE_INTEGER
            ? Math.max(0, maxWidth - (padding.left + padding.right))
            : Number.MAX_SAFE_INTEGER;

        const isBold = textStyle.includes('bold');
        const fontStyle = textStyle.includes('italic') ? 'italic' : 'normal';
        const measureLine = (str) => {
            if (!str) return 0;
            if (this.ctx) {
                this.ctx.font = `${fontStyle} ${isBold ? 'bold' : 'normal'} ${textSize}px ${fontFamily}`;
                const dynamicBias = this._calculateBias(letterSpacing);
                return Math.ceil(this.ctx.measureText(str).width * dynamicBias);
            }
            const baseRatio = this.charWidthRatioMap[rawFamily] || 0.52;
            const boldFactor = isBold ? 1.06 : 1.0;
            const clusters = this._segmentGraphemes(str);
            let units = 0;
            for (const g of clusters) {
                const cp = g.codePointAt(0) || 0;
                // Zero-width / pure combining marks
                if (cp === 0x200B || cp === 0x200C || cp === 0x200D || cp === 0xFEFF) continue;
                // Emoji / pictographic clusters (e.g. 🚀, 👨‍👩‍👧‍👦)
                if (cp >= 0x1F000 || (cp >= 0x2600 && cp <= 0x27BF)) {
                    units += 1.0 / baseRatio;
                // CJK / fullwidth characters
                } else if (
                    (cp >= 0x2E80 && cp <= 0x9FFF)
                    || (cp >= 0xAC00 && cp <= 0xD7AF)
                    || (cp >= 0xF900 && cp <= 0xFAFF)
                    || (cp >= 0xFF00 && cp <= 0xFFEF)
                ) {
                    units += 0.98 / baseRatio;
                // Indic / Bengali / Devanagari / Tamil / Telugu conjunct clusters
                } else if (cp >= 0x0900 && cp <= 0x0DFF) {
                    units += g.length > 2 ? 1.25 : 1.05;
                // Arabic / Hebrew RTL scripts
                } else if (
                    (cp >= 0x0590 && cp <= 0x05FF)
                    || (cp >= 0x0600 && cp <= 0x06FF)
                    || (cp >= 0x0750 && cp <= 0x077F)
                    || (cp >= 0xFB50 && cp <= 0xFEFF)
                ) {
                    units += 0.92;
                } else {
                    units += 1.0;
                }
            }
            const extraSpacing = letterSpacing * textSize * Math.max(0, clusters.length - 1);
            return Math.ceil((units * textSize * baseRatio * boldFactor) + extraSpacing);
        };

        const paragraphs = processedText.split('\n');
        let lineCount = 0;
        let maxLineW = 0;

        for (const para of paragraphs) {
            const paraW = measureLine(para);
            if (!singleLine && Number.isFinite(availableContentWidth) && availableContentWidth > 0 && paraW > availableContentWidth) {
                const wrapped = this._wrapParagraph(para, availableContentWidth, measureLine);
                lineCount += wrapped.count;
                maxLineW = Math.max(maxLineW, wrapped.maxWidth);
            } else {
                lineCount += 1;
                maxLineW = Math.max(maxLineW, singleLine ? Math.min(paraW, availableContentWidth) : paraW);
            }
        }

        if (singleLine) lineCount = 1;
        else if (linesAttr > 0) lineCount = linesAttr;
        else {
            if (maxLines > 0 && lineCount > maxLines) lineCount = maxLines;
            if (minLines > 0 && lineCount < minLines) lineCount = minLines;
        }

        const contentHeight = Math.ceil(lineCount * lineHeightPx);
        const totalHeight = contentHeight + padding.top + padding.bottom;
        const totalWidth = maxLineW + padding.left + padding.right;
        const baseline = Math.ceil(padding.top + (textSize * 0.8));

        return {
            width: Math.ceil(totalWidth),
            height: Math.ceil(totalHeight),
            baseline,
            lineCount
        };
    }

    _wrapParagraph(text, limit, measureLine) {
        if (!text) return { count: 1, maxWidth: 0 };
        const words = text.split(/\s+/);
        let line = '';
        let count = 1;
        let maxWidth = 0;

        for (let i = 0; i < words.length; i++) {
            const w = words[i];
            const wordW = measureLine(w);
            if (wordW > limit) {
                if (line) {
                    maxWidth = Math.max(maxWidth, measureLine(line));
                    count++;
                    line = '';
                }
                count += Math.max(0, Math.ceil(wordW / limit) - 1);
                maxWidth = Math.max(maxWidth, limit);
                continue;
            }
            const candidate = line ? `${line} ${w}` : w;
            const candW = measureLine(candidate);
            if (candW > limit && line) {
                maxWidth = Math.max(maxWidth, measureLine(line));
                count++;
                line = w;
            } else {
                line = candidate;
            }
        }
        if (line) maxWidth = Math.max(maxWidth, measureLine(line));
        return { count, maxWidth };
    }

    _calculateBias(spacing) {
        if (spacing <= this.biasMap[0].spacing) return this.biasMap[0].bias;
        const last = this.biasMap[this.biasMap.length - 1];
        if (spacing >= last.spacing) {
            const prev = this.biasMap[this.biasMap.length - 2];
            const slope = (last.bias - prev.bias) / (last.spacing - prev.spacing);
            return last.bias + ((spacing - last.spacing) * slope);
        }
        for (let i = 0; i < this.biasMap.length - 1; i++) {
            const curr = this.biasMap[i];
            const next = this.biasMap[i + 1];
            if (spacing >= curr.spacing && spacing <= next.spacing) {
                const ratio = (spacing - curr.spacing) / (next.spacing - curr.spacing);
                return curr.bias + (ratio * (next.bias - curr.bias));
            }
        }
        return this.config.widthBias;
    }

    _countWrappedLines(text, limit, bias) {
        if (!text) return 1;
        const words = text.split(/\s+/);
        let line = '';
        let count = 1;

        for (let i = 0; i < words.length; i++) {
            const w = words[i];
            const wordWidth = this.ctx.measureText(w).width * bias;
            if (wordWidth > limit) {
                const extraLines = Math.ceil(wordWidth / limit);
                count += extraLines;
                line = ''; 
                continue;
            }
            const testLine = line ? line + ' ' + w : w;
            const testWidth = this.ctx.measureText(testLine).width * bias;
            if (testWidth > limit && i > 0) {
                count++;
                line = w;
            } else {
                line = testLine;
            }
        }
        return count;
    }

    _resolveFontFamily(attrs) {
        const family = this._getAttr(attrs, 'fontFamily') || this._getAttr(attrs, 'typeface') || 'sans-serif';
        const cleanFamily = String(family).replace('@font/', '');
        return this.fontMap[cleanFamily] || this.fontMap['sans-serif'];
    }

    _resolvePadding(attrs) {
        const parseOpt = (val) => {
            if (val === undefined || val === null || val === '') return null;
            const px = parseFloat(this.converter.parse(String(val)));
            return Number.isFinite(px) && px >= 0 ? px : null;
        };
        const p = parseOpt(this._getAttr(attrs, 'padding')) ?? 0;
        const pH = parseOpt(this._getAttr(attrs, 'paddingHorizontal'));
        const pV = parseOpt(this._getAttr(attrs, 'paddingVertical'));
        return {
            left: parseOpt(this._getAttr(attrs, 'paddingLeft') || this._getAttr(attrs, 'paddingStart')) ?? pH ?? p,
            right: parseOpt(this._getAttr(attrs, 'paddingRight') || this._getAttr(attrs, 'paddingEnd')) ?? pH ?? p,
            top: parseOpt(this._getAttr(attrs, 'paddingTop')) ?? pV ?? p,
            bottom: parseOpt(this._getAttr(attrs, 'paddingBottom')) ?? pV ?? p
        };
    }

    _parsePx(val) {
        if (!val) return 0;
        return parseFloat(this.converter.parse(val)) || 0;
    }

    _segmentGraphemes(str) {
        if (!str) return [];
        if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
            try {
                if (!this._graphemeSegmenter) {
                    this._graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
                }
                return Array.from(this._graphemeSegmenter.segment(str), (s) => s.segment);
            } catch (_) {
                // Fallback below
            }
        }
        return str.match(/\P{M}\p{M}*|\p{M}/gu) || Array.from(str);
    }

    registerFont(name, cssFamily) {
        this.fontMap[name] = cssFamily;
    }
}