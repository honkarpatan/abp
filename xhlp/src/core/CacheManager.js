/**
 * Lightweight bounded resource cache for parsed XML ASTs and resolved drawables.
 */
export class CacheManager {
    constructor(maxEntries = 200) {
        this.maxEntries = maxEntries;
        this._store = new Map();
    }

    get(key) {
        return this._store.get(key);
    }

    has(key) {
        return this._store.has(key);
    }

    set(key, value) {
        if (this._store.size >= this.maxEntries && !this._store.has(key)) {
            const oldestKey = this._store.keys().next().value;
            this._store.delete(oldestKey);
        }
        this._store.set(key, value);
        return this;
    }

    delete(key) {
        return this._store.delete(key);
    }

    clear() {
        this._store.clear();
    }

    get size() {
        return this._store.size;
    }
}