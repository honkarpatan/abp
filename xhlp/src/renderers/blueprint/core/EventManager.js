/**
 * EventManager.js
 * Handles user interaction events (click, scroll) in blueprint mode.
 * UI-agnostic: notifies host applications via renderer.onSelectView callback
 * instead of coupling directly to Acode's sidebar UI.
 */

import { LogManager } from '../../../core/LogManager.js';

export class EventManager {
    constructor(renderer) {
        this.renderer = renderer;
        this.isScrolling = false;
        this.scrollTimeout = null;

        this._clickHandler = (e) => this.handleClick(e);
        this._scrollHandler = (e) => this.handleScroll(e);
    }

    attach(rootElement) {
        if (!rootElement) {
            LogManager.e('EventManager', 'Failed to attach: Root element is null.');
            return;
        }
        rootElement.removeEventListener('click', this._clickHandler);
        rootElement.addEventListener('click', this._clickHandler);
        LogManager.d('EventManager', 'Event listeners attached to root.');
    }

    detach(rootElement) {
        if (!rootElement) return;
        rootElement.removeEventListener('click', this._clickHandler);
        rootElement.removeEventListener('scroll', this._scrollHandler);
        LogManager.d('EventManager', 'Event listeners detached.');
    }

    handleClick(e) {
        const targetView = e.target.closest('.android-view') || e.target.closest('.android-layout');
        const win = typeof window !== 'undefined' ? window : null;

        if (!targetView || targetView === this.renderer.rootElement) {
            LogManager.v('EventManager', 'Click on background/root. Deselecting view.');
            this.renderer.selectedId = null;
            if (win) win.__selectedViewId = null;
            if (typeof this.renderer.onSelectView === 'function') {
                this.renderer.onSelectView(null, null);
            }
        } else {
            const rawId = targetView.getAttribute('id');
            const cleanId = rawId ? rawId.replace(/@\+?id\//, '') : null;

            this.renderer.selectedId = cleanId;
            if (win) win.__selectedViewId = cleanId;

            if (cleanId) {
                LogManager.i('EventManager', `View Selected: ${cleanId}`);
                const data = this.renderer.constraintData?.get(cleanId) || null;
                if (typeof this.renderer.onSelectView === 'function') {
                    this.renderer.onSelectView(cleanId, data);
                }
                this.inspectView(cleanId);
            } else {
                LogManager.w('EventManager', 'Clicked view has no ID.');
            }
        }

        this.renderer.draw();
    }

    handleScroll() {
        if (this.isScrolling) return;
        this.isScrolling = true;
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(() => {
                this.renderer.draw();
                this.isScrolling = false;
            });
        } else {
            this.renderer.draw();
            this.isScrolling = false;
        }
    }

    inspectView(id) {
        if (!this.renderer.constraintData) return;
        const data = this.renderer.constraintData.get(id);
        if (!data) {
            LogManager.w('EventManager', `No constraint data found for ID: ${id}`);
            return;
        }
        LogManager.d('Inspector', `Inspecting [${id}]: ${data.widthMode} x ${data.heightMode} (${Math.round(data.w)}x${Math.round(data.h)})`);
    }
}