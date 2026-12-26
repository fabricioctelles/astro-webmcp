/**
 * Builds a real Astro site and runs the emitted client the way a browser would:
 * classic scripts must parse as classic scripts, and the module must register the tools.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
import { build } from 'astro';
import { create, insert, save } from '@orama/orama';
import webmcp from '../dist/index.js';

const root = fileURLToPath(new URL('./fixture/', import.meta.url));
const CSS_MARK = ':tool-form-active';
let work;

before(async () => { work = await mkdtemp(join(tmpdir(), 'astro-webmcp-')); });
after(async () => { await rm(work, { recursive: true, force: true }); });

async function buildSite(name, options) {
  const outDir = join(work, name);
  await build({
    root, outDir, cacheDir: join(work, `${name}-cache`), configFile: false, logLevel: 'error',
    site: 'https://example.com', integrations: [webmcp(options)],
  });
  const html = await readFile(join(outDir, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attributes, code]) => ({
    isModule: /type="module"/.test(attributes), src: attributes.match(/src="([^"]+)"/)?.[1], code,
  }));
  return { outDir, html, scripts };
}

/** Runs the emitted module with a fake WebMCP browser and returns what it registered. */
async function runClient(name, { outDir, scripts }, responses = {}) {
  const modules = scripts.filter((s) => s.isModule);
  assert.equal(modules.length, 1);
  let file = modules[0].src && join(outDir, modules[0].src);
  if (!file) {
    file = join(work, `${name}-client.mjs`);
    await writeFile(file, modules[0].code);
  }

  const manifest = JSON.parse(await readFile(join(outDir, '_webmcp/manifest.json'), 'utf8'));
  const tools = [];
  globalThis.document = {
    modelContext: { registerTool: (tool) => tools.push(tool) },
    adoptedStyleSheets: [],
    // Vite's modulepreload polyfill probes this and exits when supported
    createElement: () => ({ relList: { supports: () => true } }),
  };
  globalThis.CSSStyleSheet = class { replaceSync(css) { this.css = css; } };
  globalThis.fetch = async (url) => ({ ok: true, json: async () => responses[url] ?? manifest });
  await import(pathToFileURL(file).href);
  for (let i = 0; i < 50 && !globalThis.__WEBMCP_ABORT__; i++) await new Promise((r) => setTimeout(r, 10));
  delete globalThis.__WEBMCP_ABORT__;
  return { tools, sheets: globalThis.document.adoptedStyleSheets };
}

test('emits valid scripts and registers the built-in and custom tools', async () => {
  const site = await buildSite('default', {
    customTools: [{ name: 'echo', description: 'Echo </script>', inputSchema: { type: 'object' }, executeBody: 'return safeOutput(params);' }],
  });

  for (const script of site.scripts.filter((s) => !s.isModule)) assert.doesNotThrow(() => new Script(script.code));
  assert.ok(!site.html.includes('sourceMappingURL'));

  const { tools, sheets } = await runClient('default', site);
  assert.deepEqual(tools.map((t) => t.name), ['search_content', 'list_sections', 'go_to', 'get_page_info', 'echo']);
  const result = await tools[0].execute({ query: 'widgets' });
  assert.equal(JSON.parse(result.content[0].text)[0].title, 'Fixture home');
  assert.match(sheets[0].css, new RegExp(CSS_MARK));
});

test('declarativeCSS: false applies no stylesheet', async () => {
  const site = await buildSite('no-css', { declarativeCSS: false });
  const { tools, sheets } = await runClient('no-css', site);
  assert.equal(tools.length, 4);
  assert.equal(sheets.length, 0);
});

test('orama backend is bundled and searches the prebuilt index', async () => {
  const db = create({ schema: { url: 'string', title: 'string', description: 'string' } });
  insert(db, { url: '/gears/', title: 'Gears', description: 'Only in the Orama index' });
  const site = await buildSite('orama', { search: { backend: 'orama', oramaIndexUrl: '/orama.json' } });
  const { tools } = await runClient('orama', site, { '/orama.json': JSON.parse(JSON.stringify(save(db))) });
  const result = await tools[0].execute({ query: 'gears' });
  assert.equal(JSON.parse(result.content[0].text)[0]?.url, '/gears/');
});
