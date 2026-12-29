import {
    DEFAULT_NATIVE_HOST,
    DEFAULT_NATIVE_PORT,
    NativeEndpoints,
    NativeErrorCode,
    buildHeaders,
    buildServerUrl
} from '../protocol/nativeProtocol.js';

export class NativeServerError extends Error {
    constructor(message, code = NativeErrorCode.RENDER_FAILED, status = 0, cause = null) {
        super(message);
        this.name = 'NativeServerError';
        this.code = code;
        this.status = status;
        if (cause) this.cause = cause;
    }
}

/**
 * HTTP client for the XHLN Companion Android Rendering Server (`external/`).
 *
 * Features:
 *  - Token authentication (`X-XHLN-Token`)
 *  - Monotonic revision tracking & stale-response rejection
 *  - Automatic abort of superseded in-flight render/measure calls
 *  - Configurable debounce helper (100–150ms) for smooth live typing/editing
 */
export class NativeServerClient {
    constructor(options = {}) {
        this.serverUrl = buildServerUrl(options);
        this.token = String(options.token || '').trim();
        this.timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 12000;
        this.fetchImpl = options.fetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

        this._latestRevisionRequested = 0;
        this._latestRevisionApplied = 0;
        this._activeController = null;
        this._debounceTimer = null;
    }

    configure(options = {}) {
        if (options.serverUrl !== undefined || options.host !== undefined || options.port !== undefined) {
            this.serverUrl = buildServerUrl({
                serverUrl: options.serverUrl,
                host: options.host ?? DEFAULT_NATIVE_HOST,
                port: options.port ?? DEFAULT_NATIVE_PORT
            });
        }
        if (options.token !== undefined) {
            this.token = String(options.token || '').trim();
        }
        if (Number.isFinite(options.timeoutMs) && options.timeoutMs > 0) {
            this.timeoutMs = options.timeoutMs;
        }
        if (typeof options.fetch === 'function') {
            this.fetchImpl = options.fetch;
        }
        return this;
    }

    get latestRevisionApplied() {
        return this._latestRevisionApplied;
    }

    /**
     * Checks whether the native Android server is alive and reports capabilities.
     */
    async health() {
        return await this._request(NativeEndpoints.HEALTH, { method: 'GET', cancelPrevious: false });
    }

    /**
     * Sends a Resolved JSON Tree to `/v1/render` and returns measured ViewTree bounds + PNG/WebP bitmap.
     */
    async render(payload, options = {}) {
        return await this._sendLayoutRequest(NativeEndpoints.RENDER, payload, options);
    }

    /**
     * Fast geometry-only pass (`/v1/measure`) skipping bitmap PNG/WebP encoding.
     */
    async measure(payload, options = {}) {
        return await this._sendLayoutRequest(NativeEndpoints.MEASURE, payload, options);
    }

    /**
     * Clears drawable/bitmap caches on the companion server.
     */
    async clear() {
        return await this._request(NativeEndpoints.CLEAR, { method: 'POST', body: {}, cancelPrevious: false });
    }

    /**
     * Cancels any in-flight render/measure request and pending debounce timer.
     */
    cancelPending() {
        if (this._debounceTimer) {
            clearTimeout(this._debounceTimer);
            this._debounceTimer = null;
        }
        if (this._activeController) {
            try {
                this._activeController.abort();
            } catch { /* ignore */ }
            this._activeController = null;
        }
    }

    /**
     * Schedules a debounced render/measure call (default 120ms) so rapid edits never flood the server.
     */
    scheduleRender(payloadFn, { delayMs = 120, geometryOnly = false, onResult, onError } = {}) {
        if (this._debounceTimer) {
            clearTimeout(this._debounceTimer);
        }
        this._debounceTimer = setTimeout(async () => {
            this._debounceTimer = null;
            try {
                const payload = typeof payloadFn === 'function' ? await payloadFn() : payloadFn;
                const result = geometryOnly ? await this.measure(payload) : await this.render(payload);
                if (typeof onResult === 'function') onResult(result);
            } catch (err) {
                if (err?.code === NativeErrorCode.ABORTED || err?.code === NativeErrorCode.STALE_REVISION) {
                    return;
                }
                if (typeof onError === 'function') onError(err);
            }
        }, Math.max(0, delayMs));
    }

    async _sendLayoutRequest(endpoint, payload, options = {}) {
        const rev = Number.isFinite(payload?.revision) ? payload.revision : this._latestRevisionRequested + 1;
        this._latestRevisionRequested = Math.max(this._latestRevisionRequested, rev);

        const body = {
            ...payload,
            revision: rev
        };
        if (options.bitmapFormat) {
            body.bitmapFormat = options.bitmapFormat;
        }

        const data = await this._request(endpoint, {
            method: 'POST',
            body,
            cancelPrevious: options.cancelPrevious !== false,
            timeoutMs: options.timeoutMs
        });

        const returnedRev = Number.isFinite(Number(data?.revision)) ? Number(data.revision) : rev;
        if (returnedRev < this._latestRevisionApplied) {
            throw new NativeServerError(
                `Discarded stale native response (rev ${returnedRev} < ${this._latestRevisionApplied})`,
                NativeErrorCode.STALE_REVISION
            );
        }
        this._latestRevisionApplied = Math.max(this._latestRevisionApplied, returnedRev);
        return data;
    }

    async _request(endpoint, { method = 'GET', body = null, cancelPrevious = false, timeoutMs = this.timeoutMs } = {}) {
        if (!this.fetchImpl) {
            throw new NativeServerError('No fetch implementation available for NativeServerClient', NativeErrorCode.UNREACHABLE);
        }

        if (cancelPrevious && this._activeController) {
            try {
                this._activeController.abort();
            } catch { /* ignore */ }
            this._activeController = null;
        }

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (cancelPrevious && controller) {
            this._activeController = controller;
        }

        let timedOut = false;
        const timer = controller
            ? setTimeout(() => {
                timedOut = true;
                try { controller.abort(); } catch { /* ignore */ }
            }, timeoutMs)
            : null;

        const url = `${this.serverUrl}${endpoint}`;
        try {
            const init = {
                method,
                headers: buildHeaders(this.token)
            };
            if (body !== null && method !== 'GET') {
                init.body = JSON.stringify(body);
            }
            if (controller) {
                init.signal = controller.signal;
            }

            const res = await this.fetchImpl(url, init);
            const rawText = await res.text();
            let parsed = null;
            if (rawText) {
                try {
                    parsed = JSON.parse(rawText);
                } catch {
                    parsed = { message: rawText };
                }
            }

            if (!res.ok) {
                const code = res.status === 401 || res.status === 403
                    ? NativeErrorCode.UNAUTHORIZED
                    : res.status === 400
                        ? NativeErrorCode.INVALID_PAYLOAD
                        : NativeErrorCode.RENDER_FAILED;
                throw new NativeServerError(
                    parsed?.error || parsed?.message || `Native server HTTP ${res.status}`,
                    code,
                    res.status
                );
            }

            return parsed || {};
        } catch (err) {
            if (err instanceof NativeServerError) throw err;
            if (err?.name === 'AbortError') {
                if (timedOut) {
                    throw new NativeServerError(`Native server request timed out after ${timeoutMs}ms`, NativeErrorCode.TIMEOUT, 0, err);
                }
                throw new NativeServerError('Native server request superseded', NativeErrorCode.ABORTED, 0, err);
            }
            throw new NativeServerError(
                `Cannot reach XHLN native server at ${this.serverUrl}: ${err?.message || err}`,
                NativeErrorCode.UNREACHABLE,
                0,
                err
            );
        } finally {
            if (timer) clearTimeout(timer);
            if (cancelPrevious && this._activeController === controller) {
                this._activeController = null;
            }
        }
    }
}
