// parsers/MenuInflater.js
import { LogManager } from '../core/LogManager.js';
import { getAttr } from '../utils/htmlUtils.js';

export class MenuInflater {
    constructor(resolver) {
        this.resolver = resolver;
    }

    /**
     * Parses a <menu> AST and returns a flat list of item nodes
     * with resolved titles and group metadata for Toolbar, NavigationView,
     * and BottomNavigationView.
     */
    parse(ast) {
        const TAG = 'MenuInflater';
        const items = [];

        if (!ast || ast.type !== 'menu') {
            LogManager.e(TAG, `Invalid Menu XML. Root tag expected 'menu', found '${ast ? ast.type : 'null'}'`);
            return items;
        }

        const traverse = (node, groupMeta = {}) => {
            if (!node) return;
            const attr = node.attributes || {};

            if (node.type === 'item') {
                const rawTitle = getAttr(attr, 'title', true) || '';
                const resolvedTitle = this.resolver ? this.resolver.resolveString(rawTitle) : rawTitle;
                const submenuNode = (node.children || []).find((c) => c.type === 'menu');

                const itemNode = {
                    ...node,
                    attributes: {
                        ...attr,
                        'android:title': resolvedTitle || 'Untitled',
                        title: resolvedTitle || 'Untitled'
                    },
                    meta: {
                        id: getAttr(attr, 'id') || '',
                        title: resolvedTitle || '',
                        icon: getAttr(attr, 'icon') || '',
                        showAsAction: getAttr(attr, 'showAsAction') || '',
                        checked: getAttr(attr, 'checked') === 'true',
                        checkable: getAttr(attr, 'checkable') === 'true' || groupMeta.checkable === true,
                        visible: getAttr(attr, 'visible') !== 'false',
                        enabled: getAttr(attr, 'enabled') !== 'false',
                        sectionTitle: submenuNode ? (resolvedTitle || '') : '',
                        isSectionHeader: Boolean(submenuNode),
                        groupId: groupMeta.groupId || ''
                    }
                };

                items.push(itemNode);
                if (submenuNode) {
                    traverse(submenuNode, { ...groupMeta, checkable: false });
                }
                return;
            }

            if (node.type === 'group') {
                const nextMeta = {
                    groupId: getAttr(attr, 'id') || '',
                    checkable: (getAttr(attr, 'checkableBehavior') || 'none') !== 'none'
                };
                if (node.children) node.children.forEach((c) => traverse(c, nextMeta));
                return;
            }

            if (node.children) {
                node.children.forEach((c) => traverse(c, groupMeta));
            }
        };

        traverse(ast, {});
        LogManager.i(TAG, `Menu parsing complete. Total items: ${items.length}`);
        return items;
    }
}