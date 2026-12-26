import { ENGINE_STYLES } from '../styles/engineStyles.js';
import { escapeHtml } from '../utils/htmlUtils.js';

/**
 * Wraps rendered Android layout HTML into a standalone, zero-chrome HTML5 document.
 * Suitable for iframe.srcdoc, Android WebView.loadDataWithBaseURL(), or SSR export.
 * Contains NO toolbar, NO buttons, NO device bezel, and NO extra host UI.
 */
export function buildHtmlDocument(fragmentHtml, options = {}) {
    const title = escapeHtml(options.title || 'xhlp preview');
    const theme = options.darkMode || options.theme === 'dark' ? 'dark' : 'light';
    const bg = options.background || (theme === 'dark' ? '#121212' : '#ffffff');
    const fg = options.foreground || (theme === 'dark' ? '#f5f5f5' : '#1c1b1f');
    const extraCss = typeof options.extraCss === 'string' ? options.extraCss : '';
    const extraScript = typeof options.extraScript === 'string' ? options.extraScript : '';
    const widthStyle = Number.isFinite(options.width) ? `width:${options.width}px;` : 'width:100%;';
    const heightStyle = Number.isFinite(options.height) ? `height:${options.height}px;` : 'min-height:100vh;height:100%;';
    const statusBarColor = options.statusBarColor || '';
    const metaTheme = statusBarColor
        ? `<meta name="theme-color" content="${escapeHtml(statusBarColor)}">`
        : '';

    const includeMeta = options.viewport !== false
        ? '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">'
        : '';

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${includeMeta}
${metaTheme}
<title>${title}</title>
<style data-xhlp-styles>
html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: ${escapeHtml(bg)};
    color: ${escapeHtml(fg)};
    -webkit-font-smoothing: antialiased;
}
${ENGINE_STYLES}
${extraCss}
</style>
</head>
<body>
<div class="xhlp-root" data-theme="${theme}" style="--xhlp-bg:${escapeHtml(bg)};--xhlp-fg:${escapeHtml(fg)};${widthStyle}${heightStyle}">
${fragmentHtml || ''}
</div>
${extraScript ? `<script>${extraScript}</script>` : ''}
</body>
</html>`;
}
