import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');

async function loadEsbuild() {
    try {
        return await import('esbuild');
    } catch {
        // Allow running build.mjs inside this workspace without duplicating node_modules
        const parentEsbuild = path.resolve(__dirname, '../node_modules/esbuild/lib/main.js');
        return await import(pathToFileURL(parentEsbuild).href);
    }
}

async function run() {
    const esbuild = await loadEsbuild();
    await fs.rm(distDir, { recursive: true, force: true });
    await fs.mkdir(path.join(distDir, 'adapters'), { recursive: true });

    const shared = {
        bundle: true,
        sourcemap: true,
        target: ['es2020'],
        logLevel: 'info'
    };

    // Browser / WebView / bundler builds (zero Node built-ins)
    await Promise.all([
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/index.js')],
            format: 'esm',
            platform: 'browser',
            outfile: path.join(distDir, 'xhlp.esm.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/index.js')],
            format: 'cjs',
            platform: 'neutral',
            mainFields: ['module', 'main'],
            outfile: path.join(distDir, 'xhlp.cjs')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/index.js')],
            format: 'iife',
            globalName: 'XHLP',
            platform: 'browser',
            minify: true,
            outfile: path.join(distDir, 'xhlp.global.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/webview.js')],
            format: 'esm',
            platform: 'browser',
            outfile: path.join(distDir, 'webview.esm.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/webview.js')],
            format: 'cjs',
            platform: 'neutral',
            mainFields: ['module', 'main'],
            outfile: path.join(distDir, 'webview.cjs')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/node.js')],
            format: 'esm',
            platform: 'node',
            external: ['node:fs/promises', 'node:path', 'node:fs'],
            outfile: path.join(distDir, 'node.esm.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/node.js')],
            format: 'cjs',
            platform: 'node',
            external: ['node:fs/promises', 'node:path', 'node:fs'],
            outfile: path.join(distDir, 'node.cjs')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/adapters/memoryFS.js')],
            format: 'esm',
            platform: 'browser',
            outfile: path.join(distDir, 'adapters/memory.esm.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/adapters/memoryFS.js')],
            format: 'cjs',
            platform: 'neutral',
            mainFields: ['module', 'main'],
            outfile: path.join(distDir, 'adapters/memory.cjs')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/adapters/acodeFS.js')],
            format: 'esm',
            platform: 'browser',
            outfile: path.join(distDir, 'adapters/acode.esm.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/adapters/acodeFS.js')],
            format: 'cjs',
            platform: 'neutral',
            mainFields: ['module', 'main'],
            outfile: path.join(distDir, 'adapters/acode.cjs')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/editor/index.js')],
            format: 'esm',
            platform: 'browser',
            outfile: path.join(distDir, 'editor.esm.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/editor/index.js')],
            format: 'cjs',
            platform: 'neutral',
            mainFields: ['module', 'main'],
            outfile: path.join(distDir, 'editor.cjs')
        })
    ]);

    // Extract pure minimal CSS asset
    const { ENGINE_STYLES } = await import(pathToFileURL(path.join(__dirname, 'src/styles/engineStyles.js')).href);
    await fs.writeFile(path.join(distDir, 'xhlp.css'), ENGINE_STYLES + '\n', 'utf-8');

    console.log('xhlp build complete -> dist/');
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
