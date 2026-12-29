/**
 * Pure, DOM-free helpers for:
 *  - Sanitizing Android resource names (snake_case, lowercase [a-z0-9_])
 *  - Building & parsing `<shape>` XML drawables (border radius, fill, stroke, padding)
 *  - Attribute name & value completion inside the Attributes Panel
 */
import { getAttrSchemaForNode } from './attrSchema.js';

const EXTRA_COMPLETION_ATTRS = [
    { xmlAttr: 'app:cornerRadius', type: 'dimen', section: 'own', doc: 'MaterialButton corner radius' },
    { xmlAttr: 'app:cardCornerRadius', type: 'dimen', section: 'own', doc: 'CardView corner radius' },
    { xmlAttr: 'app:strokeColor', type: 'color', section: 'own', doc: 'Outline stroke color' },
    { xmlAttr: 'app:strokeWidth', type: 'dimen', section: 'own', doc: 'Outline stroke width' },
    { xmlAttr: 'app:cardElevation', type: 'dimen', section: 'own', doc: 'Card elevation shadow' },
    { xmlAttr: 'app:cardBackgroundColor', type: 'color', section: 'own', doc: 'Card fill color' },
    { xmlAttr: 'app:backgroundTint', type: 'color', section: 'common', doc: 'Tint applied to view background' },
    { xmlAttr: 'app:rippleColor', type: 'color', section: 'own', doc: 'Touch ripple color' },
    { xmlAttr: 'app:icon', type: 'drawable', section: 'own', doc: 'Icon drawable resource' },
    { xmlAttr: 'app:iconTint', type: 'color', section: 'own', doc: 'Icon tint color' },
    { xmlAttr: 'app:srcCompat', type: 'drawable', section: 'own', doc: 'Vector-safe image source' },
    { xmlAttr: 'app:tint', type: 'color', section: 'own', doc: 'Image tint color' },
    { xmlAttr: 'app:boxCornerRadiusTopStart', type: 'dimen', section: 'own', doc: 'TextInputLayout top-start radius' },
    { xmlAttr: 'app:boxCornerRadiusTopEnd', type: 'dimen', section: 'own', doc: 'TextInputLayout top-end radius' },
    { xmlAttr: 'app:boxStrokeColor', type: 'color', section: 'own', doc: 'TextInputLayout stroke color' },
    { xmlAttr: 'app:chipCornerRadius', type: 'dimen', section: 'own', doc: 'Chip corner radius' },
    { xmlAttr: 'app:layout_constraintDimensionRatio', type: 'string', section: 'layout', doc: 'Aspect ratio e.g. 16:9 or H,1:1' },
    { xmlAttr: 'android:background', type: 'drawable|color', section: 'common', doc: 'Color or @drawable/ background' },
    { xmlAttr: 'android:backgroundTint', type: 'color', section: 'common', doc: 'Tint color for background' },
    { xmlAttr: 'android:foreground', type: 'drawable|color', section: 'common', doc: 'Foreground overlay drawable' },
    { xmlAttr: 'android:elevation', type: 'dimen', section: 'common', doc: 'Material shadow depth' },
    { xmlAttr: 'android:paddingHorizontal', type: 'dimen', section: 'common', doc: 'Start & end padding' },
    { xmlAttr: 'android:paddingVertical', type: 'dimen', section: 'common', doc: 'Top & bottom padding' },
    { xmlAttr: 'android:layout_marginHorizontal', type: 'dimen', section: 'layout', doc: 'Start & end margin' },
    { xmlAttr: 'android:layout_marginVertical', type: 'dimen', section: 'layout', doc: 'Top & bottom margin' },
    { xmlAttr: 'android:fontFamily', type: 'string', section: 'text', doc: 'Font family (sans-serif, monospace, @font/)' },
    { xmlAttr: 'android:letterSpacing', type: 'float', section: 'text', doc: 'Tracking in em (e.g. 0.02)' },
    { xmlAttr: 'android:lineSpacingExtra', type: 'dimen', section: 'text', doc: 'Extra space between lines' },
    { xmlAttr: 'android:maxLines', type: 'int', section: 'text', doc: 'Maximum visible lines' },
    { xmlAttr: 'android:ellipsize', type: 'enum', values: ['none', 'start', 'middle', 'end', 'marquee'], section: 'text', doc: 'Overflow truncation mode' },
    { xmlAttr: 'android:textAllCaps', type: 'bool', section: 'text', doc: 'Force uppercase label' },
    { xmlAttr: 'android:hint', type: 'string', section: 'text', doc: 'Input hint placeholder' },
    { xmlAttr: 'android:inputType', type: 'string', section: 'text', doc: 'Keyboard/input mode' },
    { xmlAttr: 'android:clipToOutline', type: 'bool', section: 'common', doc: 'Clip child content to background outline' },
    { xmlAttr: 'android:clickable', type: 'bool', section: 'common', doc: 'Accept click events' },
    { xmlAttr: 'android:focusable', type: 'bool', section: 'common', doc: 'Accept input focus' },
    { xmlAttr: 'android:contentDescription', type: 'string', section: 'common', doc: 'Accessibility label' },
    { xmlAttr: 'tools:text', type: 'string', section: 'design', doc: 'Design-time preview text only' },
    { xmlAttr: 'tools:src', type: 'drawable', section: 'design', doc: 'Design-time preview image only' },
    { xmlAttr: 'tools:visibility', type: 'enum', values: ['visible', 'invisible', 'gone'], section: 'design', doc: 'Design-time preview visibility' },
];

const BUILTIN_COMMON_DRAWABLES = [
    'ic_menu_add', 'ic_menu_camera', 'ic_menu_close_clear_cancel', 'ic_menu_delete',
    'ic_menu_edit', 'ic_menu_gallery', 'ic_menu_info_details', 'ic_menu_manage',
    'ic_menu_more', 'ic_menu_mylocation', 'ic_menu_save', 'ic_menu_search',
    'ic_menu_send', 'ic_menu_share', 'ic_menu_upload', 'ic_menu_view',
    'ic_dialog_alert', 'ic_dialog_email', 'ic_dialog_info', 'ic_input_add',
    'btn_star_big_on', 'btn_star_big_off', 'checkbox_on_background', 'checkbox_off_background',
];

export const SYSTEM_DRAWABLE_PRESETS = BUILTIN_COMMON_DRAWABLES.map((name) => ({
    name,
    ref: `@android:drawable/${name}`,
    source: 'android',
}));

export function sanitizeResName(raw, fallback = 'rounded_bg') {
    const base = String(raw || '')
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .replace(/_+/g, '_');
    if (!base) return fallback;
    return /^[0-9]/.test(base) ? `res_${base}` : base;
}

export function buildShapeDrawableXml({
    shape = 'rectangle',
    radiusDp = 12,
    corners = null,
    fillColor = '#FFFFFF',
    strokeColor = '',
    strokeWidthDp = 0,
    paddingDp = 0,
    gradient = null,
} = {}) {
    const validShape = ['rectangle', 'oval', 'line', 'ring'].includes(shape) ? shape : 'rectangle';
    const r = Math.max(0, Math.round(Number(radiusDp) || 0));
    const sw = Math.max(0, Number(strokeWidthDp) || 0);
    const pad = Math.max(0, Math.round(Number(paddingDp) || 0));

    const lines = [
        '<?xml version="1.0" encoding="utf-8"?>',
        `<shape xmlns:android="http://schemas.android.com/apk/res/android"`,
        `    android:shape="${validShape}">`,
    ];

    if (gradient && gradient.startColor && gradient.endColor) {
        const angle = Number.isFinite(Number(gradient.angle)) ? Math.round(Number(gradient.angle)) : 0;
        const center = gradient.centerColor ? `\n        android:centerColor="${gradient.centerColor}"` : '';
        lines.push(`    <gradient\n        android:angle="${angle}"\n        android:startColor="${gradient.startColor}"${center}\n        android:endColor="${gradient.endColor}" />`);
    } else if (fillColor) {
        lines.push(`    <solid android:color="${fillColor}" />`);
    }

    if (validShape === 'rectangle') {
        if (corners && (corners.topLeft || corners.topRight || corners.bottomLeft || corners.bottomRight)) {
            lines.push(
                `    <corners\n        android:topLeftRadius="${Math.max(0, Math.round(Number(corners.topLeft) || 0))}dp"\n        android:topRightRadius="${Math.max(0, Math.round(Number(corners.topRight) || 0))}dp"\n        android:bottomLeftRadius="${Math.max(0, Math.round(Number(corners.bottomLeft) || 0))}dp"\n        android:bottomRightRadius="${Math.max(0, Math.round(Number(corners.bottomRight) || 0))}dp" />`,
            );
        } else if (r > 0) {
            lines.push(`    <corners android:radius="${r}dp" />`);
        }
    }

    if (strokeColor && sw > 0) {
        lines.push(`    <stroke\n        android:width="${sw}dp"\n        android:color="${strokeColor}" />`);
    }

    if (pad > 0) {
        lines.push(`    <padding\n        android:left="${pad}dp"\n        android:top="${pad}dp"\n        android:right="${pad}dp"\n        android:bottom="${pad}dp" />`);
    }

    lines.push('</shape>');
    return `${lines.join('\n')}\n`;
}

export function parseShapeDrawableXml(xml) {
    const src = String(xml || '');
    if (!/<shape\b/i.test(src)) return null;
    const shapeMatch = src.match(/android:shape\s*=\s*"([^"]+)"/i);
    const radiusMatch = src.match(/<corners[^>]*android:radius\s*=\s*"([\d.]+)/i);
    const solidMatch = src.match(/<solid[^>]*android:color\s*=\s*"([^"]+)"/i);
    const strokeBlock = src.match(/<stroke\b[^>]*>/i)?.[0] || '';
    const strokeW = strokeBlock.match(/android:width\s*=\s*"([\d.]+)/i);
    const strokeC = strokeBlock.match(/android:color\s*=\s*"([^"]+)"/i);
    const padBlock = src.match(/<padding\b[^>]*>/i)?.[0] || '';
    const padL = padBlock.match(/android:left\s*=\s*"([\d.]+)/i);
    return {
        shape: shapeMatch ? shapeMatch[1] : 'rectangle',
        radiusDp: radiusMatch ? Math.round(parseFloat(radiusMatch[1])) : 0,
        fillColor: solidMatch ? solidMatch[1] : '',
        strokeColor: strokeC ? strokeC[1] : '',
        strokeWidthDp: strokeW ? parseFloat(strokeW[1]) : 0,
        paddingDp: padL ? Math.round(parseFloat(padL[1])) : 0,
    };
}

export function suggestAttributes({ query = '', tag = 'View', parentTag = null, existingAttrs = {}, limit = 24 } = {}) {
    const schema = getAttrSchemaForNode(tag, parentTag);
    const byKey = new Map();

    const add = (item) => {
        if (!item?.xmlAttr) return;
        const xmlAttr = item.xmlAttr;
        if (!byKey.has(xmlAttr)) {
            byKey.set(xmlAttr, {
                xmlAttr,
                name: item.name || xmlAttr.split(':').pop(),
                type: item.type || 'string',
                values: item.values || null,
                section: item.section || 'common',
                doc: item.doc || '',
                applied: Boolean(existingAttrs && existingAttrs[xmlAttr] !== undefined),
            });
        }
    };

    (schema?.allAttrs || []).forEach(add);
    EXTRA_COMPLETION_ATTRS.forEach(add);

    const q = String(query || '').trim().toLowerCase();
    const list = [...byKey.values()];
    if (!q) {
        return list.sort((a, b) => Number(a.applied) - Number(b.applied)).slice(0, limit);
    }

    const qShort = q.includes(':') ? q.split(':').pop() : q;
    const scored = [];
    for (const item of list) {
        const full = item.xmlAttr.toLowerCase();
        const short = item.name.toLowerCase();
        let score = 0;
        if (full === q || short === qShort) score = 100;
        else if (short.startsWith(qShort)) score = 80;
        else if (full.startsWith(q)) score = 70;
        else if (short.includes(qShort)) score = 50;
        else if (full.includes(q) || (item.doc || '').toLowerCase().includes(q)) score = 30;
        if (score > 0) scored.push({ item, score: score - (item.applied ? 5 : 0) });
    }
    return scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name)).slice(0, limit).map((s) => s.item);
}

export function suggestAttrValues(xmlAttr, { schema = null, drawables = [], colors = [], strings = [], dimens = [], styles = [], layouts = [], menus = [], fonts = [], limit = 24 } = {}) {
    const raw = String(xmlAttr || '').trim();
    const short = raw.split(':').pop();
    const match = (schema?.allAttrs || []).find((a) => a.xmlAttr === raw || a.name === short)
        || EXTRA_COMPLETION_ATTRS.find((a) => a.xmlAttr === raw || a.name === short);

    if (short === 'layout_width' || short === 'layout_height') {
        const dRefs = dimens.slice(0, 6).map((d) => (String(d).startsWith('@') ? d : `@dimen/${d}`));
        return ['wrap_content', 'match_parent', '0dp', '48dp', '120dp', '200dp', ...dRefs];
    }
    if (/textSize/i.test(short)) {
        const dRefs = dimens.slice(0, 6).map((d) => (String(d).startsWith('@') ? d : `@dimen/${d}`));
        return ['12sp', '14sp', '16sp', '18sp', '20sp', '24sp', ...dRefs];
    }
    if (short === 'lineHeight') return ['18sp', '20sp', '22sp', '24sp', '28sp', '32sp', '36sp', '40sp', ...dimens.slice(0, 6).map((d) => (String(d).startsWith('@') ? d : `@dimen/${d}`))];
    if (short === 'textDirection') return ['ltr', 'rtl', 'firstStrong', 'anyRtl', 'locale', 'firstStrongLtr', 'firstStrongRtl', 'inherit'];
    if (short === 'textAlignment') return ['textStart', 'textEnd', 'center', 'viewStart', 'viewEnd', 'gravity', 'inherit'];
    if (short === 'rotation' || short === 'rotationX' || short === 'rotationY') return ['0', '15', '45', '90', '180', '270', '-15', '-45', '-90'];
    if (short === 'scaleX' || short === 'scaleY') return ['1', '0.5', '0.75', '0.9', '1.1', '1.25', '1.5', '2', '-1'];
    if (short === 'alpha') return ['1', '0.9', '0.8', '0.6', '0.5', '0.3', '0.1', '0'];
    if (/^(translation[XYZ]|transformPivot[XY]|pivot[XY])$/i.test(short)) return ['0dp', '4dp', '8dp', '12dp', '16dp', '24dp', '-8dp', '-16dp'];
    if (short === 'letterSpacing') return ['0', '0.01', '0.02', '0.05', '0.1', '-0.02'];
    if (short === 'lineSpacingMultiplier') return ['1.0', '1.15', '1.2', '1.35', '1.5', '2.0'];
    if (match?.values?.length) return match.values.slice(0, Math.max(12, limit));
    const type = match?.type || '';
    if (type === 'bool') return ['true', 'false'];
    if (type.includes('drawable') || /^(background|foreground|src|srcCompat|icon|drawable(Start|End|Top|Bottom|Left|Right)|thumb|track|progressDrawable|indeterminateDrawable|popupBackground|button|divider|listSelector|checkMark|errorIconDrawable|endIconDrawable|startIconDrawable)$/i.test(short)) {
        const refs = drawables.slice(0, limit).map((d) => (typeof d === 'string' ? (d.startsWith('@') ? d : `@drawable/${d}`) : d.ref));
        return [...refs, '@android:color/transparent'];
    }
    if (type === 'color' || /(color|tint|scrim)$/i.test(short)) {
        const cRefs = colors.slice(0, limit).map((c) => (c.startsWith('@') || c.startsWith('#') || c.startsWith('?') ? c : `@color/${c}`));
        return [...cRefs, '#FFFFFF', '#000000', '#1F6FEB', '#10B981', '#EF4444', 'transparent'];
    }
    if (type === 'dimen' || /(padding|margin|radius|elevation|width|height|size|stroke|spacing|inset)/i.test(short)) {
        const dRefs = dimens.slice(0, 8).map((d) => (String(d).startsWith('@') ? d : `@dimen/${d}`));
        return ['0dp', '4dp', '8dp', '12dp', '16dp', '24dp', '32dp', ...dRefs];
    }
    if (short === 'scaleType') return ['centerCrop', 'fitCenter', 'centerInside', 'fitXY', 'center', 'fitStart', 'fitEnd', 'matrix'];
    if (short === 'gravity' || short === 'layout_gravity' || short === 'foregroundGravity') return ['center', 'center_vertical', 'center_horizontal', 'start', 'end', 'top', 'bottom', 'fill'];
    if (short === 'textStyle') return ['normal', 'bold', 'italic', 'bold|italic'];
    if (short === 'fontFamily') {
        const fRefs = fonts.slice(0, 8).map((f) => (String(f).startsWith('@') ? f : `@font/${f}`));
        return [...fRefs, 'sans-serif', 'sans-serif-medium', 'sans-serif-light', 'sans-serif-thin', 'sans-serif-condensed', 'serif', 'monospace'];
    }
    if (short === 'fontFeatureSettings') return ['tnum', 'lnum', 'smcp', 'liga', 'dlig', 'kern'];
    if (short === 'ellipsize') return ['end', 'start', 'middle', 'marquee', 'none'];
    if (short === 'breakStrategy') return ['simple', 'high_quality', 'balanced'];
    if (short === 'hyphenationFrequency') return ['none', 'normal', 'full'];
    if (short === 'justificationMode') return ['none', 'inter_word'];
    if (short === 'autoLink') return ['none', 'web', 'email', 'phone', 'map', 'all'];
    if (short === 'autoSizeTextType') return ['none', 'uniform'];
    if (short === 'inputType') return ['text', 'textPersonName', 'textEmailAddress', 'textPassword', 'numberPassword', 'number', 'numberDecimal', 'phone', 'textUri', 'textMultiLine', 'textCapWords'];
    if (short === 'imeOptions') return ['actionDone', 'actionNext', 'actionSearch', 'actionSend', 'actionGo', 'actionNone'];
    if (short === 'visibility') return ['visible', 'invisible', 'gone'];
    if (short === 'importantForAccessibility') return ['auto', 'yes', 'no', 'noHideDescendants'];
    if (short === 'layerType') return ['none', 'software', 'hardware'];
    if (short === 'outlineProvider') return ['background', 'bounds', 'none', 'paddedBounds'];
    if (short === 'overScrollMode') return ['always', 'ifContentScrolls', 'never'];
    if (short === 'descendantFocusability') return ['beforeDescendants', 'afterDescendants', 'blocksDescendants'];
    if (short === 'text' || short === 'hint' || short === 'contentDescription' || short === 'title' || short === 'subtitle') {
        return strings.slice(0, limit).map((s) => (s.startsWith('@') ? s : `@string/${s}`));
    }
    if (short === 'menu') return menus.slice(0, limit).map((m) => (String(m).startsWith('@') ? m : `@menu/${m}`));
    if (short === 'layout') return layouts.slice(0, limit).map((l) => (String(l).startsWith('@') ? l : `@layout/${l}`));
    if (short === 'style' || short === 'theme' || short === 'popupTheme' || /Appearance$/i.test(short)) {
        return styles.slice(0, limit).map((s) => (String(s).startsWith('@') || String(s).startsWith('?') ? s : `@style/${s}`));
    }
    return [];
}
