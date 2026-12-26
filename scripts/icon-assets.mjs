import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Keep the fragment after the version so every symbol in one sprite shares a request.
export function versionedUrl(url, root = 'dist') {
  const bytes = fs.readFileSync(path.join(root, url));
  const version = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  return url + '?v=' + version;
}

export function versionIcons(root) {
  const files = fs.readdirSync(root, { recursive: true }).map(file => '/' + file.split(path.sep).join('/'));
  const urls = new Map();
  for (const file of files) {
    if (/^\/(?:favicon\.(?:ico|svg)|img\/icon\/[\w-]+\.(?:svg|woff2?|ttf))$/.test(file)) {
      urls.set(file, versionedUrl(file, root));
    }
  }

  // Process the heart mask and the legacy icon font before hashing their stylesheets.
  for (const file of files.filter(f => f === '/img/icon/iconfont.css' || /^\/_astro\/.*\.css$/.test(f))) {
    const output = path.join(root, file);
    const css = fs.readFileSync(output, 'utf8');
    const updated = css.replace(/url\((['"]?)((?:\/img\/icon\/)?[\w-]+\.(?:svg|woff2?|ttf))(?:\?[^'")]+)?\1\)/g,
      (match, quote, name) => {
        const asset = path.posix.resolve(path.posix.dirname(file), name);
        return urls.has(asset) ? 'url(' + quote + urls.get(asset) + quote + ')' : match;
      });
    if (updated !== css) fs.writeFileSync(output, updated);
    if (updated.includes('/img/icon/')) urls.set(file, versionedUrl(file, root));
  }

  // Static HTML also contains SVG references from archived Markdown, outside Icon.astro.
  for (const file of files.filter(f => f.endsWith('.html') && !f.startsWith('/img/icon/'))) {
    const output = path.join(root, file);
    const html = fs.readFileSync(output, 'utf8');
    const updated = html.replace(/\bhref=(['"])(\/[^'"?#\s]+)(?:\?v=[a-f0-9]+)?(?=#|\1)/g,
      (match, quote, asset) => urls.has(asset) ? 'href=' + quote + urls.get(asset) : match);
    if (updated !== html) fs.writeFileSync(output, updated);
  }
}
