import { escapeAttr, escapeHtml } from '../utils/htmlUtils.js';
import { flattenNativeNodes } from '../blueprint/NativeBlueprintAdapter.js';

/**
 * Builds the zero-chrome HTML fragment for a native XHLN preview frame:
 *  - Displays the real Android PNG/WebP bitmap at exact viewport dp dimensions.
 *  - Overlays transparent hit-target / selection boxes positioned strictly from native `boundsDp`.
 *  - Ready for optimistic 60fps CSS `transform: translate(dx, dy)` drag-and-drop without network calls.
 */
export function buildNativeHtmlFragment(nativeResponse = {}, options = {}) {
    const viewport = nativeResponse.viewport || {};
    const widthDp = Number(viewport.widthDp || options.width || 360);
    const heightDp = Number(viewport.heightDp || options.height || 800);
    const mime = nativeResponse.bitmapMime || 'image/png';
    const base64 = nativeResponse.bitmapBase64 || '';
    const dataUrl = nativeResponse.bitmapDataUrl || (base64 ? `data:${mime};base64,${base64}` : '');

    const nodes = flattenNativeNodes(nativeResponse.nodes || []);
    const overlayBoxes = nodes
        .filter((n) => n && n.visibility !== 'gone')
        .map((n) => {
            const b = n.boundsDp || { x: 0, y: 0, width: 0, height: 0 };
            const idAttr = n.androidId ? ` id="${escapeAttr(n.androidId)}"` : '';
            const nodeIdAttr = n.nodeId ? ` data-xhln-node="${escapeAttr(n.nodeId)}"` : '';
            const typeAttr = ` data-xhln-type="${escapeAttr(n.type || 'View')}"`;
            const zIndex = Number.isFinite(Number(n.zOrder)) ? Math.round(Number(n.zOrder)) : 1;
            const style = [
                'position:absolute',
                `left:${Number(b.x) || 0}px`,
                `top:${Number(b.y) || 0}px`,
                `width:${Math.max(0, Number(b.width) || 0)}px`,
                `height:${Math.max(0, Number(b.height) || 0)}px`,
                `z-index:${zIndex}`,
                'box-sizing:border-box',
                'background:transparent',
                'pointer-events:auto'
            ].join(';');
            return `<div class="xhln-hit-node"${idAttr}${nodeIdAttr}${typeAttr} style="${style}"></div>`;
        })
        .join('\n');

    const imgTag = dataUrl
        ? `<img class="xhln-native-bitmap" src="${escapeAttr(dataUrl)}" alt="Native Android layout preview" draggable="false" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;display:block;pointer-events:none;user-select:none;" />`
        : `<div class="xhln-empty-bitmap" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:monospace;font-size:12px;color:#64748b;">No native bitmap returned</div>`;

    return `<div class="xhln-native-canvas" data-xhln-revision="${escapeAttr(String(nativeResponse.revision ?? 0))}" style="position:relative;width:${widthDp}px;height:${heightDp}px;overflow:hidden;background:transparent;">
${imgTag}
<div class="xhln-overlay-layer" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
${overlayBoxes}
</div>
</div>`;
}

/**
 * Wraps a native preview fragment into a standalone zero-chrome HTML5 document.
 */
export function buildNativeHtmlDocument(fragmentHtml, options = {}) {
    const title = escapeHtml(options.title || 'xhln native preview');
    const bg = options.darkMode ? '#121212' : '#ffffff';
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>${title}</title>
<style data-xhln-styles>
html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: ${escapeHtml(bg)}; overflow: hidden; }
.xhln-hit-node { outline: none; transition: outline-color 0.08s ease; }
.xhln-hit-node[data-xhln-selected="true"] { outline: 2px solid #2563eb; outline-offset: -1px; }
</style>
</head>
<body>
${fragmentHtml || ''}
</body>
</html>`;
}

/**
 * Attaches smooth 60fps optimistic drag-and-drop listeners onto a `.xhln-native-canvas` element.
 * - During `pointermove`: translates the selected overlay node + ghost border locally (zero server calls).
 * - On `pointerup`: invokes `onDrop({ nodeId, androidId, dx, dy, rect })` so the editor patches XML and asks the native server to remeasure.
 */
export function attachOptimisticDrag(canvasEl, { onSelect, onDragStart, onDragMove, onDrop } = {}) {
    if (!canvasEl || typeof canvasEl.addEventListener !== 'function') {
        return () => {};
    }

    let dragState = null;

    const clearSelected = () => {
        const prev = canvasEl.querySelectorAll?.('[data-xhln-selected="true"]') || [];
        for (const el of prev) el.removeAttribute('data-xhln-selected');
    };

    const handlePointerDown = (e) => {
        const target = e.target?.closest?.('.xhln-hit-node');
        if (!target) return;

        const nodeId = target.getAttribute('data-xhln-node') || null;
        const androidId = target.getAttribute('id') || null;
        const viewType = target.getAttribute('data-xhln-type') || 'View';

        clearSelected();
        target.setAttribute('data-xhln-selected', 'true');
        if (typeof onSelect === 'function') {
            onSelect({ nodeId, androidId, type: viewType, element: target });
        }

        const rect = target.getBoundingClientRect();
        dragState = {
            target,
            nodeId,
            androidId,
            type: viewType,
            startX: e.clientX,
            startY: e.clientY,
            dx: 0,
            dy: 0,
            moved: false,
            startRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
        };

        try { target.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
        if (typeof onDragStart === 'function') onDragStart(dragState);
    };

    const handlePointerMove = (e) => {
        if (!dragState) return;
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        dragState.dx = dx;
        dragState.dy = dy;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
            dragState.moved = true;
        }
        // Optimistic 60fps local transform — zero network call during drag
        dragState.target.style.transform = `translate(${dx}px, ${dy}px)`;
        if (typeof onDragMove === 'function') {
            onDragMove({ nodeId: dragState.nodeId, androidId: dragState.androidId, dx, dy });
        }
    };

    const handlePointerUp = () => {
        if (!dragState) return;
        const finalState = dragState;
        dragState = null;

        finalState.target.style.transform = '';
        if (finalState.moved && typeof onDrop === 'function') {
            onDrop({
                nodeId: finalState.nodeId,
                androidId: finalState.androidId,
                type: finalState.type,
                dx: Math.round(finalState.dx * 100) / 100,
                dy: Math.round(finalState.dy * 100) / 100,
                rect: finalState.startRect
            });
        }
    };

    canvasEl.addEventListener('pointerdown', handlePointerDown);
    canvasEl.addEventListener('pointermove', handlePointerMove);
    canvasEl.addEventListener('pointerup', handlePointerUp);
    canvasEl.addEventListener('pointercancel', handlePointerUp);

    return () => {
        canvasEl.removeEventListener('pointerdown', handlePointerDown);
        canvasEl.removeEventListener('pointermove', handlePointerMove);
        canvasEl.removeEventListener('pointerup', handlePointerUp);
        canvasEl.removeEventListener('pointercancel', handlePointerUp);
    };
}
