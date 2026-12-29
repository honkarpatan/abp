/**
 * Adapts measured native Android ViewTree bounds returned by the XHLN companion server
 * into the `nodeMap` shape consumed by `BlueprintRenderer`.
 *
 * This allows Blueprint mode (constraint lines, anchors, chains, guidelines, barriers)
 * to draw directly over pixel-accurate native Android measurements.
 */

export function flattenNativeNodes(rootOrList) {
    const out = [];
    const visit = (node, parentId = null) => {
        if (!node || typeof node !== 'object') return;
        out.push({ ...node, parentNodeId: parentId });
        if (Array.isArray(node.children)) {
            for (const child of node.children) {
                visit(child, node.nodeId || node.androidId || null);
            }
        }
    };
    if (Array.isArray(rootOrList)) {
        for (const item of rootOrList) visit(item, null);
    } else if (rootOrList) {
        visit(rootOrList, null);
    }
    return out;
}

/**
 * Builds a `BlueprintRenderer`-compatible `nodeMap` using native bounds + XML constraint metadata.
 */
export function buildBlueprintNodeMap(nativeNodes, nodeIndex = new Map()) {
    const nodeMap = new Map();
    const list = flattenNativeNodes(nativeNodes);

    for (const native of list) {
        const meta = nodeIndex.get(native.nodeId) || null;
        const attrs = meta?.rawAttributes || meta?.resolvedAttributes || {};
        const key = native.androidId || native.nodeId;
        if (!key) continue;

        const bounds = native.boundsDp || native.bounds || { x: 0, y: 0, width: 0, height: 0 };
        const type = native.type || meta?.type || 'View';
        const shortType = type.split('.').pop();
        const isGuideline = shortType === 'Guideline';

        nodeMap.set(key, {
            node: {
                type,
                attributes: attrs
            },
            x: Number(bounds.x) || 0,
            y: Number(bounds.y) || 0,
            w: Number(bounds.width) || 0,
            h: Number(bounds.height) || 0,
            baseline: Number.isFinite(Number(native.baselineDp ?? native.baseline))
                ? Number(native.baselineDp ?? native.baseline)
                : (Number(bounds.height) || 0) * 0.8,
            isGone: native.visibility === 'gone',
            isGuideline,
            guideX: isGuideline && Number(bounds.width) <= 2 ? Number(bounds.x) || 0 : undefined,
            guideY: isGuideline && Number(bounds.height) <= 2 ? Number(bounds.y) || 0 : undefined,
            inHorizontalChain: Boolean(native.inHorizontalChain),
            inVerticalChain: Boolean(native.inVerticalChain),
            nativeBounds: native
        });
    }

    return nodeMap;
}

/**
 * Creates a lightweight solver-compatible shim object for `BlueprintRenderer.enableBlueprint()`.
 */
export function createBlueprintSolverShim(nativeNodes, nodeIndex = new Map()) {
    return {
        nodeMap: buildBlueprintNodeMap(nativeNodes, nodeIndex),
        isNative: true
    };
}
