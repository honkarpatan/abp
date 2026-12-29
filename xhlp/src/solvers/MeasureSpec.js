/**
 * Android MeasureSpec utilities matching android.view.View.MeasureSpec
 * and ViewGroup.getChildMeasureSpec semantics.
 *
 * Keeps the object representation `{ size, mode }` used across XHLP while
 * also exposing Android-compatible helper methods.
 */
export const MeasureSpecMode = Object.freeze({
    UNSPECIFIED: 0,
    EXACTLY: 1,
    AT_MOST: 2
});

export const MATCH_PARENT = -1;
export const WRAP_CONTENT = -2;
export const MEASURED_STATE_TOO_SMALL = 0x01000000;
export const MEASURED_SIZE_MASK = 0x00ffffff;
export const MEASURED_STATE_MASK = 0xff000000;

export function makeMeasureSpec(size, mode = MeasureSpecMode.UNSPECIFIED) {
    const safeMode = (mode === MeasureSpecMode.EXACTLY || mode === MeasureSpecMode.AT_MOST)
        ? mode
        : MeasureSpecMode.UNSPECIFIED;
    return { size: Math.max(0, Math.floor(Number(size) || 0)), mode: safeMode };
}

export function getMode(spec) {
    if (spec && typeof spec === 'object') {
        const m = spec.mode;
        if (m === MeasureSpecMode.EXACTLY || m === MeasureSpecMode.AT_MOST || m === MeasureSpecMode.UNSPECIFIED) {
            return m;
        }
        return MeasureSpecMode.UNSPECIFIED;
    }
    const num = Number(spec) || 0;
    const shifted = (num >>> 30) & 0x3;
    return shifted === 1 ? MeasureSpecMode.EXACTLY : shifted === 2 ? MeasureSpecMode.AT_MOST : MeasureSpecMode.UNSPECIFIED;
}

export function getSize(spec) {
    if (spec && typeof spec === 'object') {
        return Math.max(0, Math.floor(Number(spec.size) || 0));
    }
    const num = Number(spec) || 0;
    return num & 0x3fffffff;
}

/**
 * Mirrors android.view.ViewGroup.getChildMeasureSpec(spec, padding, childDimension).
 * Supports numeric childDimension (px, MATCH_PARENT = -1, WRAP_CONTENT = -2)
 * as well as string tokens ('match_parent', 'fill_parent', 'wrap_content').
 */
export function getChildMeasureSpec(parentSpec, padding = 0, childDimension = WRAP_CONTENT) {
    const specMode = getMode(parentSpec);
    const specSize = getSize(parentSpec);
    const size = Math.max(0, specSize - (Number(padding) || 0));

    let dim = childDimension;
    if (typeof dim === 'string') {
        const lower = dim.trim().toLowerCase();
        if (lower === 'match_parent' || lower === 'fill_parent') dim = MATCH_PARENT;
        else if (lower === 'wrap_content') dim = WRAP_CONTENT;
        else {
            const parsed = parseFloat(lower);
            dim = Number.isFinite(parsed) ? Math.max(0, parsed) : WRAP_CONTENT;
        }
    }

    let resultSize = 0;
    let resultMode = MeasureSpecMode.UNSPECIFIED;

    switch (specMode) {
        case MeasureSpecMode.EXACTLY:
            if (dim >= 0) {
                resultSize = dim;
                resultMode = MeasureSpecMode.EXACTLY;
            } else if (dim === MATCH_PARENT) {
                resultSize = size;
                resultMode = MeasureSpecMode.EXACTLY;
            } else {
                resultSize = size;
                resultMode = MeasureSpecMode.AT_MOST;
            }
            break;

        case MeasureSpecMode.AT_MOST:
            if (dim >= 0) {
                resultSize = dim;
                resultMode = MeasureSpecMode.EXACTLY;
            } else if (dim === MATCH_PARENT) {
                resultSize = size;
                resultMode = MeasureSpecMode.AT_MOST;
            } else {
                resultSize = size;
                resultMode = MeasureSpecMode.AT_MOST;
            }
            break;

        case MeasureSpecMode.UNSPECIFIED:
        default:
            if (dim >= 0) {
                resultSize = dim;
                resultMode = MeasureSpecMode.EXACTLY;
            } else {
                resultSize = size;
                resultMode = MeasureSpecMode.UNSPECIFIED;
            }
            break;
    }

    return makeMeasureSpec(resultSize, resultMode);
}

/**
 * Mirrors android.view.View.resolveSizeAndState(size, measureSpec, childMeasuredState).
 */
export function resolveSizeAndState(size, measureSpec, childMeasuredState = 0) {
    const desired = Math.max(0, Math.floor(Number(size) || 0));
    const specMode = getMode(measureSpec);
    const specSize = getSize(measureSpec);
    let result = desired;
    let state = Number(childMeasuredState) || 0;

    if (specMode === MeasureSpecMode.AT_MOST) {
        if (specSize < desired) {
            result = specSize;
            state |= MEASURED_STATE_TOO_SMALL;
        }
    } else if (specMode === MeasureSpecMode.EXACTLY) {
        result = specSize;
        if (specSize < desired) {
            state |= MEASURED_STATE_TOO_SMALL;
        }
    }

    return {
        size: result,
        state: state & MEASURED_STATE_MASK,
        measuredState: (result & MEASURED_SIZE_MASK) | (state & MEASURED_STATE_MASK)
    };
}

export function createMeasuredSize(width, height, widthState = 0, heightState = 0) {
    return {
        width: Math.max(0, Math.floor(Number(width) || 0)),
        height: Math.max(0, Math.floor(Number(height) || 0)),
        widthState: Number(widthState) || 0,
        heightState: Number(heightState) || 0
    };
}

export const MeasureSpec = Object.freeze({
    UNSPECIFIED: MeasureSpecMode.UNSPECIFIED,
    EXACTLY: MeasureSpecMode.EXACTLY,
    AT_MOST: MeasureSpecMode.AT_MOST,
    MATCH_PARENT,
    WRAP_CONTENT,
    MEASURED_STATE_TOO_SMALL,
    makeMeasureSpec,
    getMode,
    getSize,
    getChildMeasureSpec,
    resolveSizeAndState,
    createMeasuredSize
});