import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');

async function loadEsbuild() {
    try {
        return await import('esbuild');
    } catch {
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

    await Promise.all([
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/index.js')],
            format: 'esm',
            platform: 'browser',
            outfile: path.join(distDir, 'xhln.esm.js')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/index.js')],
            format: 'cjs',
            platform: 'neutral',
            mainFields: ['module', 'main'],
            outfile: path.join(distDir, 'xhln.cjs')
        }),
        esbuild.build({
            ...shared,
            entryPoints: [path.join(__dirname, 'src/index.js')],
            format: 'iife',
            globalName: 'XHLN',
            platform: 'browser',
            minify: true,
            outfile: path.join(distDir, 'xhln.global.js')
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

    const { ENGINE_STYLES } = await import(pathToFileURL(path.join(__dirname, 'src/styles/engineStyles.js')).href);
    const nativeCss = `${ENGINE_STYLES}
.xhln-native-canvas { position: relative; overflow: hidden; user-select: none; }
.xhln-hit-node { outline: none; transition: outline-color 0.08s ease; }
.xhln-hit-node[data-xhln-selected="true"] { outline: 2px solid #2563eb; outline-offset: -1px; }
`;
    await fs.writeFile(path.join(distDir, 'xhln.css'), nativeCss, 'utf-8');
    console.log('xhln build complete -> dist/');
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
