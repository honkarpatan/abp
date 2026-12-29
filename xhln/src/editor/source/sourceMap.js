/**
 * Builds a path-indexed layout tree with exact character ranges from raw XML.
 * Preserves comments, formatting, and namespace metadata without re-serialization.
 */
import { tokenizeXml, parseAttrOffsets } from './tokenizer.js';

export function stripIdPrefix(raw) {
    if (!raw) return '';
    return String(raw).replace(/^@\+?id\//, '').trim();
}

export function buildSourceMap(xml, fileId = '') {
    const src = String(xml || '');
    const tokens = tokenizeXml(src);
    const stack = [];
    const byPath = new Map();
    const byId = new Map();
    let root = null;

    for (const tok of tokens) {
        if (tok.type === 'close') {
            for (let i = stack.length - 1; i >= 0; i--) {
                if (stack[i].tag === tok.tag) {
                    const closed = stack.splice(i, 1)[0];
                    closed.closeTagStart = tok.start;
                    closed.end = tok.end;
                    break;
                }
            }
            continue;
        }
        if (tok.type !== 'open') continue;

        const parent = stack[stack.length - 1] || null;
        const childIndex = parent ? parent.children.length : 0;
        const localPath = parent ? `${parent.localPath}.${childIndex}` : '0';
        const path = fileId ? `${fileId}:${localPath}` : localPath;
        const { attrs, ranges } = parseAttrOffsets(tok.rawAttrs, tok.rawAttrsStart);
        const id = stripIdPrefix(attrs['android:id'] || attrs.id);

        const node = {
            path,
            localPath,
            fileId,
            parentPath: parent ? parent.path : null,
            index: childIndex,
            tag: tok.tag,
            shortTag: tok.tag.split('.').pop(),
            id,
            attrs,
            attrRanges: ranges,
            children: [],
            start: tok.start,
            openTagEnd: tok.end,
            closeTagStart: tok.selfClosing ? tok.end : -1,
            end: tok.selfClosing ? tok.end : -1,
            selfClosing: tok.selfClosing,
            rawAttrsStart: tok.rawAttrsStart,
            rawAttrsEnd: tok.rawAttrsEnd,
        };

        byPath.set(path, node);
        byPath.set(localPath, node);
        if (id && !byId.has(id)) byId.set(id, node);

        if (parent) parent.children.push(node);
        else if (!root) root = node;

        if (!tok.selfClosing) stack.push(node);
    }

    return { src, fileId, root, byPath, byId };
}

export function normalizePath(path) {
    const raw = String(path || '0');
    const idx = raw.lastIndexOf(':');
    return idx >= 0 ? raw.slice(idx + 1) : raw;
}

export function findNodeByPath(mapOrRoot, path) {
    if (!mapOrRoot || !path) return null;
    if (mapOrRoot.byPath) {
        return mapOrRoot.byPath.get(path) || mapOrRoot.byPath.get(normalizePath(path)) || null;
    }
    const target = normalizePath(path);
    if (normalizePath(mapOrRoot.path) === target) return mapOrRoot;
    for (const c of mapOrRoot.children || []) {
        const hit = findNodeByPath(c, target);
        if (hit) return hit;
    }
    return null;
}

export function findNodeById(mapOrRoot, id) {
    const clean = stripIdPrefix(id);
    if (!mapOrRoot || !clean) return null;
    if (mapOrRoot.byId) return mapOrRoot.byId.get(clean) || null;
    if (mapOrRoot.id === clean) return mapOrRoot;
    for (const c of mapOrRoot.children || []) {
        const hit = findNodeById(c, clean);
        if (hit) return hit;
    }
    return null;
}

export function flattenTree(root, depth = 0, out = []) {
    if (!root) return out;
    out.push({ node: root, depth });
    for (const child of root.children || []) {
        flattenTree(child, depth + 1, out);
    }
    return out;
}

export function listSiblingTargets(map, path) {
    const node = findNodeByPath(map, path);
    if (!node) return ['parent'];
    const parent = node.parentPath ? findNodeByPath(map, node.parentPath) : null;
    const targets = ['parent'];
    if (parent) {
        for (const sib of parent.children || []) {
            if (sib.path !== node.path && sib.id) targets.push(sib.id);
        }
    }
    return targets;
}
