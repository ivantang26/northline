// Render the live site at exact frame times, including the SVG and DOM layers.
// The reference MP4 isn't required to export a new cut.
import { chromium } from 'playwright';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdir, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { serve } from '../server.mjs';
import { fps, frames } from '../src/film.mjs';

const here = resolve('exports');
await mkdir(here, { recursive: true });
const output = resolve(here, 'northline-migration.mp4');
const partial = resolve(here, 'northline-' + process.pid + '.mp4');
const server = serve(0);
await once(server, 'listening');
let browser, encoder;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('requestfailed', req => errors.push(req.url()));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frame=0`);
  await page.waitForFunction(() => typeof window.renderFrame === 'function' || !document.querySelector('#error').hidden);
  if (await page.locator('#error').isVisible()) throw Error('Could not start renderer. ' + errors.join('\n'));

  encoder = spawn(ffmpeg.path, [
    '-nostdin', '-loglevel', 'error', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(fps),
    '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-threads', '4',
    '-maxrate', '9M', '-bufsize', '10M',
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
    '-movflags', '+faststart', '-y', partial
  ], { windowsHide: true, stdio: ['pipe','ignore','inherit'] });
  const completed = once(encoder,'close');
  encoder.stdin.on('error', e => errors.push(e.message));
  for (let i = 0; i < frames; i++) {
    if (errors.length) throw Error(errors.join('\n'));
    await page.evaluate(n => window.renderFrame(n), i);
    const image = await page.screenshot({ type: 'jpeg', quality: 97 });
    if (encoder.exitCode !== null || encoder.stdin.destroyed) throw Error('FFmpeg stopped before the last frame');
    if (!encoder.stdin.write(image)) await once(encoder.stdin, 'drain');
    if ((i+1)%fps === 0) console.log(`${i+1}/${frames} frames`);
  }
  encoder.stdin.end();
  const [code] = await completed;
  if (code !== 0 || errors.length) throw Error('Encoding failed. ' + errors.join('\n'));
  await rename(partial, output);
  console.log(output);
} finally {
  if (encoder?.exitCode === null) encoder.kill();
  await browser?.close();
  server.close();
  await rm(partial, { force:true });
}
