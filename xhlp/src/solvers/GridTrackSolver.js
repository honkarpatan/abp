/**
 * Cross-row constraint solver for Android GridLayout & TableLayout column/row tracks.
 *
 * Given a track count, available size, per-track weights, and explicit cell size constraints
 * ({ start, span, size }), solves exact track sizes using:
 *   1. Single-track lower bounds (span === 1).
 *   2. Iterative unique-unknown elimination on multi-track span equations (span > 1).
 *   3. Deficit distribution for remaining underdetermined spans.
 *   4. Remaining-space distribution across unweighted/weighted unsolved tracks when bounded.
 */
export function solveGridTracks({ count, availSize = 0, gap = 0, weights = [], constraints = [], hasBounded = false }) {
    const n = Math.max(1, count | 0);
    const active = constraints.filter((c) => c && c.span >= 1 && c.start >= 0 && c.start < n && c.size > 0);
    if (active.length === 0) {
        return { solved: false, tracks: null };
    }

    const tracks = new Array(n).fill(null);
    const clampedSpan = (c) => Math.min(c.span, n - c.start);
    const spanGap = (span) => Math.max(0, span - 1) * gap;

    // 1. Seed single-track constraints (max required width per column).
    for (const c of active) {
        if (clampedSpan(c) === 1) {
            const cur = tracks[c.start];
            tracks[c.start] = cur === null ? c.size : Math.max(cur, c.size);
        }
    }

    // 2. Iteratively solve multi-track span equations that have exactly 1 unknown track.
    let changed = true;
    let guard = 0;
    while (changed && guard++ < n * 4 + 8) {
        changed = false;
        for (const c of active) {
            const sp = clampedSpan(c);
            if (sp <= 1) continue;
            const target = Math.max(0, c.size - spanGap(sp));
            let knownSum = 0;
            const unknowns = [];
            for (let i = c.start; i < c.start + sp; i++) {
                if (tracks[i] === null) unknowns.push(i);
                else knownSum += tracks[i];
            }
            if (unknowns.length === 1) {
                const needed = Math.max(0, target - knownSum);
                tracks[unknowns[0]] = needed;
                changed = true;
            }
        }
    }

    // 3. Resolve remaining multi-track constraints that still have multiple unknowns.
    const multiUnsolved = active
        .filter((c) => {
            const sp = clampedSpan(c);
            if (sp <= 1) return false;
            for (let i = c.start; i < c.start + sp; i++) {
                if (tracks[i] === null) return true;
            }
            return false;
        })
        .sort((a, b) => clampedSpan(a) - clampedSpan(b));

    for (const c of multiUnsolved) {
        const sp = clampedSpan(c);
        const target = Math.max(0, c.size - spanGap(sp));
        let knownSum = 0;
        const unknowns = [];
        for (let i = c.start; i < c.start + sp; i++) {
            if (tracks[i] === null) unknowns.push(i);
            else knownSum += tracks[i];
        }
        if (unknowns.length === 0) continue;
        const rem = Math.max(0, target - knownSum);
        const wSum = unknowns.reduce((acc, idx) => acc + (weights[idx] > 0 ? weights[idx] : 0), 0);
        for (const idx of unknowns) {
            const share = wSum > 0 ? ((weights[idx] > 0 ? weights[idx] : 0) / wSum) : (1 / unknowns.length);
            tracks[idx] = rem * share;
        }
    }

    // 4. Fill any still-null tracks (never mentioned by any fixed constraint) using remaining space & weights.
    const stillNull = [];
    let knownTotal = 0;
    for (let i = 0; i < n; i++) {
        if (tracks[i] === null) stillNull.push(i);
        else knownTotal += tracks[i];
    }

    if (stillNull.length > 0) {
        const rem = hasBounded && availSize > 0 ? Math.max(0, availSize - knownTotal) : 0;
        const wSum = stillNull.reduce((acc, idx) => acc + (weights[idx] > 0 ? weights[idx] : 0), 0);
        if (rem > 0 && wSum > 0) {
            for (const idx of stillNull) {
                const w = weights[idx] > 0 ? weights[idx] : 0;
                tracks[idx] = rem * (w / wSum);
            }
        } else if (rem > 0) {
            for (const idx of stillNull) tracks[idx] = rem / stillNull.length;
        } else {
            // Leave unsolved tracks as null so caller can fall back to 'auto' if unbounded.
            return { solved: false, tracks };
        }
    }

    // 5. Ensure every multi-track span's lower bound is satisfied (in case fixed constraints disagreed).
    for (const c of active) {
        const sp = clampedSpan(c);
        if (sp <= 1) continue;
        const target = Math.max(0, c.size - spanGap(sp));
        let sum = 0;
        for (let i = c.start; i < c.start + sp; i++) sum += tracks[i];
        if (target > sum + 0.01) {
            const extra = (target - sum) / sp;
            for (let i = c.start; i < c.start + sp; i++) tracks[i] += extra;
        }
    }

    // 6. Round cleanly without drifting total width when sum matches availSize.
    const rounded = tracks.map((v) => Math.max(0, Math.round(v * 100) / 100));
    return { solved: true, tracks: rounded };
}
