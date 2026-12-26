/**
 * EventManager.js
 * Handles live interaction events (click, capture-phase scroll for nested ScrollViews,
 * resize, CSS transitions, and DOM/style mutations) so blueprint constraint lines,
 * chains, and springs smoothly track every scroll and live move without re-tapping.
 */

import { LogManager } from '../../../core/LogManager.js';

export class EventManager {
    constructor(renderer) {
        this.renderer = renderer;
        this._attachedRoot = null;
        this._resizeObserver = null;
        this._mutationObserver = null;

        this._clickHandler = (e) => this.handleClick(e);
        this._scrollHandler = () => this.renderer.scheduleDraw();
        this._transitionHandler = (e) => {
            if (e?.target?.closest?.('.blueprint-springs-overlay')) return;
            this.renderer.trackMotion?.(260);
        };
        this._resizeHandler = () => this.renderer.scheduleDraw();
    }

    attach(rootElement) {
        if (!rootElement) {
            LogManager.e('EventManager', 'Failed to attach: Root element is null.');
            return;
        }
        if (this._attachedRoot && this._attachedRoot !== rootElement) {
            this.detach(this._attachedRoot);
        }
        this._attachedRoot = rootElement;

        rootElement.removeEventListener('click', this._clickHandler);
        rootElement.addEventListener('click', this._clickHandler);

        // Capture-phase passive scroll catches BOTH rootElement and every nested ScrollView/RecyclerView
        rootElement.removeEventListener('scroll', this._scrollHandler, { capture: true });
        rootElement.addEventListener('scroll', this._scrollHandler, { capture: true, passive: true });

        rootElement.removeEventListener('transitionstart', this._transitionHandler, true);
        rootElement.addEventListener('transitionstart', this._transitionHandler, true);
        rootElement.removeEventListener('animationstart', this._transitionHandler, true);
        rootElement.addEventListener('animationstart', this._transitionHandler, true);

        if (typeof window !== 'undefined') {
            window.removeEventListener('resize', this._resizeHandler);
            window.addEventListener('resize', this._resizeHandler, { passive: true });
        }

        if (typeof ResizeObserver !== 'undefined' && !this._resizeObserver) {
            this._resizeObserver = new ResizeObserver(() => this.renderer.scheduleDraw());
            this._resizeObserver.observe(rootElement);
        }

        if (typeof MutationObserver !== 'undefined' && !this._mutationObserver) {
            this._mutationObserver = new MutationObserver((mutations) => {
                for (const m of mutations) {
                    const target = m.target;
                    if (target?.classList?.contains?.('blueprint-springs-overlay')) continue;
                    if (target?.closest?.('.blueprint-springs-overlay')) continue;
                    this.renderer.scheduleDraw();
                    break;
                }
            });
            this._mutationObserver.observe(rootElement, {
                attributes: true,
                attributeFilter: ['style', 'class'],
                subtree: true,
            });
        }

        LogManager.d('EventManager', 'Live blueprint listeners attached.');
    }

    detach(rootElement) {
        const target = rootElement || this._attachedRoot;
        if (!target) return;

        target.removeEventListener('click', this._clickHandler);
        target.removeEventListener('scroll', this._scrollHandler, { capture: true });
        target.removeEventListener('transitionstart', this._transitionHandler, true);
        target.removeEventListener('animationstart', this._transitionHandler, true);

        if (typeof window !== 'undefined') {
            window.removeEventListener('resize', this._resizeHandler);
        }
        if (this._resizeObserver) {
            this._resizeObserver.disconnect();
            this._resizeObserver = null;
        }
        if (this._mutationObserver) {
            this._mutationObserver.disconnect();
            this._mutationObserver = null;
        }
        this._attachedRoot = null;
        LogManager.d('EventManager', 'Live blueprint listeners detached.');
    }

    handleClick(e) {
        const targetView = e.target.closest('.android-view') || e.target.closest('.android-layout');
        const win = typeof window !== 'undefined' ? window : null;

        if (!targetView || targetView === this.renderer.rootElement) {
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
                const data = this.renderer.constraintData?.get(cleanId) || null;
                if (typeof this.renderer.onSelectView === 'function') {
                    this.renderer.onSelectView(cleanId, data, targetView);
                }
                this.inspectView(cleanId);
            }
        }

        this.renderer.scheduleDraw();
    }

    inspectView(id) {
        if (!this.renderer.constraintData) return;
        const data = this.renderer.constraintData.get(id);
        if (!data) return;
        LogManager.d('Inspector', `Inspecting [${id}]: ${data.widthMode} x ${data.heightMode} (${Math.round(data.w)}x${Math.round(data.h)})`);
    }
}