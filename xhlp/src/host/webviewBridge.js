import { createMemoryFS } from '../adapters/memoryFS.js';
import { mount } from './mount.js';

/**
 * Creates a host communication bridge for Android WebView (`evaluateJavascript` /
 * `addJavascriptInterface`) or sandboxed `<iframe>` (`window.postMessage`) hosts.
 *
 * Host messages (JSON object):
 *   { id?, action: 'setFiles', files: Record<string,string>, projectRoot?, resPath? }
 *   { id?, action: 'init', path }
 *   { id?, action: 'render', xml, width?, height?, darkMode?, openDrawer? }
 *   { id?, action: 'renderLayout', name, width?, height?, darkMode? }
 *   { id?, action: 'setTheme', theme: 'light' | 'dark' | boolean }
 *   { id?, action: 'setSize', width, height }
 *   { id?, action: 'setOpenDrawer', gravity: 'start' | 'end' | 'bottom' | null }
 *   { id?, action: 'getState' }
 *   { id?, action: 'getLogs' }
 *   { id?, action: 'clearLogs' }
 */
export function createWebViewBridge(targetOrController, options = {}) {
    const win = options.window || (typeof window !== 'undefined' ? window : null);
    const memoryFS = options.fs ? null : createMemoryFS(options.files || {});
    const isController = targetOrController && typeof targetOrController.render === 'function' && targetOrController.engine;

    const controller = isController
        ? targetOrController
        : mount(targetOrController, {
            fillContainer: true,
            ...options,
            fs: options.fs || memoryFS
        });

    const postEvent = (payload) => {
        const message = { source: 'xhlp', ...payload };
        if (typeof options.onMessage === 'function') {
            options.onMessage(message);
        }
        // Optional Android WebView native bridge callback: addJavascriptInterface(obj, "XHLPNative")
        if (win?.XHLPNative && typeof win.XHLPNative.onMessage === 'function') {
            try { win.XHLPNative.onMessage(JSON.stringify(message)); } catch { /* ignore */ }
        }
        // Standard iframe parent postMessage
        if (options.postMessage !== false && win?.parent && win.parent !== win) {
            try { win.parent.postMessage(message, options.targetOrigin || '*'); } catch { /* ignore */ }
        }
    };

    const handleCommand = async (raw) => {
        const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!msg || typeof msg !== 'object') {
            return { ok: false, error: 'Invalid command payload' };
        }

        const { id, action } = msg;
        try {
            let result = null;
            switch (action) {
                case 'setFiles': {
                    const nextFS = createMemoryFS(msg.files || {});
                    if (msg.projectRoot) controller.engine.context.setProjectRoot(msg.projectRoot);
                    if (msg.resPath) controller.engine.context.setResourcePath(msg.resPath);
                    result = await controller.setFilesystem(nextFS, msg.initPath || null);
                    break;
                }
                case 'putFile': {
                    const fs = controller.engine.context.getFS();
                    if (typeof fs.set === 'function') {
                        fs.set(msg.path, msg.content);
                        if (msg.reload !== false && controller.engine.context.resPath) {
                            await controller.engine.reloadResources();
                        }
                        result = { stored: true, path: msg.path };
                    } else {
                        throw new Error('Current filesystem adapter does not support putFile().');
                    }
                    break;
                }
                case 'init':
                    await controller.init(msg.path);
                    result = controller.getState();
                    break;
                case 'render':
                    result = await controller.render(msg.xml, {
                        width: msg.width,
                        height: msg.height,
                        darkMode: msg.darkMode,
                        openDrawer: msg.openDrawer
                    });
                    break;
                case 'renderLayout':
                    result = await controller.renderLayout(msg.name, {
                        width: msg.width,
                        height: msg.height,
                        darkMode: msg.darkMode,
                        openDrawer: msg.openDrawer
                    });
                    break;
                case 'setTheme':
                    result = await controller.setTheme(msg.theme ?? msg.darkMode);
                    break;
                case 'setSize':
                    result = await controller.setSize(msg.width, msg.height);
                    break;
                case 'setOpenDrawer':
                    result = { opened: controller.setOpenDrawer(msg.gravity || null) };
                    break;
                case 'getState':
                    result = controller.getState();
                    break;
                case 'getLogs':
                    result = controller.getLogs();
                    break;
                case 'clearLogs':
                    controller.clearLogs();
                    result = { cleared: true };
                    break;
                default:
                    throw new Error(`Unknown xhlp bridge action: ${action}`);
            }

            const response = { ok: true, id, action, result };
            postEvent(response);
            return response;
        } catch (err) {
            const response = { ok: false, id, action, error: err?.message || String(err) };
            postEvent(response);
            return response;
        }
    };

    const onWindowMessage = (event) => {
        if (options.allowedOrigin && event.origin !== options.allowedOrigin) return;
        const data = event.data;
        if (!data) return;
        if (typeof data === 'object' && data.target === 'xhlp' && data.action) {
            handleCommand(data);
        }
    };

    if (win && options.listenWindow !== false) {
        win.addEventListener('message', onWindowMessage);
    }

    const globalName = options.globalName || 'XHLPBridge';
    const api = {
        controller,
        send: handleCommand,
        destroy() {
            if (win && options.listenWindow !== false) {
                win.removeEventListener('message', onWindowMessage);
            }
            if (win && options.exposeGlobal !== false && win[globalName] === api) {
                delete win[globalName];
            }
            if (!isController) controller.destroy();
        }
    };

    if (win && options.exposeGlobal !== false) {
        win[globalName] = api;
        postEvent({ event: 'ready', globalName });
    }

    return api;
}
