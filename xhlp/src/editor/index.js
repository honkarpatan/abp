/**
 * Headless, DOM-free visual layout editor core exported as `xhlp/editor`.
 */
export { tokenizeXml, parseAttrOffsets } from './source/tokenizer.js';
export {
    buildSourceMap,
    findNodeByPath,
    findNodeById,
    flattenTree,
    listSiblingTargets,
    normalizePath,
    stripIdPrefix,
} from './source/sourceMap.js';
export {
    applyEdits,
    escapeXmlAttr,
    createSetAttrEdits,
    createInsertChildEdits,
    createRemoveNodeEdits,
    ensureNamespaceEdit,
    setAttr,
    insertChildAt,
    removeNode,
    moveNodeTo,
} from './source/patcher.js';
export {
    SIDE_ATTR_MAP,
    MARGIN_ATTR_MAP,
    validateConstraintTarget,
    setConstraintAnchor,
    clearConstraintSide,
    setConstraintMargin,
    setConstraintBias,
    clearAllConstraints,
} from './ops/constraintGraph.js';
export { ATTR_SCHEMAS, getAttrSchemaForNode } from './catalog/attrSchema.js';
export { CONTAINER_SCHEMAS } from './catalog/containerSchemas.js';
export { LAYOUT_PARENT_SCHEMAS } from './catalog/layoutParentSchemas.js';
export { WIDGET_SCHEMAS, DESIGN_TOOLS_ATTRS } from './catalog/widgetSchemas.js';
export {
    WIDGET_CATALOG,
    searchWidgetCatalog,
    validateInsertTarget,
    buildCatalogSnippet,
} from './catalog/widgetCatalog.js';
export { lintLayoutXml } from './catalog/layoutLint.js';
export {
    SYSTEM_DRAWABLE_PRESETS,
    sanitizeResName,
    buildShapeDrawableXml,
    parseShapeDrawableXml,
    suggestAttributes,
    suggestAttrValues,
} from './catalog/drawableBuilder.js';
export {
    getAlignBarMode,
    clearRelativeRules,
    applyCenter,
    applyMatchSize,
    addGuidelineHelper,
    clearViewConstraints,
} from './ops/alignOps.js';


