import { joinPath } from '../adapters/vfs.js';
import { LogManager } from './LogManager.js';
import { getAttr } from '../utils/htmlUtils.js';

function naturalCompare(a, b) {
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Lightweight, storage-agnostic Android project linker (aapt2-style cross-file resolution).
 * Discovers layouts, menus, navigation graphs, and Java/Kotlin Activity/Adapter/Fragment links
 * so TabLayout + ViewPager2, NavigationView, BottomNavigationView, and NavHostFragment
 * resolve real linked XML layouts, tab labels, and navigation destinations automatically.
 */
export class ProjectLinker {
    constructor(context, parser) {
        this.context = context;
        this.parser = parser;
        this.clear();
    }

    clear() {
        this.loaded = false;
        this.layoutNames = [];
        this.menuNames = [];
        this.navDestinations = new Map(); // id -> { id, layout, label, name }
        this.navStartDestination = null;
        this.fragmentLayouts = new Map(); // ClassName -> layoutName
        this.adapterPages = []; // [{ className, layoutName, index }]
        this.tabTitles = []; // ['Tab 1', 'Tab 2', ...]
        this.navIdActions = new Map(); // menuItemId -> { text?, layout? }
    }

    async scan() {
        this.clear();
        const resPath = this.context?.getResourcePath?.();
        const fs = this.context?.getFS?.();
        if (!resPath || !fs) {
            this.loaded = true;
            return this;
        }

        try {
            this.layoutNames = await this._listXmlNames(joinPath(resPath, 'layout'));
            this.menuNames = await this._listXmlNames(joinPath(resPath, 'menu'));
            await this._scanNavigationGraphs(resPath);
            await this._scanSourceLinks();
            LogManager.d(
                'ProjectLinker',
                `Linked ${this.layoutNames.length} layouts, ${this.menuNames.length} menus, ${this.navDestinations.size} nav destinations, ${this.adapterPages.length} pager pages.`
            );
        } catch (e) {
            LogManager.w('ProjectLinker', `Scan skipped: ${e.message}`);
        }

        this.loaded = true;
        return this;
    }

    async _listXmlNames(dirPath) {
        const fs = this.context.getFS();
        try {
            if (!(await fs.exists(dirPath).catch(() => false))) return [];
            const entries = await fs.listDir(dirPath);
            if (!Array.isArray(entries)) return [];
            return entries
                .map((e) => (typeof e === 'string' ? e : e?.name || ''))
                .filter((n) => n.toLowerCase().endsWith('.xml'))
                .map((n) => n.replace(/\.xml$/i, ''))
                .sort(naturalCompare);
        } catch {
            return [];
        }
    }

    async _scanNavigationGraphs(resPath) {
        const fs = this.context.getFS();
        const navDir = joinPath(resPath, 'navigation');
        const navFiles = await this._listXmlNames(navDir);
        for (const name of navFiles) {
            try {
                const xml = await fs.readFile(joinPath(navDir, `${name}.xml`), 'utf-8');
                if (!xml) continue;
                const ast = this.parser.parse(String(xml));
                if (!ast) continue;
                const startDest = (getAttr(ast.attributes, 'startDestination') || '').replace(/^@\+?id\//, '');
                if (startDest && !this.navStartDestination) this.navStartDestination = startDest;
                for (const child of ast.children || []) {
                    const id = (getAttr(child.attributes, 'id') || '').replace(/^@\+?id\//, '');
                    if (!id) continue;
                    const layoutRef = child.attributes?.['tools:layout'] || getAttr(child.attributes, 'layout') || '';
                    const layout = layoutRef.replace(/^@layout\//, '');
                    const label = getAttr(child.attributes, 'label') || '';
                    this.navDestinations.set(id, {
                        id,
                        layout: layout || null,
                        label: label || null,
                        name: getAttr(child.attributes, 'name') || ''
                    });
                }
            } catch (e) {
                LogManager.v('ProjectLinker', `Nav graph parse failed (${name}): ${e.message}`);
            }
        }
    }

    async _scanSourceLinks() {
        const fs = this.context.getFS();
        const projectRoot = this.context.projectRoot;
        if (!projectRoot) return;

        const srcRoots = [
            joinPath(projectRoot, 'app/src/main/java'),
            joinPath(projectRoot, 'app/src/main/kotlin'),
            joinPath(projectRoot, 'src/main/java'),
            joinPath(projectRoot, 'src/main/kotlin')
        ];

        const sourceFiles = [];
        for (const root of srcRoots) {
            if (await fs.exists(root).catch(() => false)) {
                await this._collectSources(root, sourceFiles, 0, 48);
                if (sourceFiles.length >= 48) break;
            }
        }
        if (sourceFiles.length === 0) return;

        const adapterEntries = [];
        for (const file of sourceFiles) {
            let code = '';
            try {
                code = String((await fs.readFile(file, 'utf-8')) || '');
            } catch {
                continue;
            }
            if (!code) continue;

            // 1. Fragment class -> R.layout.* mapping
            const clsMatch = code.match(/\bclass\s+(\w+)/);
            const inflateMatch = code.match(/R\.layout\.([a-zA-Z0-9_]+)/);
            if (clsMatch && inflateMatch) {
                this.fragmentLayouts.set(clsMatch[1], inflateMatch[1]);
            }

            // 2. FragmentStateAdapter / FragmentPagerAdapter pages
            if (/FragmentStateAdapter|FragmentPagerAdapter/.test(code)) {
                const javaCases = /case\s+(\d+)\s*:\s*(?:return\s+)?(?:new\s+)?(\w+)\s*\(/g;
                let m;
                while ((m = javaCases.exec(code)) !== null) {
                    adapterEntries.push({ index: Number(m[1]), className: m[2] });
                }
                const ktBranches = /(\d+)\s*->\s*(?:return\s+)?(\w+)\s*\(/g;
                while ((m = ktBranches.exec(code)) !== null) {
                    if (!adapterEntries.some((e) => e.index === Number(m[1]))) {
                        adapterEntries.push({ index: Number(m[1]), className: m[2] });
                    }
                }
            }

            // 3. TabLayoutMediator tab titles (skip import statements!)
            const mediatorMatch = code.match(/(?:new\s+)?TabLayoutMediator\s*\([\s\S]{0,1200}/);
            if (mediatorMatch) {
                const snippet = mediatorMatch[0];
                const pairs = [];
                // Java: case 0: tab.setText("Chats");
                const mJava = /case\s+(\d+)\s*:\s*tab\.(?:setText|text)\s*[=(]\s*"([^"]+)"/g;
                let tm;
                while ((tm = mJava.exec(snippet)) !== null) pairs.push([Number(tm[1]), tm[2]]);
                // Kotlin direct: 0 -> tab.text = "Chats"
                const mKtDirect = /(\d+)\s*->\s*tab\.(?:text\s*=|setText\()\s*"([^"]+)"/g;
                while ((tm = mKtDirect.exec(snippet)) !== null) {
                    if (!pairs.some((p) => p[0] === Number(tm[1]))) pairs.push([Number(tm[1]), tm[2]]);
                }
                // Kotlin when expression: tab.text = when (position) { 0 -> "Chats" ... }
                const whenBlock = snippet.match(/tab\.(?:text\s*=|setText\()\s*when\s*\([^)]*\)\s*\{([\s\S]*?)\}/);
                if (whenBlock) {
                    const mWhen = /(\d+)\s*->\s*"([^"]+)"/g;
                    while ((tm = mWhen.exec(whenBlock[1])) !== null) {
                        if (!pairs.some((p) => p[0] === Number(tm[1]))) pairs.push([Number(tm[1]), tm[2]]);
                    }
                }
                if (pairs.length > 0) {
                    pairs.sort((a, b) => a[0] - b[0]);
                    this.tabTitles = pairs.map((p) => p[1]);
                }
            }

            // 4. Drawer / BottomNav item ID -> setText(...) or layout hints
            const navBranches = /R\.id\.([a-zA-Z0-9_]+)[\s\S]{0,140}?setText\s*\(\s*"([^"]+)"\s*\)/g;
            let nm;
            while ((nm = navBranches.exec(code)) !== null) {
                const existing = this.navIdActions.get(nm[1]) || {};
                this.navIdActions.set(nm[1], { ...existing, text: nm[2] });
            }
            const ktNavBranches = /R\.id\.([a-zA-Z0-9_]+)[\s\S]{0,140}?\.text\s*=\s*"([^"]+)"/g;
            while ((nm = ktNavBranches.exec(code)) !== null) {
                const existing = this.navIdActions.get(nm[1]) || {};
                if (!existing.text) this.navIdActions.set(nm[1], { ...existing, text: nm[2] });
            }
        }

        if (adapterEntries.length > 0) {
            adapterEntries.sort((a, b) => a.index - b.index);
            this.adapterPages = adapterEntries.map((e) => ({
                ...e,
                layoutName: this.fragmentLayouts.get(e.className) || null
            })).filter((e) => e.layoutName);
        }
    }

    async _collectSources(dir, out, depth, limit) {
        if (depth > 8 || out.length >= limit) return;
        const fs = this.context.getFS();
        let entries = [];
        try {
            entries = await fs.listDir(dir);
        } catch {
            return;
        }
        if (!Array.isArray(entries)) return;
        for (const entry of entries) {
            if (out.length >= limit) break;
            const name = typeof entry === 'string' ? entry : entry?.name || '';
            if (!name || name.startsWith('.')) continue;
            const full = joinPath(dir, name);
            if (/\.(java|kt)$/i.test(name)) {
                out.push(full);
            } else if (!name.includes('.')) {
                await this._collectSources(full, out, depth + 1, limit);
            }
        }
    }

    /**
     * Resolves linked ViewPager / ViewPager2 pages (from XML attrs, adapter code,
     * or discovered fragment_tab* / page_* layouts in res/layout/).
     */
    resolvePagerPages(node, explicitTabLabels = []) {
        const attr = node?.attributes || {};

        // 1. Explicit comma-separated XML override: app:previewPages / tools:pages
        const rawOverride = attr['tools:pages'] || attr['app:previewPages'] || '';
        if (rawOverride) {
            const layouts = rawOverride.split(',').map((s) => s.trim().replace(/^@layout\//, '')).filter(Boolean);
            return layouts.map((layout, idx) => ({
                layout,
                title: explicitTabLabels[idx] || this.tabTitles[idx] || this._humanizeLayoutName(layout, idx)
            }));
        }

        // 2. From scanned Java/Kotlin FragmentStateAdapter
        if (this.adapterPages.length > 0) {
            return this.adapterPages.map((p, idx) => ({
                layout: p.layoutName,
                title: explicitTabLabels[idx] || this.tabTitles[idx] || this._humanizeLayoutName(p.layoutName, idx)
            }));
        }

        // 3. Heuristic: fragment_tab1, fragment_tab2, ... or tab_1, page_1
        const candidates = this.layoutNames
            .filter((n) => /^(fragment_tab\d+|tab_?\d+|fragment_page\d+|page_?\d+)$/i.test(n))
            .sort(naturalCompare);

        if (candidates.length > 0) {
            return candidates.map((layout, idx) => ({
                layout,
                title: explicitTabLabels[idx] || this.tabTitles[idx] || this._humanizeLayoutName(layout, idx)
            }));
        }

        return [];
    }

    resolveNavDestinationLayout(menuId) {
        if (!menuId) return null;
        const clean = String(menuId).replace(/^@\+?id\//, '');
        const dest = this.navDestinations.get(clean);
        if (dest?.layout) return dest.layout;
        // Soft fallback matching common Android template naming (nav_gallery -> fragment_gallery)
        const base = clean.replace(/^(nav|navigation|menu)_/, '');
        const guess = `fragment_${base}`;
        if (this.layoutNames.includes(guess)) return guess;
        return null;
    }

    resolveNavAction(menuId) {
        if (!menuId) return null;
        const clean = String(menuId).replace(/^@\+?id\//, '');
        const action = this.navIdActions.get(clean) || {};
        const layout = action.layout || this.resolveNavDestinationLayout(clean);
        if (!layout && !action.text) return null;
        return { layout: layout || null, text: action.text || null };
    }

    _humanizeLayoutName(name, idx) {
        const tabNum = name.match(/tab_?(\d+)/i);
        if (tabNum) return `Tab ${tabNum[1]}`;
        const pageNum = name.match(/page_?(\d+)/i);
        if (pageNum) return `Page ${pageNum[1]}`;
        return name.replace(/^fragment_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || `Tab ${idx + 1}`;
    }
}
