/**
 * XHLN (XML Hybrid Layout Native) — Local Companion Server Protocol (v1).
 *
 * Defines HTTP endpoints, header names, default connection settings,
 * revision tracking helpers, and URL normalization shared between
 * the JS client (`xhln/`) and the Android companion server (`external/`).
 */

export const XHLN_PROTOCOL_VERSION = 1;
export const DEFAULT_NATIVE_HOST = '127.0.0.1';
export const DEFAULT_NATIVE_PORT = 38471;
export const TOKEN_HEADER = 'X-XHLN-Token';
export const PROTOCOL_HEADER = 'X-XHLN-Protocol';

export const NativeEndpoints = {
    HEALTH: '/v1/health',
    RENDER: '/v1/render',
    MEASURE: '/v1/measure',
    CLEAR: '/v1/clear'
};

export const NativeErrorCode = {
    UNAUTHORIZED: 'UNAUTHORIZED',
    INVALID_PAYLOAD: 'INVALID_PAYLOAD',
    RENDER_FAILED: 'RENDER_FAILED',
    UNREACHABLE: 'UNREACHABLE',
    TIMEOUT: 'TIMEOUT',
    ABORTED: 'ABORTED',
    STALE_REVISION: 'STALE_REVISION'
};

let _revisionSeq = 0;

/**
 * Generates a strictly increasing revision ID for stale-response rejection.
 */
export function nextRevision() {
    _revisionSeq += 1;
    return _revisionSeq;
}

/**
 * Normalizes a server base URL from explicit `serverUrl` or `{ host, port }`.
 */
export function buildServerUrl({ serverUrl, host = DEFAULT_NATIVE_HOST, port = DEFAULT_NATIVE_PORT } = {}) {
    if (serverUrl && typeof serverUrl === 'string') {
        return serverUrl.trim().replace(/\/+$/, '');
    }
    const cleanHost = String(host || DEFAULT_NATIVE_HOST).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const cleanPort = Number.isFinite(Number(port)) && Number(port) > 0 && Number(port) <= 65535
        ? Number(port)
        : DEFAULT_NATIVE_PORT;
    return `http://${cleanHost}:${cleanPort}`;
}

/**
 * Validates and normalizes the viewport descriptor sent to the native server.
 */
export function normalizeViewport(viewport = {}) {
    const widthDp = Number.isFinite(Number(viewport.widthDp ?? viewport.width)) && Number(viewport.widthDp ?? viewport.width) > 0
        ? Number(viewport.widthDp ?? viewport.width)
        : 360;
    const heightDp = Number.isFinite(Number(viewport.heightDp ?? viewport.height)) && Number(viewport.heightDp ?? viewport.height) > 0
        ? Number(viewport.heightDp ?? viewport.height)
        : 800;
    const density = Number.isFinite(Number(viewport.density)) && Number(viewport.density) > 0
        ? Number(viewport.density)
        : 2.625;
    const densityDpi = Number.isFinite(Number(viewport.densityDpi)) && Number(viewport.densityDpi) > 0
        ? Math.round(Number(viewport.densityDpi))
        : Math.round(density * 160);
    const fontScale = Number.isFinite(Number(viewport.fontScale)) && Number(viewport.fontScale) > 0
        ? Number(viewport.fontScale)
        : 1.0;

    return {
        widthDp,
        heightDp,
        density,
        densityDpi,
        fontScale,
        orientation: viewport.orientation || (widthDp > heightDp ? 'land' : 'port'),
        nightMode: Boolean(viewport.nightMode ?? viewport.darkMode),
        locale: viewport.locale || 'en',
        layoutDirection: viewport.layoutDirection === 'rtl' ? 'rtl' : 'ltr',
        apiLevel: Number.isFinite(Number(viewport.apiLevel)) && Number(viewport.apiLevel) > 0
            ? Math.round(Number(viewport.apiLevel))
            : 34
    };
}

/**
 * Builds standard JSON request headers including pairing token auth.
 */
export function buildHeaders(token = '', extra = {}) {
    const headers = {
        'Content-Type': 'application/json',
        [PROTOCOL_HEADER]: String(XHLN_PROTOCOL_VERSION),
        ...extra
    };
    const trimmed = String(token || '').trim();
    if (trimmed) {
        headers[TOKEN_HEADER] = trimmed;
    }
    return headers;
}
