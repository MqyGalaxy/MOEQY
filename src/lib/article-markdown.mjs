import { Marked } from 'marked';
import { parseButton } from './article-button.mjs';

const escapeHtml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// A dedicated Marked instance keeps the directive out of documents and work pages.
const articles = new Marked({
  breaks: true,
  extensions: [{
    name: 'articleButton',
    level: 'block',
    start(src) {
      const index = src.indexOf('\n::button[');
      if (index !== -1) return index + 1;
    },
    tokenizer(src) {
      const match = /^::button\[[^\n]*(?:\n|$)/.exec(src);
      if (match) return { type: 'articleButton', raw: match[0], button: parseButton(match[0]) };
    },
    renderer(token) {
      // Never pass a malformed directive back to the ordinary Markdown link parser.
      if (!token.button) return '<p><code>' + escapeHtml(token.raw.trim()) + '</code></p>\n';
      const { label, href, destination } = token.button;
      const attrs = destination === 'external' ? ' target="_blank" rel="noopener noreferrer"' : '';
      return '<p class="article-action"><a class="article-button" href="' + escapeHtml(href) + '"' +
        attrs + '>' + escapeHtml(label) + '</a></p>\n';
    },
  }],
});

export function renderArticleMarkdown(body) {
  return articles.parse(body, { async: false });
}
