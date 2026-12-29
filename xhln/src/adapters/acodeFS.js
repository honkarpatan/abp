import { bytesToDataUrl, joinPath, mimeTypeFromExt, normalizePath } from './vfs.js';

/**
 * Acode editor filesystem adapter for xhlp (exported via `xhlp/adapters/acode`).
 * Keeps Acode-specific storage APIs (fsOperation, content://primary:, toInternalUrl)
 * completely decoupled from the core xhlp engine.
 */
export function createAcodeFS(deps = {}) {
    const getAcode = () => deps.acode || (typeof globalThis !== 'undefined' ? globalThis.acode : null);
    const getFsFactory = () => {
        if (deps.fs) return deps.fs;
        const acodeRef = getAcode();
        if (!acodeRef || typeof acodeRef.require !== 'function') return null;
        try {
            return acodeRef.require('fs') || acodeRef.require('fsOperation') || null;
        } catch {
            return null;
        }
    };
    const getToInternalUrl = () => {
        if (deps.toInternalUrl) return deps.toInternalUrl;
        const acodeRef = getAcode();
        if (!acodeRef || typeof acodeRef.require !== 'function') return null;
        try {
            return acodeRef.require('toInternalUrl') || null;
        } catch {
            return null;
        }
    };

    const safeDecode = (value) => {
        if (!value) return '';
        try {
            return decodeURIComponent(value);
        } catch {
            return String(value);
        }
    };

    const resolveVolumeBase = (volume) => {
        const lower = String(volume || '').toLowerCase();
        if (lower === 'primary') return '/storage/emulated/0';
        if (lower === 'home') return '/data/data/com.termux/files/home';
        return `/storage/${volume}`;
    };

    // Remember SAF URI prefixes seen from Acode (both `tree::doc` and `tree/.../document/...`)
    const safMappings = [];
    const pushSafMapping = (entry) => {
        const exists = safMappings.some((m) => (
            m.kind === entry.kind
            && m.treePart === entry.treePart
            && m.prefix === entry.prefix
            && m.volumePrefix === entry.volumePrefix
            && m.fsBase === entry.fsBase
        ));
        if (!exists) safMappings.unshift(entry);
    };

    const recordSafMapping = (rawUri) => {
        if (!rawUri || typeof rawUri !== 'string' || !/^content:\/\//i.test(rawUri)) return;

        // Format 1: Acode `content://.../tree/<treeId>::<docIdOrAbsPath>`
        const acodeSepIdx = rawUri.indexOf('::');
        if (acodeSepIdx > -1) {
            const treePart = rawUri.slice(0, acodeSepIdx);
            const docPart = safeDecode(rawUri.slice(acodeSepIdx + 2));

            // 1a. Termux or provider-specific absolute path after `::` (e.g. `::/data/data/com.termux/files/home/app`)
            if (docPart.startsWith('/')) {
                const treeDecoded = safeDecode(treePart);
                const treeIdx = treeDecoded.lastIndexOf('/tree/');
                const treeBase = treeIdx > -1 ? treeDecoded.slice(treeIdx + 6).replace(/\/+$/, '') : '';
                if (treeBase.startsWith('/')) {
                    pushSafMapping({ kind: 'acode-colon-abs', treePart, prefix: '', volumePrefix: '', fsBase: treeBase });
                } else {
                    const homeMatch = docPart.match(/^(\/data\/(?:user\/0|data)\/com\.termux\/files\/home)/i);
                    if (homeMatch) {
                        pushSafMapping({ kind: 'acode-colon-abs', treePart, prefix: '', volumePrefix: '', fsBase: homeMatch[1] });
                    }
                }
                return;
            }

            // 1b. Volume-prefixed document ID (e.g. `primary:Projects/App`, `1234-5678:App`, `home:App`)
            const volMatch = docPart.match(/^([^/:]+):(.*)$/);
            if (volMatch) {
                const volume = volMatch[1];
                pushSafMapping({
                    kind: 'acode-colon',
                    treePart,
                    prefix: '',
                    volumePrefix: `${volume}:`,
                    fsBase: resolveVolumeBase(volume),
                });
            }
            return;
        }

        // Format 2: Standard Android SAF `content://.../tree/<treeId>/document/<docId>`
        const docMatch = rawUri.match(/^(content:\/\/[^/]+\/tree\/[^/]+\/document\/)([^?#]+)/i);
        if (docMatch) {
            const prefix = docMatch[1];
            const decodedDoc = safeDecode(docMatch[2]);

            // 2a. Termux / absolute-path SAF document ID (e.g. `/document/%2Fdata%2Fdata%2Fcom.termux%2Ffiles%2Fhome%2FApp`)
            if (decodedDoc.startsWith('/')) {
                const termuxMatch = decodedDoc.match(/^(\/data\/(?:user\/0|data)\/com\.termux\/files\/home)/i);
                const fsBase = termuxMatch ? termuxMatch[1] : '/';
                pushSafMapping({ kind: 'saf-doc-abs', treePart: '', prefix, volumePrefix: '', fsBase });
                return;
            }

            const volMatch = decodedDoc.match(/^([^/:]+):(.*)$/);
            if (volMatch) {
                const volume = volMatch[1];
                pushSafMapping({
                    kind: 'saf-doc',
                    treePart: '',
                    prefix,
                    volumePrefix: `${volume}:`,
                    fsBase: resolveVolumeBase(volume),
                });
            }
        }
    };

    const normalizeAcodePath = (uri) => {
        if (!uri) return '';
        let value = String(uri);
        recordSafMapping(value);
        if (value.includes('::')) {
            value = value.split('::').pop();
        }
        const decoded = safeDecode(value);
        if (decoded.includes('primary:')) {
            const parts = decoded.split('primary:');
            if (parts.length > 1) {
                const rel = parts.pop().replace(/^\/+/, '');
                value = `/storage/emulated/0/${rel}`;
            }
        } else if (/^content:\/\//i.test(value)) {
            const absDocMatch = decoded.match(/\/document\/(\/.*)$/i);
            const termuxDocMatch = decoded.match(/\/document\/home:(.*)$/i);
            const volMatch = decoded.match(/\/document\/([^/:]+):(.*)$/i) || decoded.match(/^([^/:]+):(.*)$/);
            if (absDocMatch) {
                value = absDocMatch[1];
            } else if (termuxDocMatch) {
                const rel = termuxDocMatch[1].replace(/^\/+/, '');
                value = rel ? `/data/data/com.termux/files/home/${rel}` : '/data/data/com.termux/files/home';
            } else if (volMatch && volMatch[1].toLowerCase() !== 'content') {
                const base = resolveVolumeBase(volMatch[1]);
                const rel = volMatch[2].replace(/^\/+/, '');
                value = rel ? `${base}/${rel}` : base;
            }
        } else if (/^home:(?!\/{2})/i.test(decoded)) {
            const rel = decoded.slice(5).replace(/^\/+/, '');
            value = rel ? `/data/data/com.termux/files/home/${rel}` : '/data/data/com.termux/files/home';
        } else if (/^[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}:/.test(decoded)) {
            const idx = decoded.indexOf(':');
            const vol = decoded.slice(0, idx);
            const rel = decoded.slice(idx + 1).replace(/^\/+/, '');
            value = rel ? `/storage/${vol}/${rel}` : `/storage/${vol}`;
        }

        const out = normalizePath(value);
        if (/^file:\/\/\/sdcard(?:\/|$)/i.test(out)) {
            return out.replace(/^file:\/\/\/sdcard/i, 'file:///storage/emulated/0');
        }
        if (/^\/sdcard(?:\/|$)/i.test(out)) {
            return out.replace(/^\/sdcard/i, '/storage/emulated/0');
        }
        if (/^file:\/\/\/storage\/self\/primary(?:\/|$)/i.test(out)) {
            return out.replace(/^file:\/\/\/storage\/self\/primary/i, 'file:///storage/emulated/0');
        }
        if (/^\/storage\/self\/primary(?:\/|$)/i.test(out)) {
            return out.replace(/^\/storage\/self\/primary/i, '/storage/emulated/0');
        }
        return out;
    };

    const buildCandidateUris = (targetPath) => {
        const candidates = [];
        const addCandidate = (u) => {
            if (u && !candidates.includes(u)) candidates.push(u);
        };

        const raw = targetPath ? String(targetPath) : '';
        if (raw) recordSafMapping(raw);

        const clean = normalizeAcodePath(targetPath);
        if (!clean) return candidates;

        const fileUri = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(clean)
            ? clean
            : (clean.startsWith('/') ? `file://${clean}` : clean);
        addCandidate(fileUri);

        // If caller already handed us a content:// URI, try it too
        if (/^content:\/\//i.test(raw)) {
            addCandidate(raw);
        }

        // Synthesize matching Acode / Android SAF URIs from any recorded tree prefix
        const fsClean = clean.replace(/^file:\/\//i, '');
        for (const m of safMappings) {
            if (!fsClean.startsWith(m.fsBase)) continue;
            const rel = fsClean.slice(m.fsBase.length).replace(/^\/+/, '');
            if (m.kind === 'acode-colon') {
                addCandidate(`${m.treePart}::${m.volumePrefix}${rel}`);
            } else if (m.kind === 'acode-colon-abs') {
                addCandidate(`${m.treePart}::${fsClean}`);
            } else if (m.kind === 'saf-doc') {
                addCandidate(`${m.prefix}${encodeURIComponent(`${m.volumePrefix}${rel}`)}`);
            } else if (m.kind === 'saf-doc-abs') {
                addCandidate(`${m.prefix}${encodeURIComponent(fsClean)}`);
            }
        }

        // Fallback aliases for primary storage (/sdcard) and Termux (/data/user/0 <-> /data/data)
        if (fileUri.startsWith('file:///storage/emulated/0')) {
            addCandidate(fileUri.replace(/^file:\/\/\/storage\/emulated\/0/, 'file:///sdcard'));
        }
        if (fileUri.startsWith('file:///data/data/com.termux/')) {
            addCandidate(fileUri.replace(/^file:\/\/\/data\/data\/com\.termux\//, 'file:///data/user/0/com.termux/'));
        } else if (fileUri.startsWith('file:///data/user/0/com.termux/')) {
            addCandidate(fileUri.replace(/^file:\/\/\/data\/user\/0\/com\.termux\//, 'file:///data/data/com.termux/'));
        }

        return candidates;
    };

    const decodeTextResult = (value) => {
        if (value == null) return null;
        if (typeof value === 'string') return value;
        if (typeof TextDecoder === 'function' && (value instanceof Uint8Array || value instanceof ArrayBuffer)) {
            return new TextDecoder('utf-8').decode(value instanceof Uint8Array ? value : new Uint8Array(value));
        }
        return String(value);
    };

    return {
        name: 'acode',
        normalizePath: normalizeAcodePath,
        joinPath,

        async exists(targetPath) {
            const fsFactory = getFsFactory();
            if (!fsFactory || !targetPath) return false;
            for (const uri of buildCandidateUris(targetPath)) {
                try {
                    if (await fsFactory(uri).exists()) return true;
                } catch {
                    // Try next candidate URI
                }
            }
            return false;
        },

        async readFile(targetPath, encoding = 'utf-8') {
            const fsFactory = getFsFactory();
            if (!fsFactory || !targetPath) return null;
            let lastErr = null;
            for (const uri of buildCandidateUris(targetPath)) {
                try {
                    const out = await fsFactory(uri).readFile(encoding);
                    if (out != null) {
                        return encoding === 'utf-8' || encoding === 'utf8' ? decodeTextResult(out) : out;
                    }
                } catch (e) {
                    lastErr = e;
                }
            }
            if (lastErr) return null;
            return null;
        },

        async listDir(dirPath) {
            const fsFactory = getFsFactory();
            if (!fsFactory || !dirPath) return [];
            for (const uri of buildCandidateUris(dirPath)) {
                try {
                    const dir = fsFactory(uri);
                    let entries = null;
                    if (typeof dir.lsDir === 'function') {
                        entries = await dir.lsDir();
                    } else if (typeof dir.listDir === 'function') {
                        entries = await dir.listDir();
                    } else {
                        continue;
                    }
                    const names = (entries || [])
                        .map((entry) => {
                            if (typeof entry === 'string') return entry.split('/').pop();
                            const raw = entry?.name || entry?.url || entry?.path || '';
                            return raw ? String(raw).split('/').pop() : '';
                        })
                        .filter(Boolean);
                    if (names.length > 0) return names;
                } catch {
                    // Try next candidate URI
                }
            }
            return [];
        },

        async toDisplayUrl(targetPath, ext) {
            const fsFactory = getFsFactory();
            if (!fsFactory || !targetPath) return null;
            const toInternalUrl = getToInternalUrl();

            for (const fileUri of buildCandidateUris(targetPath)) {
                if (typeof toInternalUrl === 'function') {
                    try {
                        const internal = await toInternalUrl(fileUri);
                        if (internal) return internal;
                    } catch {
                        // Fallback below
                    }
                }

                try {
                    const dataUrl = await fsFactory(fileUri).readFile('dataurl');
                    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) return dataUrl;
                } catch {
                    // Fallback below
                }

                try {
                    const buffer = await fsFactory(fileUri).readFile('arraybuffer');
                    const url = bytesToDataUrl(buffer, mimeTypeFromExt(ext || fileUri.split('.').pop()));
                    if (url) return url;
                } catch {
                    // Try next candidate URI
                }
            }
            return null;
        }
    };
}
