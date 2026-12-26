import { BaseView } from './BaseView.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';
import { renderSvgIcon } from '../../utils/icons.js';

/**
 * Offline vector placeholder for Android MapView / SupportMapFragment / MapFragment / osmdroid MapView.
 * Renders a crisp, dark-mode-aware cartographic grid with roads, river, park, center pin, compass,
 * and +/- zoom controls — zero external network calls, zero emojis.
 */
export class MapView extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const isDark = Boolean(this.resolver?.context?.isDarkMode?.());

        const wAttr = getAttr(attr, 'layout_width') || 'match_parent';
        const hAttr = getAttr(attr, 'layout_height') || '200dp';
        const fallbackW = wAttr === 'wrap_content' ? 'width:100%;' : '';
        const fallbackH = hAttr === 'wrap_content' ? 'min-height:200px;' : '';

        const lat = attr['map:cameraTargetLat'] || attr['app:cameraTargetLat'] || '';
        const lng = attr['map:cameraTargetLng'] || attr['app:cameraTargetLng'] || '';
        const zoom = attr['map:cameraZoom'] || attr['app:cameraZoom'] || '';
        const rawMapType = (attr['map:mapType'] || attr['app:mapType'] || 'normal').toLowerCase();
        const showControls = attr['map:uiZoomControls'] !== 'false' && attr['app:uiZoomControls'] !== 'false';
        const showCompass = attr['map:uiCompass'] !== 'false' && attr['app:uiCompass'] !== 'false';

        // Theme palettes matching real Google Maps normal / dark / satellite / terrain styles
        const palette = rawMapType === 'satellite' || rawMapType === 'hybrid'
            ? { land: '#1F3A2C', block: '#274636', park: '#2E593D', water: '#1A3F5C', road: 'rgba(255,255,255,0.45)', major: 'rgba(255,224,130,0.7)', badgeBg: 'rgba(15,23,42,0.78)', badgeFg: '#F8FAFC', btnBg: 'rgba(30,41,59,0.9)', btnFg: '#F8FAFC' }
            : isDark
                ? { land: '#1E242B', block: '#242C35', park: '#1E3A2F', water: '#152A3B', road: '#333F4D', major: '#4B5B6E', badgeBg: 'rgba(15,23,42,0.82)', badgeFg: '#E2E8F0', btnBg: '#2A333E', btnFg: '#E2E8F0' }
                : { land: '#EFECE6', block: '#E6E2D8', park: '#CFE5C5', water: '#AADAFF', road: '#FFFFFF', major: '#FDE68A', badgeBg: 'rgba(255,255,255,0.9)', badgeFg: '#334155', btnBg: '#FFFFFF', btnFg: '#334155' };

        const labelParts = ['MapView'];
        if (lat && lng) labelParts.push(`${Number(lat).toFixed(2)}, ${Number(lng).toFixed(2)}`);
        if (zoom) labelParts.push(`z${zoom}`);
        else if (rawMapType !== 'normal') labelParts.push(rawMapType);

        const controlsHtml = showControls ? `
            <div style="position:absolute; right:10px; bottom:10px; display:flex; flex-direction:column; gap:1px; border-radius:4px; overflow:hidden; box-shadow:0 2px 6px rgba(0,0,0,0.22); z-index:4;">
                <div style="width:28px; height:28px; background:${palette.btnBg}; color:${palette.btnFg}; display:flex; align-items:center; justify-content:center;">${renderSvgIcon('plus', { size: 16 })}</div>
                <div style="width:28px; height:28px; background:${palette.btnBg}; color:${palette.btnFg}; display:flex; align-items:center; justify-content:center;">${renderSvgIcon('minus', { size: 16 })}</div>
            </div>` : '';

        const compassHtml = showCompass ? `
            <div style="position:absolute; top:10px; left:10px; width:28px; height:28px; border-radius:50%; background:${palette.btnBg}; color:#EA4335; display:flex; align-items:center; justify-content:center; box-shadow:0 1px 4px rgba(0,0,0,0.2); z-index:4;">
                ${renderSvgIcon('compass', { size: 16 })}
            </div>` : '';

        return `
            <div ${idAttr} class="android-view map-view" data-map-type="${escapeAttr(rawMapType)}" style="${baseStyle} ${fallbackW} ${fallbackH} position:relative; overflow:hidden; background:${palette.land}; display:flex; align-items:center; justify-content:center; box-sizing:border-box;">
                <svg viewBox="0 0 360 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="position:absolute; inset:0; width:100%; height:100%; pointer-events:none;">
                    <rect width="360" height="240" fill="${palette.land}"/>
                    <rect x="24" y="20" width="90" height="62" rx="3" fill="${palette.block}"/>
                    <rect x="136" y="16" width="84" height="58" rx="3" fill="${palette.park}"/>
                    <rect x="246" y="24" width="92" height="64" rx="3" fill="${palette.block}"/>
                    <rect x="28" y="106" width="76" height="86" rx="3" fill="${palette.block}"/>
                    <rect x="130" y="96" width="102" height="72" rx="3" fill="${palette.block}"/>
                    <rect x="258" y="114" width="82" height="82" rx="3" fill="${palette.park}"/>
                    <path d="M-10 185 C 70 165, 130 225, 220 190 S 320 140, 380 170 L 380 260 L -10 260 Z" fill="${palette.water}" opacity="0.88"/>
                    <path d="M0 88 L360 88 M120 0 L120 240 M238 0 L238 240 M0 156 L360 156" stroke="${palette.road}" stroke-width="6" fill="none"/>
                    <path d="M-10 210 L370 42" stroke="${palette.major}" stroke-width="7" fill="none" stroke-linecap="round"/>
                </svg>
                <div style="position:relative; z-index:3; display:flex; flex-direction:column; align-items:center; gap:2px; transform:translateY(-8px); pointer-events:none;">
                    <div style="filter:drop-shadow(0 3px 4px rgba(0,0,0,0.28)); color:#EA4335;">${renderSvgIcon('mapPin', { size: 34 })}</div>
                    <span style="padding:2px 8px; border-radius:10px; background:${palette.badgeBg}; color:${palette.badgeFg}; font-size:10px; font-weight:600; font-family:Roboto,sans-serif; letter-spacing:0.2px; box-shadow:0 1px 4px rgba(0,0,0,0.16);">${escapeHtml(labelParts.join(' · '))}</span>
                </div>
                ${compassHtml}
                ${controlsHtml}
            </div>
        `;
    }
}
