/**
 * ConstraintLayout anchor operations + cycle/conflict validation.
 */
import { buildSourceMap, findNodeByPath, stripIdPrefix } from '../source/sourceMap.js';
import { applyEdits, createSetAttrEdits } from '../source/patcher.js';

export const SIDE_ATTR_MAP = {
    top: ['app:layout_constraintTop_toTopOf', 'app:layout_constraintTop_toBottomOf'],
    bottom: ['app:layout_constraintBottom_toBottomOf', 'app:layout_constraintBottom_toTopOf'],
    start: ['app:layout_constraintStart_toStartOf', 'app:layout_constraintStart_toEndOf', 'app:layout_constraintLeft_toLeftOf', 'app:layout_constraintLeft_toRightOf'],
    end: ['app:layout_constraintEnd_toEndOf', 'app:layout_constraintEnd_toStartOf', 'app:layout_constraintRight_toRightOf', 'app:layout_constraintRight_toLeftOf'],
};

export const MARGIN_ATTR_MAP = {
    top: 'android:layout_marginTop',
    bottom: 'android:layout_marginBottom',
    start: 'android:layout_marginStart',
    end: 'android:layout_marginEnd',
};

export function validateConstraintTarget(xml, nodePath, side, target) {
    const map = buildSourceMap(xml);
    const node = findNodeByPath(map, nodePath);
    if (!node) return { ok: false, reason: 'Selected node not found' };
    const cleanTarget = stripIdPrefix(target);
    if (!cleanTarget) return { ok: false, reason: 'Empty constraint target' };
    if (cleanTarget === 'parent') return { ok: true };
    if (node.id && cleanTarget === node.id) {
        return { ok: false, reason: 'Cannot constrain a view to itself' };
    }

    const parent = node.parentPath ? findNodeByPath(map, node.parentPath) : null;
    const sibling = parent?.children?.find((c) => c.id === cleanTarget);
    if (!sibling) {
        return { ok: false, reason: `Target @id/${cleanTarget} is not a sibling` };
    }

    // Detect direct or indirect cycles along same axis
    if (node.id) {
        const isHorz = side === 'start' || side === 'end';
        const axisAttrs = isHorz
            ? [...SIDE_ATTR_MAP.start, ...SIDE_ATTR_MAP.end]
            : [...SIDE_ATTR_MAP.top, ...SIDE_ATTR_MAP.bottom];
        const visited = new Set([node.id]);
        let queue = [cleanTarget];
        while (queue.length > 0) {
            const cur = queue.shift();
            if (visited.has(cur)) continue;
            visited.add(cur);
            const curNode = parent.children.find((c) => c.id === cur);
            if (!curNode) continue;
            for (const a of axisAttrs) {
                const ref = stripIdPrefix(curNode.attrs[a]);
                if (!ref || ref === 'parent') continue;
                if (ref === node.id) {
                    return { ok: false, reason: `Circular constraint detected with @id/${cur}` };
                }
                if (!visited.has(ref)) queue.push(ref);
            }
        }
    }

    return { ok: true };
}

export function clearConstraintSide(xml, nodePath, side) {
    const attrs = SIDE_ATTR_MAP[side] || [];
    let out = xml;
    for (const a of attrs) {
        out = applyEdits(out, createSetAttrEdits(out, nodePath, a, ''));
    }
    return out;
}

export function setConstraintAnchor(xml, nodePath, side, target, relation = 'same', margin = null) {
    const check = validateConstraintTarget(xml, nodePath, side, target);
    if (!check.ok) return { xml, ok: false, reason: check.reason };

    const cleanTarget = stripIdPrefix(target);
    const refVal = cleanTarget === 'parent' ? 'parent' : `@id/${cleanTarget}`;
    const pair = {
        top: relation === 'opposite' ? 'app:layout_constraintTop_toBottomOf' : 'app:layout_constraintTop_toTopOf',
        bottom: relation === 'opposite' ? 'app:layout_constraintBottom_toTopOf' : 'app:layout_constraintBottom_toBottomOf',
        start: relation === 'opposite' ? 'app:layout_constraintStart_toEndOf' : 'app:layout_constraintStart_toStartOf',
        end: relation === 'opposite' ? 'app:layout_constraintEnd_toStartOf' : 'app:layout_constraintEnd_toEndOf',
    };
    const attrName = pair[side];
    if (!attrName) return { xml, ok: false, reason: `Unknown side: ${side}` };

    let out = clearConstraintSide(xml, nodePath, side);
    out = applyEdits(out, createSetAttrEdits(out, nodePath, attrName, refVal));
    if (margin !== null && margin !== undefined && MARGIN_ATTR_MAP[side]) {
        out = applyEdits(out, createSetAttrEdits(out, nodePath, MARGIN_ATTR_MAP[side], margin));
    }
    return { xml: out, ok: true };
}

export function setConstraintMargin(xml, nodePath, side, value) {
    const attr = MARGIN_ATTR_MAP[side];
    if (!attr) return xml;
    const norm = value === '' || value === null || value === undefined
        ? ''
        : (/^-?\d+(\.\d+)?$/.test(String(value).trim()) ? `${String(value).trim()}dp` : String(value).trim());
    return applyEdits(xml, createSetAttrEdits(xml, nodePath, attr, norm));
}

export function setConstraintBias(xml, nodePath, axis, bias) {
    const clamped = Math.max(0, Math.min(1, Number(bias)));
    const formatted = Number.isFinite(clamped) ? clamped.toFixed(2).replace(/\.?0+$/, '') : '0.5';
    const attr = axis === 'vertical'
        ? 'app:layout_constraintVertical_bias'
        : 'app:layout_constraintHorizontal_bias';
    return applyEdits(xml, createSetAttrEdits(xml, nodePath, attr, formatted === '0.5' ? '' : formatted));
}

export function clearAllConstraints(xml, nodePath) {
    let out = xml;
    for (const side of ['top', 'bottom', 'start', 'end']) {
        out = clearConstraintSide(out, nodePath, side);
    }
    out = applyEdits(out, createSetAttrEdits(out, nodePath, 'app:layout_constraintHorizontal_bias', ''));
    out = applyEdits(out, createSetAttrEdits(out, nodePath, 'app:layout_constraintVertical_bias', ''));
    return out;
}
