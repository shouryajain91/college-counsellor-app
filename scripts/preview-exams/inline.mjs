// Puts the built script and styles inside index.html, so the preview is a single file. Prints the page.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const dir = new URL('./dist/', import.meta.url).pathname;
let html = readFileSync(join(dir, 'index.html'), 'utf8');
const assets = join(dir, 'assets');
for (const f of readdirSync(assets)) {
  const body = readFileSync(join(assets, f), 'utf8');
  if (f.endsWith('.js')) html = html.replace(new RegExp(`<script[^>]*src="\\./assets/${f.replace('.', '\\.')}"[^>]*></script>`), () => `<script type="module">${body.replace(/<\/script/gi, '<\\/script')}</script>`);
  if (f.endsWith('.css')) html = html.replace(new RegExp(`<link[^>]*href="\\./assets/${f.replace('.', '\\.')}"[^>]*>`), () => `<style>${body}</style>`);
}
if (/assets\//.test(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ''))) throw new Error('an asset was left outside the page');
process.stdout.write(html);
