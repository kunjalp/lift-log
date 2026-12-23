// Collects the site's files into www/, which goes inside the iPhone app.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
const files = readdirSync('.').filter(f => /\.(js|css|html|webmanifest)$/.test(f) && f !== 'sw.js');
for (const f of [...files, 'fonts', 'icons']) cpSync(f, `www/${f}`, { recursive: true });
