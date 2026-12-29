import { XmlParser } from '../parsers/XmlParser.js';
import { LayoutComposer } from '../core/LayoutComposer.js';
import { LogManager } from '../core/LogManager.js';
import { getAttr, cleanId } from '../utils/htmlUtils.js';
import { nextRevision, normalizeViewport } from '../protocol/nativeProtocol.js';
import { SystemDrawables } from '../drawables/defaults/SystemDrawables.js';
import { SystemDrawableAliases } from '../drawables/defaults/SystemDrawableAliases.js';

const ALL_SYSTEM_DRAWABLES = { ...SystemDrawables, ...SystemDrawableAliases };

const COLOR_ATTR_NAMES = new Set([
    'background',
    'backgroundTint',
    'textColor',
    'textColorHint',
    'textColorLink',
    'tint',
    'app:tint',
    'strokeColor',
    'cardBackgroundColor',
    'titleTextColor',
    'subtitleTextColor',
    'progressTint',
    'secondaryProgressTint',
    'thumbTint',
    'trackTint',
    'buttonTint',
    'boxStrokeColor',
    'rippleColor',
    'iconTint',
    'foreground',
    'drawableTint',
    'shadowColor',
    'outlineSpotShadowColor',
    'outlineAmbientShadowColor'
]);

const DRAWABLE_ATTR_NAMES = new Set([
    'background',
    'src',
    'srcCompat',
    'foreground',
    'button',
    'drawableStart',
    'drawableEnd',
    'drawableTop',
    'drawableBottom',
    'drawableLeft',
    'drawableRight',
    'icon',
    'progressDrawable',
    'thumb',
    'divider'
]);

const STRING_ATTR_NAMES = new Set([
    'text',
    'hint',
    'contentDescription',
    'title',
    'subtitle',
    'helperText',
    'error',
    'placeholderText',
    'prefixText',
    'suffixText',
    'textOn',
    'textOff'
]);

const DIMEN_ATTR_NAMES = new Set([
    'layout_width',
    'layout_height',
    'layout_margin',
    'layout_marginStart',
    'layout_marginEnd',
    'layout_marginLeft',
    'layout_marginRight',
    'layout_marginTop',
    'layout_marginBottom',
    'layout_marginHorizontal',
    'layout_marginVertical',
    'layout_goneMarginStart',
    'layout_goneMarginEnd',
    'layout_goneMarginLeft',
    'layout_goneMarginRight',
    'layout_goneMarginTop',
    'layout_goneMarginBottom',
    'padding',
    'paddingStart',
    'paddingEnd',
    'paddingLeft',
    'paddingRight',
    'paddingTop',
    'paddingBottom',
    'paddingHorizontal',
    'paddingVertical',
    'minWidth',
    'minHeight',
    'maxWidth',
    'maxHeight',
    'layout_constraintWidth_min',
    'layout_constraintWidth_max',
    'layout_constraintHeight_min',
    'layout_constraintHeight_max',
    'layout_constraintGuide_begin',
    'layout_constraintGuide_end',
    'layout_constraintCircleRadius',
    'textSize',
    'lineSpacingExtra',
    'lineHeight',
    'elevation',
    'translationZ',
    'translationX',
    'translationY',
    'cardElevation',
    'cardCornerRadius',
    'cornerRadius',
    'strokeWidth',
    'drawablePadding',
    'autoSizeMinTextSize',
    'autoSizeMaxTextSize',
    'autoSizeStepGranularity',
    'contentPadding',
    'contentPaddingStart',
    'contentPaddingEnd',
    'contentPaddingTop',
    'contentPaddingBottom',
    'contentPaddingLeft',
    'contentPaddingRight',
    'horizontalSpacing',
    'verticalSpacing',
    'dividerHeight'
]);

const CONSTRAINT_ATTR_KEYS = [
    'layout_constraintStart_toStartOf',
    'layout_constraintStart_toEndOf',
    'layout_constraintEnd_toStartOf',
    'layout_constraintEnd_toEndOf',
    'layout_constraintLeft_toLeftOf',
    'layout_constraintLeft_toRightOf',
    'layout_constraintRight_toLeftOf',
    'layout_constraintRight_toRightOf',
    'layout_constraintTop_toTopOf',
    'layout_constraintTop_toBottomOf',
    'layout_constraintBottom_toTopOf',
    'layout_constraintBottom_toBottomOf',
    'layout_constraintBaseline_toBaselineOf',
    'layout_constraintBaseline_toTopOf',
    'layout_constraintBaseline_toBottomOf',
    'layout_constraintHorizontal_bias',
    'layout_constraintVertical_bias',
    'layout_constraintHorizontal_weight',
    'layout_constraintVertical_weight',
    'layout_constraintHorizontal_chainStyle',
    'layout_constraintVertical_chainStyle',
    'layout_constraintDimensionRatio',
    'layout_constraintWidth_percent',
    'layout_constraintHeight_percent',
    'layout_constraintWidth_default',
    'layout_constraintHeight_default',
    'layout_constraintWidth_min',
    'layout_constraintWidth_max',
    'layout_constraintHeight_min',
    'layout_constraintHeight_max',
    'layout_constraintGuide_begin',
    'layout_constraintGuide_end',
    'layout_constraintGuide_percent',
    'layout_constraintCircle',
    'layout_constraintCircleRadius',
    'layout_constraintCircleAngle',
    'layout_constrainedWidth',
    'layout_constrainedHeight',
    'barrierDirection',
    'barrierMargin',
    'barrierAllowsGoneWidgets',
    'constraint_referenced_ids',
    'flow_wrapMode',
    'flow_horizontalGap',
    'flow_verticalGap',
    'flow_horizontalStyle',
    'flow_verticalStyle',
    'flow_horizontalBias',
    'flow_verticalBias',
    'flow_maxElementsWrap'
];

const RELATIVE_RULE_KEYS = [
    'layout_alignParentStart',
    'layout_alignParentEnd',
    'layout_alignParentLeft',
    'layout_alignParentRight',
    'layout_alignParentTop',
    'layout_alignParentBottom',
    'layout_centerInParent',
    'layout_centerHorizontal',
    'layout_centerVertical',
    'layout_toStartOf',
    'layout_toEndOf',
    'layout_toLeftOf',
    'layout_toRightOf',
    'layout_above',
    'layout_below',
    'layout_alignStart',
    'layout_alignEnd',
    'layout_alignLeft',
    'layout_alignRight',
    'layout_alignTop',
    'layout_alignBottom',
    'layout_alignBaseline',
    'layout_alignWithParentIfMissing'
];

/**
 * Converts a CSS 8-digit hex color (#RRGGBBAA) back into Android's #AARRGGBB format
 * expected by `android.graphics.Color.parseColor()`.
 */
export function cssHexToAndroidHex(color) {
    if (!color || typeof color !== 'string') return color;
    const trimmed = color.trim();
    if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
        const rrggbb = trimmed.slice(1, 7);
        const aa = trimmed.slice(7, 9);
        return `#${aa}${rrggbb}`.toUpperCase();
    }
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
        const r = trimmed[1];
        const g = trimmed[2];
        const b = trimmed[3];
        return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    if (/^#[0-9a-fA-F]{4}$/.test(trimmed)) {
        const a = trimmed[4];
        const r = trimmed[1];
        const g = trimmed[2];
        const b = trimmed[3];
        return `#${a}${a}${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
        return trimmed.toUpperCase();
    }
    return trimmed;
}

/**
 * Parses an Android dimension value into a typed dp/sp descriptor for native View creation.
 */
function parseDimensionValue(raw, resolver) {
    if (raw === undefined || raw === null) return null;
    let value = String(raw).trim();
    if (!value) return null;

    if (value === 'match_parent' || value === 'fill_parent') return 'match_parent';
    if (value === 'wrap_content') return 'wrap_content';

    if (value.startsWith('@dimen/') || value.startsWith('?')) {
        const rawRes = resolver?.resolveDimen?.(value) ?? resolver?.resolveResource?.(value);
        const unwrapped = (rawRes && typeof rawRes === 'object') ? (rawRes.found !== false ? rawRes.value : null) : rawRes;
        if (unwrapped && typeof unwrapped === 'string') {
            value = unwrapped.trim();
        }
    }

    const numMatch = value.match(/^(-?\d+(?:\.\d+)?)(dp|dip|sp|px|pt|in|mm)?$/i);
    if (!numMatch) return value;

    const num = parseFloat(numMatch[1]);
    const unit = (numMatch[2] || 'dp').toLowerCase();
    if (unit === 'dip') return `${num}dp`;
    return `${num}${unit}`;
}

/**
 * Strips `@+id/` or `@id/` prefix from reference values while preserving `"parent"`.
 */
function normalizeIdRef(val) {
    if (!val || typeof val !== 'string') return null;
    const t = val.trim();
    if (!t) return null;
    if (t === 'parent') return 'parent';
    return cleanId(t);
}

/**
 * Extracts a bare attribute name without namespace prefix (`android:`, `app:`, `tools:`).
 */
function stripNamespace(key) {
    const idx = key.indexOf(':');
    return idx >= 0 ? key.slice(idx + 1) : key;
}

/**
 * Compiles raw Android XML layout + project resources into a clean, fully-resolved
 * JSON tree ready for the Native Android Rendering Server (`external/`).
 *
 * Separation of concerns:
 *  - JS/XHLN resolves @string, @color, @dimen, @style, ?attr, <include>, tools:*, and @drawable (including base64 images!).
 *  - Native Android server creates real Views from JSON, calls measure()/layout(), extracts exact bounds, and renders PNG/WebP.
 */
export class ResolvedTreeBuilder {
    constructor(resolver = null, parser = null, composer = null) {
        this.resolver = resolver;
        this.parser = parser || new XmlParser();
        this.composer = composer || (resolver ? new LayoutComposer(this.parser, resolver) : null);
    }

    /**
     * Parses XML and returns `{ revision, viewport, root, drawables, nodeIndex, diagnostics }`.
     */
    async build(xmlContent, options = {}) {
        const revision = Number.isFinite(options.revision) ? options.revision : nextRevision();
        const viewport = normalizeViewport(options.viewport || options);
        const includeBitmapData = options.includeBitmapData !== false;

        const ast = typeof xmlContent === 'string'
            ? this.parser.parse(xmlContent)
            : xmlContent;
        if (!ast) {
            throw new Error('XML Parser returned null AST');
        }

        const drawables = {};
        const nodeIndex = new Map();
        const diagnostics = [];

        const root = await this._resolveNode(ast, {
            nodePath: '0',
            includeStack: new Set(),
            drawables,
            nodeIndex,
            diagnostics,
            includeBitmapData,
            themeOverlay: null,
            maxBitmapBytes: Number.isFinite(options.maxBitmapBytes) ? options.maxBitmapBytes : 5 * 1024 * 1024
        });

        return {
            revision,
            viewport,
            root,
            drawables,
            nodeIndex,
            diagnostics
        };
    }

    async _resolveNode(rawNode, ctx) {
        if (!rawNode) return null;

        if (rawNode.type === 'include' && this.composer) {
            const expanded = await this.composer.expandInclude(rawNode, ctx.includeStack);
            if (!expanded?.node) {
                ctx.diagnostics.push({
                    level: 'warning',
                    tag: 'ResolvedTreeBuilder',
                    message: `Unable to expand <include> at path ${ctx.nodePath}`
                });
                return null;
            }
            return await this._resolveNode(expanded.node, {
                ...ctx,
                includeStack: expanded.includeStack
            });
        }

        const node = this.composer ? this.composer.applyToolsOverrides(rawNode) : rawNode;
        const attrs = { ...(node.attributes || {}) };

        // Apply style / theme inheritance if available
        const styleRef = attrs.style || getAttr(attrs, 'style');
        if (styleRef && this.resolver?.themeResolver?.resolveStyleHierarchy) {
            try {
                const styleAttrs = this.resolver.themeResolver.resolveStyleHierarchy(styleRef);
                if (styleAttrs && typeof styleAttrs === 'object') {
                    for (const [sk, sv] of Object.entries(styleAttrs)) {
                        const bare = stripNamespace(sk);
                        if (attrs[sk] === undefined && attrs[`android:${bare}`] === undefined && attrs[`app:${bare}`] === undefined && attrs[bare] === undefined) {
                            attrs[sk] = sv;
                        }
                    }
                }
            } catch (e) {
                LogManager.w('ResolvedTreeBuilder', `Style resolve failed for ${styleRef}: ${e.message}`);
            }
        }

        const nodeId = `node-${ctx.nodePath}`;
        const rawAndroidId = getAttr(attrs, 'id');
        const androidId = rawAndroidId ? cleanId(rawAndroidId) : null;

        const resolvedAttrs = {};
        const constraints = {};
        const relativeRules = {};
        const seenBare = new Set();

        // Collect canonical namespaced attributes (tools:* already applied)
        const entries = Object.entries(attrs).filter(([k]) => !k.startsWith('tools:') && k !== '__theme_overlay__');

        // Prefer android:/app: over bare mirror when both exist
        entries.sort(([a], [b]) => {
            const rank = (k) => (k.startsWith('android:') ? 0 : k.startsWith('app:') ? 1 : 2);
            return rank(a) - rank(b);
        });

        for (const [key, rawVal] of entries) {
            const bare = stripNamespace(key);
            if (seenBare.has(bare)) continue;
            seenBare.add(bare);

            const valStr = rawVal === undefined || rawVal === null ? '' : String(rawVal);

            // Resolve references based on attribute semantics
            let resolved = valStr;

            if (STRING_ATTR_NAMES.has(bare)) {
                resolved = this._resolveString(valStr);
            } else if (COLOR_ATTR_NAMES.has(bare) && this._looksLikeColorOrRef(valStr)) {
                resolved = this._resolveColor(valStr);
            } else if (DRAWABLE_ATTR_NAMES.has(bare) && this._looksLikeDrawableRef(valStr)) {
                const refKey = await this._registerDrawable(valStr, ctx);
                resolved = refKey ? `@resolved_drawable/${refKey}` : valStr;
            } else if (DIMEN_ATTR_NAMES.has(bare)) {
                resolved = parseDimensionValue(valStr, this.resolver) ?? valStr;
            } else if (valStr.startsWith('@string/')) {
                resolved = this._resolveString(valStr);
            } else if (valStr.startsWith('@color/') || valStr.startsWith('@android:color/')) {
                resolved = this._resolveColor(valStr);
            } else if (valStr.startsWith('@dimen/')) {
                resolved = parseDimensionValue(valStr, this.resolver) ?? valStr;
            } else if (valStr.startsWith('@bool/')) {
                const b = this.resolver?.resolveBool?.(valStr);
                if (b !== undefined && b !== null) resolved = String(b);
            } else if (valStr.startsWith('@integer/')) {
                const iv = this.resolver?.resolveInteger?.(valStr);
                if (iv !== undefined && iv !== null) resolved = String(iv);
            } else if (valStr.startsWith('?')) {
                resolved = this._resolveThemeAttr(valStr, bare);
            } else if (bare === 'id') {
                resolved = cleanId(valStr);
            }

            resolvedAttrs[bare] = resolved;

            if (CONSTRAINT_ATTR_KEYS.includes(bare)) {
                constraints[bare] = bare.endsWith('Of') || bare === 'layout_constraintCircle'
                    ? normalizeIdRef(resolved)
                    : resolved;
            }
            if (RELATIVE_RULE_KEYS.includes(bare)) {
                relativeRules[bare] = (
                    bare.startsWith('layout_alignParent') ||
                    bare.startsWith('layout_center') ||
                    bare === 'layout_alignWithParentIfMissing'
                )
                    ? resolved === 'true'
                    : normalizeIdRef(resolved);
            }
        }

        // Normalize width/height defaults for root vs child
        if (resolvedAttrs.layout_width === undefined) resolvedAttrs.layout_width = 'wrap_content';
        if (resolvedAttrs.layout_height === undefined) resolvedAttrs.layout_height = 'wrap_content';

        // Handle <merge> children directly inside parent
        const rawChildren = Array.isArray(node.children) ? node.children : [];
        const children = [];
        for (let i = 0; i < rawChildren.length; i++) {
            const child = rawChildren[i];
            if (!child) continue;
            if (child.type === 'merge' && Array.isArray(child.children)) {
                for (let j = 0; j < child.children.length; j++) {
                    const resolvedChild = await this._resolveNode(child.children[j], {
                        ...ctx,
                        nodePath: `${ctx.nodePath}.${i}.${j}`
                    });
                    if (resolvedChild) children.push(resolvedChild);
                }
            } else {
                const resolvedChild = await this._resolveNode(child, {
                    ...ctx,
                    nodePath: `${ctx.nodePath}.${i}`
                });
                if (resolvedChild) children.push(resolvedChild);
            }
        }

        const outNode = {
            nodeId,
            androidId,
            type: node.type,
            attributes: resolvedAttrs,
            constraints: Object.keys(constraints).length > 0 ? constraints : undefined,
            relativeRules: Object.keys(relativeRules).length > 0 ? relativeRules : undefined,
            children
        };

        ctx.nodeIndex.set(nodeId, {
            nodeId,
            androidId,
            nodePath: ctx.nodePath,
            type: node.type,
            rawAttributes: node.attributes || {},
            resolvedAttributes: resolvedAttrs,
            constraints: outNode.constraints || {},
            relativeRules: outNode.relativeRules || {}
        });

        return outNode;
    }

    _resolveString(val) {
        if (!val || typeof val !== 'string') return val;
        if (!this.resolver) return val;
        if (val.startsWith('@string/')) {
            return this.resolver.resolveString(val);
        }
        if (val.startsWith('?')) {
            const r = this.resolver.resolveResource?.(val);
            const unwrapped = (r && typeof r === 'object') ? (r.found !== false ? r.value : null) : r;
            return unwrapped !== null && unwrapped !== undefined ? String(unwrapped) : val;
        }
        return val;
    }

    _resolveColor(val) {
        if (!val || typeof val !== 'string') return val;
        if (val.startsWith('#')) return cssHexToAndroidHex(val);
        if (!this.resolver) return val;
        const resolved = this.resolver.resolveColor?.(val);
        if (!resolved) return val;
        return cssHexToAndroidHex(resolved);
    }

    _resolveThemeAttr(val, attrName) {
        if (!this.resolver) return val;
        if (COLOR_ATTR_NAMES.has(attrName)) {
            const c = this.resolver.resolveColor?.(val);
            if (c) return cssHexToAndroidHex(c);
        }
        const r = this.resolver.resolveResource?.(val);
        const unwrapped = (r && typeof r === 'object') ? (r.found !== false ? r.value : null) : r;
        if (unwrapped === null || unwrapped === undefined) return val;
        if (typeof unwrapped === 'string' && unwrapped.startsWith('#')) {
            return cssHexToAndroidHex(unwrapped);
        }
        if (DIMEN_ATTR_NAMES.has(attrName)) {
            return parseDimensionValue(String(unwrapped), this.resolver) ?? String(unwrapped);
        }
        return String(unwrapped);
    }

    _looksLikeColorOrRef(val) {
        if (!val || typeof val !== 'string') return false;
        const t = val.trim();
        return t.startsWith('#') || t.startsWith('@color/') || t.startsWith('@android:color/') || t.startsWith('?attr/') || t.startsWith('?android:attr/');
    }

    _looksLikeDrawableRef(val) {
        if (!val || typeof val !== 'string') return false;
        const t = val.trim();
        return (
            t.startsWith('@drawable/') ||
            t.startsWith('@mipmap/') ||
            t.startsWith('@android:drawable/') ||
            t.startsWith('@android:mipmap/') ||
            t.startsWith('android:drawable/')
        );
    }

    async _registerDrawable(ref, ctx) {
        const cleanRef = ref.trim();
        const isAndroidRef =
            cleanRef.startsWith('@android:drawable/') ||
            cleanRef.startsWith('android:drawable/') ||
            cleanRef.startsWith('@android:mipmap/');
        const isMipmap = cleanRef.startsWith('@mipmap/') || cleanRef.startsWith('@android:mipmap/');
        const name = cleanRef
            .replace(/^@android:drawable\//, '')
            .replace(/^@drawable\//, '')
            .replace(/^android:drawable\//, '')
            .replace(/^@android:mipmap\//, '')
            .replace(/^@mipmap\//, '');

        const key = `${isAndroidRef ? 'android_' : ''}${isMipmap ? 'mipmap_' : 'drawable_'}${name}`.replace(/[^a-zA-Z0-9_.-]/g, '_');
        if (ctx.drawables[key]) return key;

        // Try project VFS first (real bitmaps, shapes, vectors, selectors, layer-lists)
        if (!isAndroidRef && this.resolver?.context?.getDrawable) {
            try {
                const raw = await this.resolver.context.getDrawable(name, isMipmap);
                if (raw) {
                    if (raw.type === 'bitmap') {
                        if (!ctx.includeBitmapData) {
                            ctx.drawables[key] = { kind: 'bitmap_ref', name, mime: 'image/*' };
                            return key;
                        }
                        const dataUrl = String(raw.content || '');
                        if (dataUrl.length > ctx.maxBitmapBytes) {
                            ctx.diagnostics.push({
                                level: 'warning',
                                tag: 'ResolvedTreeBuilder',
                                message: `Bitmap ${cleanRef} exceeds maxBitmapBytes (${dataUrl.length} chars)`
                            });
                            return null;
                        }
                        const match = dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
                        ctx.drawables[key] = match
                            ? { kind: 'bitmap', mime: match[1], base64: match[2], name }
                            : { kind: 'bitmap', mime: 'image/png', dataUrl, name };
                        return key;
                    }
                    if (raw.type === 'xml') {
                        const xmlAst = this.parser.parse(raw.content);
                        const descriptor = xmlAst ? await this._drawableAstToDescriptor(xmlAst, ctx) : null;
                        if (descriptor) {
                            ctx.drawables[key] = { ...descriptor, name };
                            return key;
                        }
                    }
                }
            } catch (e) {
                ctx.diagnostics.push({
                    level: 'warning',
                    tag: 'ResolvedTreeBuilder',
                    message: `Failed loading drawable ${cleanRef}: ${e.message}`
                });
            }
        }

        // Fallback to built-in system drawables SVG
        if (ALL_SYSTEM_DRAWABLES && ALL_SYSTEM_DRAWABLES[name]) {
            ctx.drawables[key] = {
                kind: 'svg',
                name,
                svg: ALL_SYSTEM_DRAWABLES[name]
            };
            return key;
        }

        ctx.diagnostics.push({
            level: 'warning',
            tag: 'ResolvedTreeBuilder',
            message: `Unresolved drawable reference: ${cleanRef}`
        });
        return null;
    }

    async _drawableAstToDescriptor(ast, ctx) {
        if (!ast) return null;

        if (ast.type === 'shape') {
            const desc = {
                kind: 'shape',
                shape: getAttr(ast.attributes, 'shape') || 'rectangle'
            };

            for (const child of ast.children || []) {
                const a = child.attributes || {};
                if (child.type === 'solid') {
                    const c = getAttr(a, 'color');
                    if (c) desc.solidColor = this._resolveColor(c);
                } else if (child.type === 'stroke') {
                    const c = getAttr(a, 'color');
                    const w = getAttr(a, 'width');
                    const dashW = getAttr(a, 'dashWidth');
                    const dashGap = getAttr(a, 'dashGap');
                    desc.stroke = {
                        color: c ? this._resolveColor(c) : '#000000',
                        width: w ? parseDimensionValue(w, this.resolver) : '1dp',
                        dashWidth: dashW ? parseDimensionValue(dashW, this.resolver) : undefined,
                        dashGap: dashGap ? parseDimensionValue(dashGap, this.resolver) : undefined
                    };
                } else if (child.type === 'corners') {
                    const radius = getAttr(a, 'radius');
                    const tl = getAttr(a, 'topLeftRadius');
                    const tr = getAttr(a, 'topRightRadius');
                    const bl = getAttr(a, 'bottomLeftRadius');
                    const br = getAttr(a, 'bottomRightRadius');
                    desc.corners = {
                        radius: radius ? parseDimensionValue(radius, this.resolver) : undefined,
                        topLeftRadius: tl ? parseDimensionValue(tl, this.resolver) : undefined,
                        topRightRadius: tr ? parseDimensionValue(tr, this.resolver) : undefined,
                        bottomLeftRadius: bl ? parseDimensionValue(bl, this.resolver) : undefined,
                        bottomRightRadius: br ? parseDimensionValue(br, this.resolver) : undefined
                    };
                } else if (child.type === 'gradient') {
                    const startColor = getAttr(a, 'startColor');
                    const centerColor = getAttr(a, 'centerColor');
                    const endColor = getAttr(a, 'endColor');
                    desc.gradient = {
                        type: getAttr(a, 'type') || 'linear',
                        angle: parseFloat(getAttr(a, 'angle') || '0') || 0,
                        startColor: startColor ? this._resolveColor(startColor) : undefined,
                        centerColor: centerColor ? this._resolveColor(centerColor) : undefined,
                        endColor: endColor ? this._resolveColor(endColor) : undefined
                    };
                } else if (child.type === 'padding') {
                    desc.padding = {
                        left: parseDimensionValue(getAttr(a, 'left') || '0dp', this.resolver),
                        top: parseDimensionValue(getAttr(a, 'top') || '0dp', this.resolver),
                        right: parseDimensionValue(getAttr(a, 'right') || '0dp', this.resolver),
                        bottom: parseDimensionValue(getAttr(a, 'bottom') || '0dp', this.resolver)
                    };
                } else if (child.type === 'size') {
                    const w = getAttr(a, 'width');
                    const h = getAttr(a, 'height');
                    desc.size = {
                        width: w ? parseDimensionValue(w, this.resolver) : undefined,
                        height: h ? parseDimensionValue(h, this.resolver) : undefined
                    };
                }
            }
            return desc;
        }

        if (ast.type === 'vector') {
            const a = ast.attributes || {};
            const paths = [];
            const collectPaths = (node) => {
                for (const c of node.children || []) {
                    if (c.type === 'path') {
                        const pa = c.attributes || {};
                        const fill = getAttr(pa, 'fillColor');
                        const stroke = getAttr(pa, 'strokeColor');
                        paths.push({
                            pathData: getAttr(pa, 'pathData') || '',
                            fillColor: fill ? this._resolveColor(fill) : null,
                            strokeColor: stroke ? this._resolveColor(stroke) : null,
                            strokeWidth: parseFloat(getAttr(pa, 'strokeWidth') || '0') || 0,
                            fillAlpha: getAttr(pa, 'fillAlpha') !== undefined ? parseFloat(getAttr(pa, 'fillAlpha')) : 1,
                            strokeAlpha: getAttr(pa, 'strokeAlpha') !== undefined ? parseFloat(getAttr(pa, 'strokeAlpha')) : 1
                        });
                    } else if (c.type === 'group') {
                        collectPaths(c);
                    }
                }
            };
            collectPaths(ast);
            const tint = getAttr(a, 'tint');
            return {
                kind: 'vector',
                width: parseDimensionValue(getAttr(a, 'width') || '24dp', this.resolver),
                height: parseDimensionValue(getAttr(a, 'height') || '24dp', this.resolver),
                viewportWidth: parseFloat(getAttr(a, 'viewportWidth') || '24') || 24,
                viewportHeight: parseFloat(getAttr(a, 'viewportHeight') || '24') || 24,
                tint: tint ? this._resolveColor(tint) : null,
                paths
            };
        }

        if (ast.type === 'selector' || ast.type === 'ripple') {
            const items = [];
            for (const c of ast.children || []) {
                if (c.type === 'item') {
                    const drawableAttr = getAttr(c.attributes, 'drawable');
                    let childDesc = null;
                    if (drawableAttr) {
                        if (this._looksLikeColorOrRef(drawableAttr)) {
                            childDesc = { kind: 'color', color: this._resolveColor(drawableAttr) };
                        } else if (this._looksLikeDrawableRef(drawableAttr)) {
                            const refKey = await this._registerDrawable(drawableAttr, ctx);
                            childDesc = refKey ? { kind: 'ref', key: refKey } : null;
                        }
                    } else if (c.children?.[0]) {
                        childDesc = await this._drawableAstToDescriptor(c.children[0], ctx);
                    }
                    if (childDesc) {
                        const isDefault =
                            getAttr(c.attributes, 'state_pressed') !== 'true' &&
                            getAttr(c.attributes, 'state_focused') !== 'true' &&
                            getAttr(c.attributes, 'state_selected') !== 'true' &&
                            getAttr(c.attributes, 'state_enabled') !== 'false';
                        items.push({ isDefault, drawable: childDesc });
                    }
                }
            }
            const preferred = items.find((i) => i.isDefault) || items[0];
            return {
                kind: 'selector',
                color: ast.type === 'ripple' && getAttr(ast.attributes, 'color')
                    ? this._resolveColor(getAttr(ast.attributes, 'color'))
                    : undefined,
                defaultDrawable: preferred?.drawable || null,
                items
            };
        }

        if (ast.type === 'layer-list') {
            const layers = [];
            for (const c of ast.children || []) {
                if (c.type !== 'item') continue;
                const a = c.attributes || {};
                const drawableAttr = getAttr(a, 'drawable');
                let childDesc = null;
                if (drawableAttr) {
                    if (this._looksLikeColorOrRef(drawableAttr)) {
                        childDesc = { kind: 'color', color: this._resolveColor(drawableAttr) };
                    } else if (this._looksLikeDrawableRef(drawableAttr)) {
                        const refKey = await this._registerDrawable(drawableAttr, ctx);
                        childDesc = refKey ? { kind: 'ref', key: refKey } : null;
                    }
                } else if (c.children?.[0]) {
                    childDesc = await this._drawableAstToDescriptor(c.children[0], ctx);
                }
                if (childDesc) {
                    layers.push({
                        drawable: childDesc,
                        insetLeft: parseDimensionValue(getAttr(a, 'left') || '0dp', this.resolver),
                        insetTop: parseDimensionValue(getAttr(a, 'top') || '0dp', this.resolver),
                        insetRight: parseDimensionValue(getAttr(a, 'right') || '0dp', this.resolver),
                        insetBottom: parseDimensionValue(getAttr(a, 'bottom') || '0dp', this.resolver)
                    });
                }
            }
            return { kind: 'layer-list', layers };
        }

        if (ast.type === 'color') {
            const c = getAttr(ast.attributes, 'color');
            if (c) return { kind: 'color', color: this._resolveColor(c) };
        }

        return null;
    }
}
