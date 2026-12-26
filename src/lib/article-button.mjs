// Shared by the article renderer and the local editor. Labels are plain text.
export function buttonDestination(href) {
  if (!href || /[\s\\<>"\u0000-\u001f\u007f]/u.test(href)) return null;
  if (/^\/(?!\/)|^#./.test(href)) return 'internal';
  if (!/^https?:\/\/[^/?#]/i.test(href)) return null;
  try {
    const url = new URL(href);
    if (url.username || url.password) return null;
    return ['moeqy.com', 'www.moeqy.com'].includes(url.hostname) ? 'internal' : 'external';
  } catch {
    return null;
  }
}

export function formatButton(label, href) {
  return '::button[' + label.trim().replace(/[\\\]]/g, '\\$&') + '](' + href.trim() + ')';
}

export function parseButton(line) {
  const match = /^::button\[((?:\\.|[^\]\\\n])*)\]\(([^\n]*)\)$/.exec(line.trim());
  if (!match) return null;
  const label = match[1].replace(/\\([\\\]])/g, '$1').trim();
  const href = match[2].trim();
  const destination = buttonDestination(href);
  return label && destination ? { label, href, destination } : null;
}
