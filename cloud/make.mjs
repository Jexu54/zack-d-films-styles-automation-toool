// Runs the same web page in Chrome on GitHub's computer and saves the video.  node make.mjs <video-id> <out.mp4>
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [id, out] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const file = path.join(root, path.posix.normalize('/' + req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(file, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(8000, '127.0.0.1');

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto('http://127.0.0.1:8000/');
await page.waitForFunction(() => !document.getElementById('make').disabled, null, { timeout: 120_000 });
await page.selectOption('#pick', id);
await page.selectOption('#quality', 'fast');
await page.click('#make');

let status = '';
for (let i = 0; !/^(Done|Error)/.test(status); i++) {
  await new Promise((r) => setTimeout(r, 5000));
  const now = await page.textContent('#status');
  if (now !== status && (i % 6 === 0 || /^(Done|Error)/.test(now))) console.log(now);
  status = now;
}
if (status.startsWith('Error')) throw new Error(status);
const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
await download.saveAs(out);
await browser.close();
server.close();
