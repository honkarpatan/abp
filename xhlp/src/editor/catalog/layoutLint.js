/**
 * Pure XML layout linter for the Problems tab (no DOM dependency).
 * Checks: duplicate IDs, missing constraint targets, unconstrained views in ConstraintLayout,
 * ScrollView/NestedScrollView/HorizontalScrollView > 1 direct child, TableRow outside TableLayout,
 * and ConstraintLayout helpers outside ConstraintLayout.
 */
import { buildSourceMap, stripIdPrefix } from '../source/sourceMap.js';

const SCROLL_CONTAINERS = new Set(['ScrollView', 'NestedScrollView', 'HorizontalScrollView']);
const CL_HELPERS = new Set(['Guideline', 'Barrier', 'Group', 'Flow', 'Layer', 'Placeholder']);
const CONSTRAINT_ATTRS = [
    'app:layout_constraintStart_toStartOf', 'app:layout_constraintStart_toEndOf',
    'app:layout_constraintLeft_toLeftOf', 'app:layout_constraintLeft_toRightOf',
    'app:layout_constraintEnd_toStartOf', 'app:layout_constraintEnd_toEndOf',
    'app:layout_constraintRight_toLeftOf', 'app:layout_constraintRight_toRightOf',
    'app:layout_constraintTop_toTopOf', 'app:layout_constraintTop_toBottomOf',
    'app:layout_constraintBottom_toTopOf', 'app:layout_constraintBottom_toBottomOf',
    'app:layout_constraintBaseline_toBaselineOf', 'app:layout_constraintCircle',
];

export function lintLayoutXml(xml) {
    const map = buildSourceMap(String(xml || ''));
    const issues = [];
    if (!map.root) return issues;

    const nodes = [...new Set(map.byPath.values())];
    const idCounts = new Map();
    nodes.forEach((n) => {
        if (n.id) idCounts.set(n.id, (idCounts.get(n.id) || 0) + 1);
    });

    const knownIds = new Set(idCounts.keys());

    nodes.forEach((n) => {
        const a = n.attrs || {};
        const parent = n.parentPath ? map.byPath.get(n.parentPath) : null;
        const parentShort = parent?.shortTag || '';

        if (n.id && idCounts.get(n.id) > 1) {
            issues.push({
                severity: 'error',
                code: 'duplicate-id',
                path: n.path,
                id: n.id,
                message: `Duplicate id "@+id/${n.id}"`,
            });
        }

        if (SCROLL_CONTAINERS.has(n.shortTag) && (n.children?.length || 0) > 1) {
            issues.push({
                severity: 'error',
                code: 'scroll-multi-child',
                path: n.path,
                id: n.id || null,
                message: `${n.shortTag} has ${n.children.length} direct children (Android allows 1). Wrap in LinearLayout.`,
                quickFix: 'wrap-scroll-children',
            });
        }

        if (n.shortTag === 'TableRow' && parentShort && parentShort !== 'TableLayout') {
            issues.push({
                severity: 'warning',
                code: 'tablerow-parent',
                path: n.path,
                id: n.id || null,
                message: `TableRow should be inside TableLayout (currently in ${parentShort}).`,
            });
        }

        if (CL_HELPERS.has(n.shortTag) && parentShort && parentShort !== 'ConstraintLayout' && parentShort !== 'MotionLayout') {
            issues.push({
                severity: 'warning',
                code: 'helper-parent',
                path: n.path,
                id: n.id || null,
                message: `${n.shortTag} only works inside ConstraintLayout / MotionLayout.`,
            });
        }

        if (parentShort === 'ConstraintLayout' || parentShort === 'MotionLayout') {
            if (!CL_HELPERS.has(n.shortTag)) {
                const hasAnyConstraint = CONSTRAINT_ATTRS.some((k) => Boolean(a[k]));
                if (!hasAnyConstraint) {
                    issues.push({
                        severity: 'warning',
                        code: 'unconstrained',
                        path: n.path,
                        id: n.id || null,
                        message: `${n.shortTag}${n.id ? ` (@id/${n.id})` : ''} has no constraints — jumps to (0,0) at runtime.`,
                    });
                }
            }

            CONSTRAINT_ATTRS.forEach((k) => {
                const raw = a[k];
                if (!raw || raw === 'parent') return;
                const ref = stripIdPrefix(raw);
                if (ref && !knownIds.has(ref)) {
                    issues.push({
                        severity: 'error',
                        code: 'missing-target',
                        path: n.path,
                        id: n.id || null,
                        message: `${k.replace('app:', '')} references missing @id/${ref}.`,
                    });
                }
            });
        }
    });

    return issues;
}
