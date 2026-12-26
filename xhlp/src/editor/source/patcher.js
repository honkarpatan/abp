/**
 * Pure TextEdit patcher: applies surgical {from, to, insert} edits against raw XML
 * so comments, CRLF, attribute order, and untouched lines remain byte-identical.
 */
import { buildSourceMap, findNodeByPath } from './sourceMap.js';

export function escapeXmlAttr(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function applyEdits(src, edits) {
    if (!Array.isArray(edits) || edits.length === 0) return String(src || '');
    const sorted = [...edits].sort((a, b) => b.from - a.from || b.to - a.to);
    let out = String(src || '');
    for (const edit of sorted) {
        out = out.slice(0, edit.from) + edit.insert + out.slice(edit.to);
    }
    return out;
}

function detectNewline(src) {
    return src.includes('\r\n') ? '\r\n' : '\n';
}

function detectLineIndent(src, pos) {
    const lineStart = src.lastIndexOf('\n', pos - 1) + 1;
    const m = src.slice(lineStart, pos).match(/^[ \t]*/);
    return m ? m[0] : '';
}

function detectIndentStep(src) {
    return /\n\t/.test(src) ? '\t' : '    ';
}

export function ensureNamespaceEdit(map, attrName) {
    const colon = attrName.indexOf(':');
    if (colon <= 0 || !map.root) return null;
    const prefix = attrName.slice(0, colon);
    const nsMap = {
        app: 'http://schemas.android.com/apk/res-auto',
        tools: 'http://schemas.android.com/tools',
        android: 'http://schemas.android.com/apk/res/android',
    };
    const uri = nsMap[prefix];
    const nsAttr = `xmlns:${prefix}`;
    if (!uri || map.root.attrs[nsAttr]) return null;

    const rawAttrs = map.src.slice(map.root.rawAttrsStart, map.root.rawAttrsEnd);
    const nl = detectNewline(map.src);
    const indentMatch = rawAttrs.match(/\r?\n([ \t]+)/);
    const sep = indentMatch ? `${nl}${indentMatch[1]}` : ' ';
    return { from: map.root.rawAttrsEnd, to: map.root.rawAttrsEnd, insert: `${sep}${nsAttr}="${uri}"` };
}

export function createSetAttrEdits(xml, path, attrName, value) {
    const map = buildSourceMap(xml);
    const node = findNodeByPath(map, path);
    if (!node) return [];

    const edits = [];
    const range = node.attrRanges[attrName];

    if (value === null || value === undefined || value === '') {
        if (range) edits.push({ from: range.fullStart, to: range.fullEnd, insert: '' });
        return edits;
    }

    const escaped = escapeXmlAttr(value);
    if (range) {
        edits.push({ from: range.valStart, to: range.valEnd, insert: escaped });
    } else {
        const nl = detectNewline(map.src);
        const rawAttrs = map.src.slice(node.rawAttrsStart, node.rawAttrsEnd);
        const indentMatch = rawAttrs.match(/\r?\n([ \t]+)/);
        const sep = indentMatch ? `${nl}${indentMatch[1]}` : ' ';
        edits.push({ from: node.rawAttrsEnd, to: node.rawAttrsEnd, insert: `${sep}${attrName}="${escaped}"` });
        const nsEdit = ensureNamespaceEdit(map, attrName);
        if (nsEdit) edits.push(nsEdit);
    }

    return edits;
}

export function createInsertChildEdits(xml, parentPath, snippet, index = -1) {
    const map = buildSourceMap(xml);
    const parent = findNodeByPath(map, parentPath) || map.root;
    if (!parent) return [];

    const nl = detectNewline(map.src);
    const baseIndent = detectLineIndent(map.src, parent.start);
    const step = detectIndentStep(map.src);
    const childIndent = baseIndent + step;
    const formatted = String(snippet)
        .trim()
        .split(/\r?\n/)
        .map((line) => childIndent + line)
        .join(nl);

    if (parent.selfClosing) {
        const openTag = map.src.slice(parent.start, parent.openTagEnd).replace(/\s*\/>$/, '>');
        const expanded = `${openTag}${nl}${formatted}${nl}${baseIndent}</${parent.tag}>`;
        return [{ from: parent.start, to: parent.end, insert: expanded }];
    }

    const clamped = index >= 0 && index < parent.children.length ? index : -1;
    if (clamped >= 0) {
        const ref = parent.children[clamped];
        const lineStart = map.src.lastIndexOf('\n', ref.start - 1) + 1;
        const pos = /^[ \t]*$/.test(map.src.slice(lineStart, ref.start)) ? lineStart : ref.start;
        return [{ from: pos, to: pos, insert: `${formatted}${nl}` }];
    }

    const closeStart = parent.closeTagStart >= 0 ? parent.closeTagStart : parent.end;
    const before = map.src.slice(0, closeStart);
    const needsLead = !before.endsWith('\n');
    return [{ from: closeStart, to: closeStart, insert: `${needsLead ? nl : ''}${formatted}${nl}${baseIndent}` }];
}

export function createRemoveNodeEdits(xml, path) {
    const map = buildSourceMap(xml);
    const node = findNodeByPath(map, path);
    if (!node || !node.parentPath || node.end < 0) return [];

    let from = node.start;
    let to = node.end;
    const lineStart = map.src.lastIndexOf('\n', from - 1);
    if (lineStart !== -1 && /^[ \t]*$/.test(map.src.slice(lineStart + 1, from))) {
        from = lineStart;
        if (map.src[from - 1] === '\r') from -= 1;
    }
    return [{ from, to, insert: '' }];
}

export function moveNodeTo(xml, fromPath, toParentPath, toIndex = -1) {
    const map = buildSourceMap(xml);
    const srcNode = findNodeByPath(map, fromPath);
    const targetParent = findNodeByPath(map, toParentPath);
    if (!srcNode || !targetParent || !srcNode.parentPath || srcNode.end < 0) return xml;
    if (srcNode.path === targetParent.path || targetParent.path.startsWith(`${srcNode.path}.`)) return xml;

    const rawIndent = detectLineIndent(map.src, srcNode.start);
    const rawSnippet = map.src
        .slice(srcNode.start, srcNode.end)
        .split(/\r?\n/)
        .map((line) => (line.startsWith(rawIndent) ? line.slice(rawIndent.length) : line))
        .join('\n');

    let adjustedIndex = toIndex;
    if (srcNode.parentPath === targetParent.path && toIndex > srcNode.index) {
        adjustedIndex = toIndex - 1;
    }

    const removed = applyEdits(xml, createRemoveNodeEdits(xml, fromPath));
    // Re-locate target parent path after removal if needed
    const nextParentMap = buildSourceMap(removed);
    let nextParentPath = targetParent.localPath;
    if (!findNodeByPath(nextParentMap, nextParentPath)) {
        if (targetParent.id) {
            const byId = nextParentMap.byId.get(targetParent.id);
            nextParentPath = byId ? byId.localPath : '0';
        } else {
            nextParentPath = '0';
        }
    }
    return applyEdits(removed, createInsertChildEdits(removed, nextParentPath, rawSnippet, adjustedIndex));
}

export function setAttr(xml, path, attrName, value) {
    return applyEdits(xml, createSetAttrEdits(xml, path, attrName, value));
}

export function insertChildAt(xml, parentPath, snippet, index = -1) {
    return applyEdits(xml, createInsertChildEdits(xml, parentPath, snippet, index));
}

export function removeNode(xml, path) {
    return applyEdits(xml, createRemoveNodeEdits(xml, path));
}
