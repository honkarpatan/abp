import { LogManager } from '../core/LogManager.js';
import { ShapeDrawable } from './ShapeDrawable.js';
import { VectorDrawable } from './VectorDrawable.js';
import { ExtendedDrawables } from './ExtendedDrawables.js';

export class DrawableLoader {
    constructor(resourceResolver = null) {
        this.resolver = resourceResolver;
        this.shapeDrawable = new ShapeDrawable(resourceResolver);
        this.vectorDrawable = new VectorDrawable(resourceResolver);
        this.extended = new ExtendedDrawables(resourceResolver, this.shapeDrawable, this.vectorDrawable);
    }

    async process(ast, resolverOverride = null) {
        if (!ast) {
            LogManager.w('DrawableLoader', 'Received null AST for processing.');
            return null;
        }

        const resolver = resolverOverride || this.resolver;
        if (resolver && this.shapeDrawable.resolver !== resolver) {
            this.shapeDrawable.resolver = resolver;
            this.vectorDrawable.resolver = resolver;
            this.extended.resolver = resolver;
        }

        if (ast.type === 'vector') {
            return { type: 'svg', value: this.vectorDrawable.createSVG(ast) };
        }
        if (ast.type === 'shape') {
            return { type: 'css', value: this.shapeDrawable.createStyle(ast) };
        }
        if (ast.type === 'selector') {
            return { type: 'selector_ast', ast, resolver };
        }

        const extResult = await this.extended.process(ast);
        if (extResult) return extResult;

        LogManager.w('DrawableLoader', `Unknown drawable type: ${ast.type}`);
        return null;
    }
}