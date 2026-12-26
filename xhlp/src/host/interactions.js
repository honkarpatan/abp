/**
 * xhlp Interactive Runtime — Zero-dependency, Shadow-DOM-safe, leak-free
 * Android navigation & motion engine for preview surfaces.
 *
 * Uses event delegation + requestAnimationFrame throttling for:
 *  - CoordinatorLayout + CollapsingToolbarLayout smooth scroll collapse (with wheel/touch forwarding)
 *  - TabLayout <-> ViewPager2 / ViewPager click + GPU-accelerated horizontal swipe
 *  - DrawerLayout slide sidebar (hamburger button, edge swipe, scrim dismiss)
 *  - NavigationView sidebar item selection + content/stack switch + auto-close
 *  - BottomNavigationView switching + content/stack switch
 *  - Toolbar overflow menu / PopupMenu open & outside-click / Escape dismiss
 *  - ViewFlipper auto-flip & manual switch (properly cleaned up on destroy)
 *  - Lightweight navigation back stack (push / pop / reset)
 */

const ACTIVE_MAP = new WeakMap();

export function destroyInteractions(rootEl) {
    if (!rootEl) return;
    const prev = ACTIVE_MAP.get(rootEl);
    if (prev && typeof prev.destroy === 'function') {
        prev.destroy();
    }
    ACTIVE_MAP.delete(rootEl);
}

export function bindInteractions(rootEl, options = {}) {
    if (!rootEl || typeof rootEl.querySelector !== 'function') return null;
    destroyInteractions(rootEl);

    if (options.enabled === false) return null;

    const cleanups = [];
    const intervals = [];
    const listeners = new Set();
    const backStack = [];

    const onCleanup = (fn) => cleanups.push(fn);
    const emit = (event, detail) => {
        for (const fn of listeners) {
            try { fn(event, detail); } catch { /* isolated */ }
        }
        if (typeof options.onEvent === 'function') {
            try { options.onEvent(event, detail); } catch { /* isolated */ }
        }
    };

    const addListener = (target, type, handler, opts) => {
        if (!target || typeof target.addEventListener !== 'function') return;
        target.addEventListener(type, handler, opts);
        onCleanup(() => target.removeEventListener(type, handler, opts));
    };

    const setTrackedInterval = (fn, ms) => {
        const id = setInterval(fn, ms);
        intervals.push(id);
        return id;
    };

    // ------------------------------------------------------------------
    // 1. CoordinatorLayout + CollapsingToolbarLayout smooth scroll collapse
    // ------------------------------------------------------------------
    const coordinators = rootEl.querySelectorAll('.coordinator-layout[data-collapse-enabled="true"]');
    coordinators.forEach((coord) => {
        const appBar = coord.querySelector(':scope > .app-bar-layout') || coord.querySelector('.app-bar-layout');
        const scrollEl = coord.querySelector('.coordinator-scrolling-content');
        if (!appBar || !scrollEl) return;

        const expanded = parseFloat(coord.getAttribute('data-appbar-height')) || appBar.offsetHeight || 200;
        const collapsed = parseFloat(coord.getAttribute('data-collapsed-height')) || 56;
        const range = Math.max(0, expanded - collapsed);
        const parallaxEls = appBar.querySelectorAll('[data-collapse-mode="parallax"]');
        const scrimEl = appBar.querySelector('.collapsing-scrim');
        const titleEl = appBar.querySelector('.collapsing-title');
        const toolbarTitle = appBar.querySelector('.collapsed-title');
        const fabEl = coord.querySelector('[data-anchored="true"]');
        const expSize = titleEl ? (parseFloat(titleEl.getAttribute('data-expanded-size')) || 28) : 28;
        const colSize = titleEl ? (parseFloat(titleEl.getAttribute('data-collapsed-size')) || 20) : 20;
        const expLeft = titleEl ? (parseFloat(titleEl.getAttribute('data-expanded-left')) || 16) : 16;
        const colLeft = titleEl ? (parseFloat(titleEl.getAttribute('data-collapsed-left')) || 16) : 16;
        const colBottom = Math.max(12, Math.round((collapsed - colSize * 1.15) / 2));

        // Ensure scrolling surface has enough vertical slack to complete full collapse
        const ensureRange = () => {
            if (scrollEl.classList.contains('viewpager')) return;
            const nativeMax = scrollEl.scrollHeight - scrollEl.clientHeight;
            if (nativeMax < range && range > 0) {
                const curPad = parseFloat(scrollEl.style.paddingBottom) || 0;
                scrollEl.style.paddingBottom = `${Math.ceil(curPad + (range - nativeMax) + 24)}px`;
            }
        };

        let lastOffset = -1;
        const apply = (offset) => {
            const c = Math.max(0, Math.min(range, offset));
            if (c === lastOffset) return;
            lastOffset = c;
            const p = range > 0 ? c / range : 0;
            const h = expanded - c;

            appBar.style.height = `${h}px`;
            for (let i = 0; i < parallaxEls.length; i++) {
                parallaxEls[i].style.transform = `translate3d(0, ${(-c * 0.5).toFixed(2)}px, 0)`;
            }
            if (scrimEl) {
                const op = p <= 0.5 ? 0 : Math.min(1, (p - 0.5) / 0.4);
                scrimEl.style.opacity = op.toFixed(3);
            }
            if (titleEl) {
                const fs = expSize + (colSize - expSize) * p;
                const lf = expLeft + (colLeft - expLeft) * p;
                const bt = 18 + (colBottom - 18) * p;
                titleEl.style.fontSize = `${fs.toFixed(2)}px`;
                titleEl.style.left = `${lf.toFixed(2)}px`;
                titleEl.style.bottom = `${bt.toFixed(2)}px`;
            } else if (toolbarTitle) {
                toolbarTitle.style.opacity = p > 0.7 ? '1' : '0';
            }
            if (fabEl) {
                fabEl.style.top = `${h}px`;
                const sc = p < 0.68 ? 1 : Math.max(0, 1 - (p - 0.68) / 0.22);
                fabEl.style.transform = `translateY(-50%) scale(${sc.toFixed(3)})`;
                fabEl.style.opacity = sc.toFixed(3);
                fabEl.style.pointerEvents = sc < 0.1 ? 'none' : 'auto';
            }
            coord.setAttribute('data-collapse-progress', p.toFixed(3));
        };

        // Pick active scroll surface (also supports nested inner scrollable children)
        let activeScrollTarget = scrollEl;
        const getScrollTop = (el) => {
            if (!el) return 0;
            return el.scrollTop || 0;
        };

        let raf = 0;
        const scheduleApply = (val) => {
            if (raf) return;
            raf = requestAnimationFrame(() => {
                raf = 0;
                apply(val);
            });
        };
        onCleanup(() => { if (raf) cancelAnimationFrame(raf); });

        // Capture scroll from scrollEl OR any nested scrollable container inside it
        addListener(coord, 'scroll', (e) => {
            const target = e.target;
            if (target === scrollEl || scrollEl.contains(target)) {
                activeScrollTarget = target;
                scheduleApply(getScrollTop(target));
            }
        }, { passive: true, capture: true });

        // Wheel over the header forwards scroll to the active scrolling child
        addListener(appBar, 'wheel', (e) => {
            if (e.deltaY !== 0) {
                activeScrollTarget.scrollTop += e.deltaY;
                apply(activeScrollTarget.scrollTop);
                e.preventDefault();
            }
        }, { passive: false });

        // Touch drag over the header forwards scroll smoothly
        let touchY = null;
        addListener(appBar, 'touchstart', (e) => {
            if (e.touches && e.touches[0]) touchY = e.touches[0].clientY;
        }, { passive: true });
        addListener(appBar, 'touchmove', (e) => {
            if (touchY === null || !e.touches || !e.touches[0]) return;
            const dy = touchY - e.touches[0].clientY;
            touchY = e.touches[0].clientY;
            activeScrollTarget.scrollTop += dy;
            apply(activeScrollTarget.scrollTop);
        }, { passive: true });
        addListener(appBar, 'touchend', () => { touchY = null; }, { passive: true });

        // Scrollable-header sync if user drags directly on a card list whose outer scroll is short
        addListener(scrollEl, 'wheel', (e) => {
            if (e.deltaY > 0 && lastOffset < range && scrollEl.scrollTop + e.deltaY <= scrollEl.scrollHeight) {
                scheduleApply(scrollEl.scrollTop + e.deltaY);
            }
        }, { passive: true });

        ensureRange();
        const t = setTimeout(ensureRange, 80);
        onCleanup(() => clearTimeout(t));
        apply(getScrollTop(scrollEl));
    });

    // ------------------------------------------------------------------
    // 2. DrawerLayout helpers (open / close / edge swipe / scrim)
    // ------------------------------------------------------------------
    const setDrawerOpen = (drawerLayout, gravity, shouldOpen) => {
        if (!drawerLayout) return false;
        const g = gravity || 'start';
        const selector = g === 'end' || g === 'right'
            ? '.drawer-end'
            : g === 'bottom'
                ? '.drawer-bottom'
                : '.drawer-start';
        const drawer = drawerLayout.querySelector(selector) || drawerLayout.querySelector('.android-drawer');
        const scrim = drawerLayout.querySelector('.drawer-scrim');
        if (!drawer) return false;

        const isEnd = drawer.classList.contains('drawer-end');
        const isBottom = drawer.classList.contains('drawer-bottom');
        if (shouldOpen) {
            drawer.style.transform = isBottom ? 'translateY(0%)' : 'translateX(0%)';
            drawer.setAttribute('data-drawer-open', 'true');
            if (scrim) {
                scrim.style.opacity = '1';
                scrim.style.pointerEvents = 'auto';
            }
            emit('drawer', { open: true, gravity: g });
        } else {
            drawer.style.transform = isEnd ? 'translateX(100%)' : isBottom ? 'translateY(100%)' : 'translateX(-100%)';
            drawer.setAttribute('data-drawer-open', 'false');
            const anyOpen = Boolean(drawerLayout.querySelector('.android-drawer[data-drawer-open="true"]'));
            if (scrim && !anyOpen) {
                scrim.style.opacity = '0';
                scrim.style.pointerEvents = 'none';
            }
            emit('drawer', { open: false, gravity: g });
        }
        return true;
    };

    const closeAllDrawers = (scope = rootEl) => {
        scope.querySelectorAll('.android-drawer').forEach((d) => {
            const isEnd = d.classList.contains('drawer-end');
            const isBottom = d.classList.contains('drawer-bottom');
            d.style.transform = isEnd ? 'translateX(100%)' : isBottom ? 'translateY(100%)' : 'translateX(-100%)';
            d.setAttribute('data-drawer-open', 'false');
        });
        scope.querySelectorAll('.drawer-scrim').forEach((s) => {
            s.style.opacity = '0';
            s.style.pointerEvents = 'none';
        });
    };

    // Edge-swipe gesture to open/close DrawerLayout
    rootEl.querySelectorAll('.drawer-layout').forEach((dl) => {
        let startX = null;
        let startY = null;
        let activeEdge = null;
        addListener(dl, 'pointerdown', (e) => {
            const rect = dl.getBoundingClientRect();
            const relX = e.clientX - rect.left;
            const hasOpen = Boolean(dl.querySelector('.android-drawer[data-drawer-open="true"]'));
            if (!hasOpen && relX <= 24) activeEdge = 'start';
            else if (!hasOpen && rect.width - relX <= 24) activeEdge = 'end';
            else if (hasOpen) activeEdge = 'close';
            else activeEdge = null;
            startX = e.clientX;
            startY = e.clientY;
        }, { passive: true });
        addListener(dl, 'pointerup', (e) => {
            if (!activeEdge || startX === null) return;
            const dx = e.clientX - startX;
            const dy = Math.abs(e.clientY - startY);
            if (dy < 60) {
                if (activeEdge === 'start' && dx > 48) setDrawerOpen(dl, 'start', true);
                else if (activeEdge === 'end' && dx < -48) setDrawerOpen(dl, 'end', true);
                else if (activeEdge === 'close' && Math.abs(dx) > 56) closeAllDrawers(dl);
            }
            activeEdge = null;
            startX = null;
        }, { passive: true });
    });

    // ------------------------------------------------------------------
    // 3. TabLayout <-> ViewPager2 / ViewPager + Horizontal Swipe
    // ------------------------------------------------------------------
    const pagerControllers = new Map();

    const setupPagerPair = (pagerEl) => {
        const track = pagerEl.querySelector('.viewpager-track');
        const pages = pagerEl.querySelectorAll(':scope > .viewpager-track > .viewpager-page');
        const count = pages.length;
        if (!track || count === 0) return null;

        const container = pagerEl.closest('.coordinator-layout') || pagerEl.parentElement || rootEl;
        const tabLayout = container.querySelector('.tab-layout');
        const tabs = tabLayout ? tabLayout.querySelectorAll('.tab-item') : [];
        const indicator = tabLayout ? tabLayout.querySelector('.tab-indicator') : null;
        const activeColor = tabLayout?.getAttribute('data-selected-color') || '#FFFFFF';
        const inactiveColor = tabLayout?.getAttribute('data-text-color') || 'rgba(255,255,255,0.72)';

        let currentIndex = Math.max(0, Math.min(count - 1, parseInt(pagerEl.getAttribute('data-current-index'), 10) || 0));

        const updateVisuals = (idx, animate = true, dragPx = 0) => {
            const width = pagerEl.clientWidth || 360;
            track.style.transition = animate ? 'transform 0.24s cubic-bezier(0.22, 0.61, 0.36, 1)' : 'none';
            const offsetPct = -idx * 100;
            const dragPct = dragPx ? (dragPx / width) * 100 : 0;
            track.style.transform = `translate3d(${(offsetPct + dragPct).toFixed(3)}%, 0, 0)`;

            if (tabs.length > 0) {
                tabs.forEach((tab, i) => {
                    const isActive = i === idx;
                    tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
                    tab.classList.toggle('is-active', isActive);
                    tab.style.color = isActive ? activeColor : inactiveColor;
                    tab.style.opacity = isActive ? '1' : '0.72';
                    tab.style.fontWeight = isActive ? '600' : '500';
                });
            }
            if (indicator && tabs.length > 0) {
                const seg = 100 / tabs.length;
                const progress = idx - (dragPx ? dragPx / width : 0);
                indicator.style.transition = animate ? 'left 0.24s cubic-bezier(0.22, 0.61, 0.36, 1)' : 'none';
                indicator.style.width = `${seg.toFixed(3)}%`;
                indicator.style.left = `${(Math.max(0, Math.min(tabs.length - 1, progress)) * seg).toFixed(3)}%`;
            }
        };

        const goTo = (nextIdx, opts = {}) => {
            const clamped = Math.max(0, Math.min(count - 1, nextIdx));
            const prevIdx = currentIndex;
            currentIndex = clamped;
            pagerEl.setAttribute('data-current-index', String(clamped));
            updateVisuals(clamped, opts.animate !== false, 0);
            if (prevIdx !== clamped) {
                if (opts.record !== false) backStack.push({ type: 'tab', pagerId: pagerEl.id || '', index: prevIdx });
                emit('tab', { index: clamped, prevIndex: prevIdx, title: tabs[clamped]?.textContent?.trim() || '' });
            }
        };

        // Tab click binding
        tabs.forEach((tab, i) => {
            tab.style.cursor = 'pointer';
            addListener(tab, 'click', (e) => {
                e.stopPropagation();
                goTo(i);
            });
        });

        // Smooth pointer/touch horizontal swipe inside ViewPager2
        let dragging = false;
        let pointerId = null;
        let startX = 0;
        let startY = 0;
        let deltaX = 0;
        let lockedAxis = null;

        addListener(pagerEl, 'pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
            dragging = true;
            pointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            deltaX = 0;
            lockedAxis = null;
        }, { passive: true });

        addListener(pagerEl, 'pointermove', (e) => {
            if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!lockedAxis) {
                if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            }
            if (lockedAxis !== 'x') return;
            // Gentle edge resistance
            const atStart = currentIndex === 0 && dx > 0;
            const atEnd = currentIndex === count - 1 && dx < 0;
            deltaX = (atStart || atEnd) ? dx * 0.28 : dx;
            updateVisuals(currentIndex, false, deltaX);
        }, { passive: true });

        const finishSwipe = () => {
            if (!dragging) return;
            dragging = false;
            pointerId = null;
            if (lockedAxis === 'x') {
                const threshold = Math.max(40, (pagerEl.clientWidth || 360) * 0.18);
                if (deltaX < -threshold && currentIndex < count - 1) goTo(currentIndex + 1);
                else if (deltaX > threshold && currentIndex > 0) goTo(currentIndex - 1);
                else updateVisuals(currentIndex, true, 0);
            }
            lockedAxis = null;
            deltaX = 0;
        };
        addListener(pagerEl, 'pointerup', finishSwipe, { passive: true });
        addListener(pagerEl, 'pointercancel', finishSwipe, { passive: true });

        updateVisuals(currentIndex, false, 0);
        const ctrl = { goTo, getIndex: () => currentIndex, count };
        pagerControllers.set(pagerEl, ctrl);
        return ctrl;
    };

    rootEl.querySelectorAll('.viewpager[data-page-count]').forEach(setupPagerPair);

    // Standalone TabLayouts without a ViewPager2 still highlight cleanly on click
    rootEl.querySelectorAll('.tab-layout').forEach((tl) => {
        const container = tl.closest('.coordinator-layout') || tl.parentElement || rootEl;
        if (container.querySelector('.viewpager[data-page-count]')) return;
        const tabs = tl.querySelectorAll('.tab-item');
        const indicator = tl.querySelector('.tab-indicator');
        const activeColor = tl.getAttribute('data-selected-color') || '#FFFFFF';
        const inactiveColor = tl.getAttribute('data-text-color') || 'rgba(255,255,255,0.72)';
        tabs.forEach((tab, i) => {
            tab.style.cursor = 'pointer';
            addListener(tab, 'click', () => {
                tabs.forEach((t, j) => {
                    const active = j === i;
                    t.setAttribute('aria-selected', active ? 'true' : 'false');
                    t.classList.toggle('is-active', active);
                    t.style.color = active ? activeColor : inactiveColor;
                    t.style.fontWeight = active ? '600' : '500';
                });
                if (indicator && tabs.length > 0) {
                    const seg = 100 / tabs.length;
                    indicator.style.width = `${seg.toFixed(3)}%`;
                    indicator.style.left = `${(i * seg).toFixed(3)}%`;
                }
                emit('tab', { index: i, title: tab.textContent?.trim() || '' });
            });
        });
    });

    // ------------------------------------------------------------------
    // 4. Delegated Click Handlers: Drawer Toggle, Nav Items, BottomNav,
    //    Toolbar Overflow Menu, Spinner/PopupMenu, Stack Switches
    // ------------------------------------------------------------------
    const closeAllMenus = () => {
        rootEl.querySelectorAll('.toolbar-overflow-popup, .xhlp-popup-menu').forEach((m) => {
            m.hidden = true;
            m.style.display = 'none';
        });
    };

    const showPreviewSnackbar = (message) => {
        if (!message) return;
        let bar = rootEl.querySelector('.xhlp-snackbar');
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'xhlp-snackbar';
            bar.style.cssText = 'position:absolute;left:12px;right:12px;bottom:16px;padding:10px 14px;border-radius:6px;background:#323232;color:#FFFFFF;font-size:13px;font-family:Roboto,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.32);z-index:200;opacity:0;transform:translateY(8px);transition:opacity .18s,transform .18s;pointer-events:none;';
            rootEl.appendChild(bar);
        }
        bar.textContent = message;
        requestAnimationFrame(() => {
            bar.style.opacity = '1';
            bar.style.transform = 'translateY(0)';
        });
        clearTimeout(bar.__t);
        bar.__t = setTimeout(() => {
            bar.style.opacity = '0';
            bar.style.transform = 'translateY(8px)';
        }, 1800);
    };

    const applyNavAction = (el, sourceType) => {
        const actionText = el.getAttribute('data-action-text');
        const targetLayout = el.getAttribute('data-nav-layout');
        const title = el.getAttribute('data-title') || el.textContent?.trim() || '';

        if (targetLayout && typeof options.onNavigate === 'function') {
            backStack.push({ type: 'layout', layout: targetLayout, title, source: sourceType });
            options.onNavigate({ layout: targetLayout, title, source: sourceType });
            emit('navigate', { layout: targetLayout, title, source: sourceType });
            return;
        }

        // Update primary content placeholder text if available (matches Java template behavior)
        const textNode = rootEl.querySelector('#text_content, #message, [data-nav-content-label]');
        if (textNode && (actionText || title)) {
            const prev = textNode.textContent;
            textNode.textContent = actionText || title;
            if (prev !== textNode.textContent) {
                backStack.push({ type: 'text', el: textNode, prev });
            }
        }
        emit('nav-select', { id: el.getAttribute('data-menu-id') || '', title, source: sourceType });
    };

    addListener(rootEl, 'click', (e) => {
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;

        // Drawer scrim click closes drawer
        const scrim = target.closest('.drawer-scrim');
        if (scrim) {
            const dl = scrim.closest('.drawer-layout');
            if (dl) closeAllDrawers(dl);
            return;
        }

        // Hamburger drawer toggle button
        const toggleBtn = target.closest('[data-drawer-toggle]');
        if (toggleBtn) {
            e.stopPropagation();
            const dl = toggleBtn.closest('.drawer-layout') || rootEl.querySelector('.drawer-layout');
            if (dl) {
                const startDrawer = dl.querySelector('.drawer-start') || dl.querySelector('.android-drawer');
                const isOpen = startDrawer?.getAttribute('data-drawer-open') === 'true';
                setDrawerOpen(dl, 'start', !isOpen);
            }
            return;
        }

        // Toolbar overflow / action menu button
        const menuTrigger = target.closest('[data-menu-toggle]');
        if (menuTrigger) {
            e.stopPropagation();
            const host = menuTrigger.closest('.android-toolbar') || menuTrigger.parentElement;
            const popup = host?.querySelector('.toolbar-overflow-popup');
            if (popup) {
                const isHidden = popup.hidden || popup.style.display === 'none';
                closeAllMenus();
                popup.hidden = !isHidden;
                popup.style.display = isHidden ? 'flex' : 'none';
                emit('menu', { open: isHidden });
            }
            return;
        }

        // Overflow menu item click
        const popupItem = target.closest('.toolbar-overflow-item');
        if (popupItem) {
            e.stopPropagation();
            const title = popupItem.getAttribute('data-title') || popupItem.textContent?.trim() || '';
            closeAllMenus();
            applyNavAction(popupItem, 'overflow-menu');
            showPreviewSnackbar(title);
            return;
        }

        // Action menu item (Toolbar icon button)
        const actionItem = target.closest('.action-menu-item');
        if (actionItem) {
            e.stopPropagation();
            const title = actionItem.getAttribute('title') || actionItem.textContent?.trim() || 'Action';
            showPreviewSnackbar(title);
            emit('menu-item', { id: actionItem.id || '', title });
            return;
        }

        // NavigationView sidebar menu item
        const navItem = target.closest('.nav-menu-item');
        if (navItem) {
            e.stopPropagation();
            const navList = navItem.closest('.nav-menu-list');
            const activeTint = navList?.getAttribute('data-active-color') || '#6200EE';
            const inactiveTint = navList?.getAttribute('data-text-color') || '#1C1B1F';
            if (navList) {
                navList.querySelectorAll('.nav-menu-item').forEach((row) => {
                    row.classList.remove('is-checked');
                    row.style.background = 'transparent';
                    row.style.color = inactiveTint;
                });
            }
            navItem.classList.add('is-checked');
            navItem.style.background = 'rgba(98,0,238,0.12)';
            navItem.style.color = activeTint;
            const dl = navItem.closest('.drawer-layout');
            if (dl) closeAllDrawers(dl);
            applyNavAction(navItem, 'drawer');
            return;
        }

        // BottomNavigationView item
        const bottomItem = target.closest('.bottom-nav-item');
        if (bottomItem) {
            e.stopPropagation();
            const nav = bottomItem.closest('.bottom-navigation-view');
            const activeColor = nav?.getAttribute('data-active-color') || '#6200EE';
            const inactiveColor = '#6B7280';
            if (nav) {
                nav.querySelectorAll('.bottom-nav-item').forEach((it) => {
                    it.classList.remove('is-active');
                    it.style.color = inactiveColor;
                    it.style.fontWeight = '400';
                });
            }
            bottomItem.classList.add('is-active');
            bottomItem.style.color = activeColor;
            bottomItem.style.fontWeight = '600';
            applyNavAction(bottomItem, 'bottom-nav');
            return;
        }

        // Close open popup menus on any other click
        closeAllMenus();
    });

    // Escape closes menus/drawers
    addListener(rootEl.ownerDocument || document, 'keydown', (e) => {
        if (e.key === 'Escape') {
            closeAllMenus();
            closeAllDrawers(rootEl);
        }
    });

    // ------------------------------------------------------------------
    // 5. ViewFlipper auto-start (cleaned up cleanly on destroy)
    // ------------------------------------------------------------------
    rootEl.querySelectorAll('.view-flipper[data-auto-start="true"]').forEach((flipper) => {
        const children = flipper.querySelectorAll(':scope > .flipper-child');
        if (children.length < 2) return;
        const interval = Math.max(400, parseInt(flipper.getAttribute('data-flip-interval'), 10) || 3000);
        let idx = Math.max(0, parseInt(flipper.getAttribute('data-displayed-child'), 10) || 0);
        setTrackedInterval(() => {
            if (!children[idx]) return;
            children[idx].style.display = 'none';
            idx = (idx + 1) % children.length;
            children[idx].style.display = 'flex';
            children[idx].style.opacity = '0';
            requestAnimationFrame(() => {
                children[idx].style.transition = 'opacity 0.35s ease';
                children[idx].style.opacity = '1';
            });
        }, interval);
    });

    // ------------------------------------------------------------------
    // Public controller API (drawer / tab / back-stack)
    // ------------------------------------------------------------------
    const controller = {
        openDrawer(gravity = 'start') {
            const dl = rootEl.querySelector('.drawer-layout');
            return setDrawerOpen(dl, gravity, true);
        },
        closeDrawers() {
            closeAllDrawers(rootEl);
        },
        toggleDrawer(gravity = 'start') {
            const dl = rootEl.querySelector('.drawer-layout');
            if (!dl) return false;
            const selector = gravity === 'end' || gravity === 'right' ? '.drawer-end' : gravity === 'bottom' ? '.drawer-bottom' : '.drawer-start';
            const d = dl.querySelector(selector) || dl.querySelector('.android-drawer');
            const isOpen = d?.getAttribute('data-drawer-open') === 'true';
            return setDrawerOpen(dl, gravity, !isOpen);
        },
        selectTab(index) {
            const first = pagerControllers.values().next().value;
            if (first) {
                first.goTo(index);
                return true;
            }
            const tabs = rootEl.querySelectorAll('.tab-layout .tab-item');
            if (tabs[index]) {
                tabs[index].click();
                return true;
            }
            return false;
        },
        goBack() {
            const last = backStack.pop();
            if (!last) return false;
            if (last.type === 'tab') {
                const target = last.pagerId
                    ? Array.from(pagerControllers.entries()).find(([el]) => el.id === last.pagerId)?.[1]
                    : pagerControllers.values().next().value;
                if (target) target.goTo(last.index, { record: false });
                return true;
            }
            if (last.type === 'text' && last.el) {
                last.el.textContent = last.prev;
                return true;
            }
            if (last.type === 'layout' && typeof options.onBack === 'function') {
                options.onBack(last);
                return true;
            }
            return false;
        },
        getBackStackDepth() {
            return backStack.length;
        },
        on(fn) {
            if (typeof fn === 'function') listeners.add(fn);
            return () => listeners.delete(fn);
        },
        destroy() {
            for (const id of intervals) clearInterval(id);
            intervals.length = 0;
            for (const fn of cleanups) {
                try { fn(); } catch { /* ignore */ }
            }
            cleanups.length = 0;
            pagerControllers.clear();
            listeners.clear();
        }
    };

    ACTIVE_MAP.set(rootEl, controller);
    return controller;
}

/**
 * Compact self-contained inline bootstrap string for standalone exported HTML documents
 * (renderDocument). Does NOT use document.currentScript so it works in iframes too.
 */
export function getStandaloneInteractionScript() {
    return `(function(){
function init(root){
  if(!root||root.__xhlpInit)return;
  root.__xhlpInit=true;
  root.querySelectorAll('.coordinator-layout[data-collapse-enabled="true"]').forEach(function(coord){
    var appBar=coord.querySelector('.app-bar-layout');
    var scrollEl=coord.querySelector('.coordinator-scrolling-content');
    if(!appBar||!scrollEl)return;
    var exp=parseFloat(coord.getAttribute('data-appbar-height'))||appBar.offsetHeight||200;
    var col=parseFloat(coord.getAttribute('data-collapsed-height'))||56;
    var range=Math.max(0,exp-col);
    var pEls=appBar.querySelectorAll('[data-collapse-mode="parallax"]');
    var scrim=appBar.querySelector('.collapsing-scrim');
    var title=appBar.querySelector('.collapsing-title');
    var fab=coord.querySelector('[data-anchored="true"]');
    var eS=title?parseFloat(title.getAttribute('data-expanded-size'))||28:28;
    var cS=title?parseFloat(title.getAttribute('data-collapsed-size'))||20:20;
    var eL=title?parseFloat(title.getAttribute('data-expanded-left'))||16:16;
    var cL=title?parseFloat(title.getAttribute('data-collapsed-left'))||16:16;
    var cB=Math.max(12,Math.round((col-cS*1.15)/2));
    var ensure=function(){var m=scrollEl.scrollHeight-scrollEl.clientHeight;if(m<range){scrollEl.style.paddingBottom=((parseFloat(scrollEl.style.paddingBottom)||0)+(range-m)+24)+'px';}};
    var apply=function(off){var c=Math.max(0,Math.min(range,off));var p=range>0?c/range:0;var h=exp-c;appBar.style.height=h+'px';
      for(var i=0;i<pEls.length;i++)pEls[i].style.transform='translate3d(0,'+(-c*0.5)+'px,0)';
      if(scrim)scrim.style.opacity=(p<=0.5?0:Math.min(1,(p-0.5)/0.4)).toFixed(3);
      if(title){title.style.fontSize=(eS+(cS-eS)*p)+'px';title.style.left=(eL+(cL-eL)*p)+'px';title.style.bottom=(18+(cB-18)*p)+'px';}
      if(fab){fab.style.top=h+'px';var sc=p<0.68?1:Math.max(0,1-(p-0.68)/0.22);fab.style.transform='translateY(-50%) scale('+sc+')';fab.style.opacity=sc;}
    };
    coord.addEventListener('scroll',function(e){if(e.target===scrollEl||scrollEl.contains(e.target))apply(e.target.scrollTop||0);},{passive:true,capture:true});
    appBar.addEventListener('wheel',function(e){scrollEl.scrollTop+=e.deltaY;apply(scrollEl.scrollTop);e.preventDefault();},{passive:false});
    ensure();apply(scrollEl.scrollTop||0);
  });
  root.querySelectorAll('.viewpager[data-page-count]').forEach(function(vp){
    var tr=vp.querySelector('.viewpager-track');var pages=vp.querySelectorAll('.viewpager-page');if(!tr||!pages.length)return;
    var box=vp.closest('.coordinator-layout')||vp.parentElement||root;
    var tl=box.querySelector('.tab-layout');var tabs=tl?tl.querySelectorAll('.tab-item'):[];var ind=tl?tl.querySelector('.tab-indicator'):null;
    var cur=0;
    function go(i){cur=Math.max(0,Math.min(pages.length-1,i));tr.style.transition='transform .24s cubic-bezier(.22,.61,.36,1)';tr.style.transform='translate3d('+(-cur*100)+'%,0,0)';
      tabs.forEach(function(t,k){var a=k===cur;t.setAttribute('aria-selected',a?'true':'false');t.classList.toggle('is-active',a);t.style.fontWeight=a?'600':'500';t.style.opacity=a?'1':'0.72';});
      if(ind&&tabs.length){ind.style.transition='left .24s cubic-bezier(.22,.61,.36,1)';ind.style.width=(100/tabs.length)+'%';ind.style.left=(cur*100/tabs.length)+'%';}
    }
    tabs.forEach(function(t,k){t.style.cursor='pointer';t.addEventListener('click',function(){go(k);});});
    var sx=null;vp.addEventListener('pointerdown',function(e){sx=e.clientX;});
    vp.addEventListener('pointerup',function(e){if(sx===null)return;var dx=e.clientX-sx;sx=null;if(dx<-45)go(cur+1);else if(dx>45)go(cur-1);});
    go(0);
  });
  function closeMenus(){root.querySelectorAll('.toolbar-overflow-popup').forEach(function(p){p.hidden=true;p.style.display='none';});}
  root.addEventListener('click',function(e){
    var t=e.target;if(!t||!t.closest)return;
    var btn=t.closest('[data-drawer-toggle]');if(btn){var dl=btn.closest('.drawer-layout');var d=dl&&dl.querySelector('.android-drawer');var s=dl&&dl.querySelector('.drawer-scrim');if(d&&s){var o=d.getAttribute('data-drawer-open')==='true';d.style.transform=o?'translateX(-100%)':'translateX(0%)';d.setAttribute('data-drawer-open',o?'false':'true');s.style.opacity=o?'0':'1';s.style.pointerEvents=o?'none':'auto';}return;}
    var mb=t.closest('[data-menu-toggle]');if(mb){e.stopPropagation();var p=(mb.closest('.android-toolbar')||mb.parentElement).querySelector('.toolbar-overflow-popup');if(p){var h=p.hidden||p.style.display==='none';closeMenus();p.hidden=!h;p.style.display=h?'flex':'none';}return;}
    var mi=t.closest('.toolbar-overflow-item');if(mi){closeMenus();return;}
    var sc=t.closest('.drawer-scrim');if(sc){var dl2=sc.closest('.drawer-layout');if(dl2){dl2.querySelectorAll('.android-drawer').forEach(function(d){d.style.transform='translateX(-100%)';d.setAttribute('data-drawer-open','false');});sc.style.opacity='0';sc.style.pointerEvents='none';}return;}
    closeMenus();
  });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){init(document.querySelector('.xhlp-root')||document.body);});
else init(document.querySelector('.xhlp-root')||document.body);
})();`;
}
