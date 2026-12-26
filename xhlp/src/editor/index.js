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
