/**
 * Pure Android layout engine styles for xhlp.
 * Contains ZERO toolbar, button, device-frame, or sidebar UI chrome.
 */
export const ENGINE_STYLES = `
/* xhlp — pure Android layout rendering base */
.xhlp-root {
    position: relative;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    overflow: auto;
    margin: 0;
    padding: 0;
    font-family: 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: var(--xhlp-bg, #ffffff);
    color: var(--xhlp-fg, #1c1b1f);
    --auto-text: #212121;
}

.xhlp-root *,
.xhlp-root *::before,
.xhlp-root *::after {
    box-sizing: border-box;
}

.xhlp-root[data-theme="dark"] {
    --xhlp-bg: #121212;
    --xhlp-fg: #f5f5f5;
    --auto-text: #f5f5f5;
}

.android-layout,
.android-linear-layout,
.android-relative-layout,
.android-frame-layout,
.android-card-view,
.android-scroll-view,
.android-view,
.android-text-view,
.android-edit-text,
.android-image-view,
.android-unknown-view {
    box-sizing: border-box;
}

.android-text-view,
.android-button,
.android-edit-text {
    font-family: 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.android-checkbox {
    user-select: none;
}

.android-checkbox input[type="checkbox"] {
    width: 18px;
    height: 18px;
}

.android-view-error {
    padding: 16px;
    color: #b91c1c;
    background: #fef2f2;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
}
`.trim();

/**
 * Returns minimal engine CSS, optionally wrapped in a <style> tag.
 */
export function getEngineStyles(options = {}) {
    const css = options.scope
        ? ENGINE_STYLES.replace(/\.xhlp-root/g, options.scope)
        : ENGINE_STYLES;
    return options.tag ? `<style data-xhlp-styles>${css}</style>` : css;
}
