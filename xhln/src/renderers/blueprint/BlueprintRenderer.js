/**
 * BlueprintRenderer.js V5.1 - Modular Live Architecture
 * Main orchestrator for blueprint rendering with:
 *  - rAF-coalesced live redraws on scroll, resize, mutations, and FLIP animations
 *  - Smart centered single-vs-dual constraint/chain routing
 *  - Preserved selection across live edits
 */

import { ConstraintExtractor } from './core/ConstraintExtractor.js';
import { EventManager } from './core/EventManager.js';
import { SVGManager } from './core/SVGManager.js';
import { LineDrawer } from './drawers/LineDrawer.js';
import { GuidelineDrawer } from './drawers/GuidelineDrawer.js';
import { BarrierDrawer } from './drawers/BarrierDrawer.js';
import { AnchorDrawer } from './drawers/AnchorDrawer.js';
import { GeometryHelper } from './utils/GeometryHelper.js';

export class BlueprintRenderer {
    constructor() {
        this.constraintData = new Map();
        this.selectedId = null;
        this.rootElement = null;
        this._rafPending = false;
        this._motionRaf = null;
        this._motionUntil = 0;

        this.svgManager = new SVGManager();
        this.extractor = new ConstraintExtractor();
        this.eventManager = new EventManager(this);
        this.geometry = new GeometryHelper();

        this.lineDrawer = new LineDrawer(this.svgManager);
        this.guidelineDrawer = new GuidelineDrawer(this.svgManager);
        this.barrierDrawer = new BarrierDrawer(this.svgManager);
        this.anchorDrawer = new AnchorDrawer(this.svgManager);
    }

    enableBlueprint(rootElement, constraintSolver) {
        if (!rootElement) return;
        this.rootElement = rootElement;
        this.eventManager.attach(rootElement);

        if (constraintSolver && constraintSolver.nodeMap && constraintSolver.nodeMap.size > 0) {
            this.constraintData = this.extractor.extract(constraintSolver.nodeMap);
        } else {
            this.constraintData = new Map();
            this.selectedId = null;
        }
        this.lineDrawer.setLiveBias(null);
        this.lineDrawer.setConstraintData(this.constraintData);
        this.draw();
    }

    /**
     * Immediately refresh blueprint constraints after a live edit without tearing down listeners
     * or clearing selectedId, then track FLIP/transition motion smoothly for `motionMs`.
     */
    updateSolver(constraintSolver, motionMs = 260) {
        if (constraintSolver && constraintSolver.nodeMap && constraintSolver.nodeMap.size > 0) {
            this.constraintData = this.extractor.extract(constraintSolver.nodeMap);
        } else {
            this.constraintData = new Map();
            this.selectedId = null;
        }
        this.lineDrawer.setLiveBias(null);
        this.lineDrawer.setConstraintData(this.constraintData);
        if (this.rootElement) {
            this.draw();
            if (motionMs > 0) this.trackMotion(motionMs);
        }
    }

    setLiveBias(liveBias) {
        this.lineDrawer.setLiveBias(liveBias);
        this.scheduleDraw();
    }

    disableBlueprint(rootElement) {
        this._stopMotion();
        this._rafPending = false;
        this.lineDrawer.setLiveBias(null);
        this.eventManager.detach(rootElement || this.rootElement);
        this.svgManager.removeSVG();
        this.selectedId = null;
        this.rootElement = null;
    }

    /**
     * Coalesced single-frame redraw (safe for high-frequency scroll/mutation events)
     */
    scheduleDraw() {
        if (!this.rootElement || this._rafPending) return;
        const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
        if (!raf) {
            this.draw();
            return;
        }
        this._rafPending = true;
        raf(() => {
            this._rafPending = false;
            this.draw();
        });
    }

    /**
     * Continuously redraw on animation frames for `durationMs` so chains/springs
     * glide smoothly in sync with FLIP slide / scroll / CSS transitions, then stop automatically.
     */
    trackMotion(durationMs = 260) {
        if (!this.rootElement) return;
        const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
        if (!raf) {
            this.draw();
            return;
        }
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this._motionUntil = Math.max(this._motionUntil, now + durationMs);
        if (this._motionRaf !== null) return;

        const tick = () => {
            if (!this.rootElement) {
                this._motionRaf = null;
                return;
            }
            this.draw();
            const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (t < this._motionUntil) {
                this._motionRaf = raf(tick);
            } else {
                this._motionRaf = null;
            }
        };
        this._motionRaf = raf(tick);
    }

    _stopMotion() {
        if (this._motionRaf !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this._motionRaf);
        }
        this._motionRaf = null;
        this._motionUntil = 0;
    }

    /**
     * Main draw method (reuses SVG overlay in place — zero flicker)
     */
    draw() {
        if (!this.rootElement || !this.rootElement.isConnected) return;

        const svg = this.svgManager.createSVG(this.rootElement);
        if (!svg) return;

        const { scaleX, scaleY } = this.svgManager.getScaleFactors(this.rootElement);

        // Build element lookup map once per frame (avoids N*querySelector thrashing during motion/scroll)
        const elMap = new Map();
        if (typeof this.rootElement.querySelectorAll === 'function') {
            this.rootElement.querySelectorAll('[id]').forEach((el) => {
                if (el.id && !elMap.has(el.id)) elMap.set(el.id, el);
            });
        }
        const getParentRectFor = (id) => {
            const el = elMap.get(id);
            const p = el?.parentElement;
            if (p && p !== this.rootElement && this.rootElement.contains(p)) {
                return this.geometry.getRelativeRect(p, this.rootElement, scaleX, scaleY);
            }
            const cl = this.rootElement.querySelector?.('.constraint-layout');
            if (cl && cl !== this.rootElement) {
                return this.geometry.getRelativeRect(cl, this.rootElement, scaleX, scaleY);
            }
            return null;
        };

        // Precompute symmetric lane offsets so single chains sit dead-center & dual pairs sit symmetrically
        this.lineDrawer.prepareLanes(this.constraintData, this.selectedId);

        this.constraintData.forEach((constraint) => {
            if (constraint.isGuideline) {
                this.guidelineDrawer.draw(svg, constraint, this.rootElement, getParentRectFor(constraint.id));
            } else if (constraint.isBarrier) {
                this.barrierDrawer.draw(svg, constraint, this.rootElement, getParentRectFor(constraint.id));
            } else {
                this.lineDrawer.draw(svg, constraint, this.rootElement, this.selectedId, scaleX, scaleY, elMap);

                if (constraint.id === this.selectedId) {
                    const element = elMap.get(constraint.id);
                    if (element) {
                        const rect = element.style?.display === 'none'
                            ? (() => {
                                const pr = getParentRectFor(constraint.id) || { left: 0, top: 0 };
                                const x = pr.left + (Number(constraint.x) || 0);
                                const y = pr.top + (Number(constraint.y) || 0);
                                const w = Math.max(0, Number(constraint.w) || 0);
                                const h = Math.max(0, Number(constraint.h) || 0);
                                return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
                            })()
                            : this.geometry.getRelativeRect(element, this.rootElement, scaleX, scaleY);
                        this.anchorDrawer.draw(svg, rect);
                    }
                }
            }
        });
    }

    inspectView(id) {
        const data = this.constraintData.get(id);
        if (!data) return;
        console.group(`%c Inspector: ${id}`, 'color: #00E5FF; font-weight: bold;');
        console.log(data);
        console.groupEnd();
    }
}
