import { BaseView } from '../widgets/BaseView.js';
import { LogManager } from '../../core/LogManager.js';
import { cleanId, escapeAttr, getAttr, patchRootElement } from '../../utils/htmlUtils.js';

export class DrawerLayout extends BaseView {
    constructor(resolver) {
        super(resolver);
    }

    render(node, renderChildCallback, parentType) {
        return this.renderWithBounds(node, 360, 640, renderChildCallback, parentType);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const TAG = 'DrawerLayout';
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const openDrawerGravity = attr['tools:openDrawer'] || attr['openDrawer'] || '';

        if (openDrawerGravity) {
            LogManager.i(TAG, `Preview Request: Open drawer '${openDrawerGravity}'`);
        }

        let mainContentHtml = '';
        let drawersHtml = '';
        let isAnyDrawerOpen = false;

        for (const child of node.children || []) {
            const cAttr = child.attributes || {};
            const gravity = getAttr(cAttr, 'layout_gravity') || '';

            const isLeft = gravity.includes('start') || gravity.includes('left');
            const isRight = gravity.includes('end') || gravity.includes('right');
            const isBottom = gravity.includes('bottom') && !isLeft && !isRight;

            if (isLeft || isRight || isBottom) {
                const drawerWidth = Math.min(280, Math.round((width || 360) * 0.78));
                const html = await renderChildCallback(child, 'DrawerLayout', drawerWidth, height);

                let isOpen = false;
                if (openDrawerGravity) {
                    if (
                        (isLeft && (openDrawerGravity === 'start' || openDrawerGravity === 'left')) ||
                        (isRight && (openDrawerGravity === 'end' || openDrawerGravity === 'right')) ||
                        (isBottom && openDrawerGravity === 'bottom')
                    ) {
                        isOpen = true;
                        isAnyDrawerOpen = true;
                    }
                }

                let drawerCss = 'position: absolute !important; z-index: 100 !important; transition: transform 0.25s ease-out; box-shadow: 0 0 18px rgba(0,0,0,0.32);';
                let drawerClass = 'android-drawer';

                if (isLeft) {
                    drawerCss += ` top: 0; left: 0; bottom: 0; width: ${drawerWidth}px !important; height: 100% !important; transform: ${isOpen ? 'translateX(0%)' : 'translateX(-100%)'};`;
                    drawerClass += ' drawer-start';
                } else if (isRight) {
                    drawerCss += ` top: 0; right: 0; bottom: 0; width: ${drawerWidth}px !important; height: 100% !important; transform: ${isOpen ? 'translateX(0%)' : 'translateX(100%)'};`;
                    drawerClass += ' drawer-end';
                } else {
                    drawerCss += ` bottom: 0; left: 0; right: 0; width: 100% !important; height: auto !important; max-height: 80%; transform: ${isOpen ? 'translateY(0%)' : 'translateY(100%)'};`;
                    drawerClass += ' drawer-bottom';
                }

                drawersHtml += patchRootElement(html, {
                    addClasses: drawerClass,
                    appendStyle: drawerCss,
                    addAttrs: `data-drawer-open="${isOpen ? 'true' : 'false'}"`
                });
            } else {
                const html = await renderChildCallback(child, 'DrawerLayout', width, height);
                mainContentHtml += patchRootElement(html, {
                    appendStyle: 'position: absolute !important; top: 0; left: 0; width: 100% !important; height: 100% !important; z-index: 1;'
                });
            }
        }

        const scrimOpacity = isAnyDrawerOpen ? '1' : '0';
        const scrimPointer = isAnyDrawerOpen ? 'auto' : 'none';
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';

        const scrimHtml = `<div class="drawer-scrim" style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.45); z-index:90; opacity:${scrimOpacity}; pointer-events:${scrimPointer}; transition:opacity 0.25s;"></div>`;

        return `
            <div ${idAttr} class="android-layout drawer-layout" style="${baseStyle} position: relative; overflow: hidden; width: 100%; height: 100%;">
                ${mainContentHtml}
                ${scrimHtml}
                ${drawersHtml}
            </div>
        `;
    }
}