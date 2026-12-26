/**
 * Android MeasureSpec mode constants matching View.MeasureSpec.
 */
export const MeasureSpecMode = Object.freeze({
    UNSPECIFIED: 0,
    EXACTLY: 1,
    AT_MOST: 2
});

export function makeMeasureSpec(size, mode = MeasureSpecMode.UNSPECIFIED) {
    return { size: Math.max(0, Number(size) || 0), mode };
}