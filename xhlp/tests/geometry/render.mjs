import fs from 'node:fs';
import path from 'node:path';
import { renderDocument } from '../../src/index.js';

const dir = process.argv[2] || path.join(import.meta.dirname, 'fixtures');
const outDir = path.join(import.meta.dirname, 'out');
fs.mkdirSync(outDir, { recursive: true });

for (const f of fs.readdirSync(dir).filter((name) => name.endsWith('.xml')).sort()) {
    const xml = fs.readFileSync(path.join(dir, f), 'utf8');
    const [w, h] = (xml.match(/<!--\s*size:(\d+)x(\d+)/) || [, 360, 640]).slice(1).map(Number);
    try {
        const html = await renderDocument(xml, { width: w, height: h });
        fs.writeFileSync(path.join(outDir, f.replace(/\.xml$/, '.html')), html);
        console.log('ok', f, html.length);
    } catch (e) {
        console.log('FAIL', f, e.message);
    }
}
