import fs from 'node:fs';
import path from 'node:path';

// Mirror Vite's raw Markdown glob in the VM tests against temporary projects.
export function postFixture(root) {
  const dir = path.join(root, 'src/content/posts');
  const files = fs.readdirSync(dir, { recursive: true }).filter(file => file.endsWith('.md'));
  return { postSources: Object.fromEntries(files.map(file => [
    '../content/posts/' + file.replaceAll('\\', '/'), fs.readFileSync(path.join(dir, file), 'utf8'),
  ])) };
}
