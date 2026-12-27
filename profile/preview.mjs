import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { xml } from './svg.mjs';
import { readConfig } from './data-model.mjs';

const config = await readConfig();
const port = Number(process.env.PORT ?? 4173);
const host = '127.0.0.1';

function panel(readme, theme) {
  const markup = readme.replace(/^<!--.*?-->\s*/, '')
    .replace(/<source [^>]+>/g, '')
    .replace(/src="([^"]+)-light\.svg"/g, `src="$1-${theme}.svg"`);
  const label = theme === 'light' ? 'Light' : 'Dark';
  return `<section id="${theme}" class="pane ${theme}" aria-label="${label} mode">
  <div class="readme"><div class="pane-label"><span>README.md</span><span>${label}</span></div>
  <article>${markup}</article></div></section>`;
}

function document(readme) {
  const name = xml(config.fullName || config.name);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${name} · GitHub profile preview</title>
  <style>
    * { box-sizing: border-box; }
    html { scroll-padding-top: 76px; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #0d1117; }
    header { align-items: center; background: #151b23; border-bottom: 1px solid #30363d; color: #f0f6fc;
      display: flex; justify-content: space-between; padding: 12px max(16px, 3vw); position: sticky; top: 0; z-index: 1; }
    h1 { font-size: 17px; margin: 0; }
    header span { color: #9da7b3; font-size: 13px; margin-left: .65em; }
    nav { display: flex; gap: 7px; }
    nav a { border: 1px solid #454c57; border-radius: 6px; color: #f0f6fc; font-size: 13px;
      padding: 6px 10px; text-decoration: none; }
    main { display: grid; }
    .pane { padding: 24px 12px 45px; min-width: 0; }
    .light { --border: #d0d7de; --canvas: #fff; --base: #f6f8fa; --text: #1f2328; }
    .dark { --border: #30363d; --canvas: #0d1117; --base: #080c10; --text: #f0f6fc; }
    .pane { background: var(--base); color: var(--text); }
    .readme { background: var(--canvas); border: 1px solid var(--border); border-radius: 8px;
      margin: auto; max-width: 896px; }
    .pane-label { border-bottom: 1px solid var(--border); display: flex; justify-content: space-between;
      padding: 12px 18px; font: 600 13px ui-monospace, monospace; }
    article { padding: clamp(10px, 3.5vw, 32px); }
    article img { max-width: 100%; height: auto; vertical-align: middle; }
    article p { margin: 0 0 12px; }
    article p:last-child { margin-bottom: 0; }
    @media (min-width: 1840px) { main { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 500px) { header span { display: none; } }
  </style>
</head>
<body>
  <header><h1>${name}<span>GitHub profile preview</span></h1><nav aria-label="Themes"><a href="#light">Light</a><a href="#dark">Dark</a></nav></header>
  <main>${panel(readme, 'light')}${panel(readme, 'dark')}</main>
</body>
</html>\n`;
}

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, `http://${host}`);
    if (pathname === '/') {
      const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(document(readme));
      return;
    }
    const match = /^\/profile\/cards\/([a-z0-9-]+\.svg)$/.exec(pathname);
    if (match) {
      const svg = await readFile(new URL(`./cards/${match[1]}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(svg);
      return;
    }
    response.writeHead(404).end('Not found');
  } catch (error) {
    if (error.code === 'ENOENT') response.writeHead(404).end('File missing. Run npm run render to generate the cards.');
    else {
      console.error(error);
      response.writeHead(500).end('Preview error');
    }
  }
}).listen(port, host, () => console.log(`Profile preview: http://${host}:${port}/`));
