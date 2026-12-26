import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { marked } from 'marked';
import { buttonDestination, formatButton, parseButton } from '../src/lib/article-button.mjs';
import { renderArticleMarkdown } from '../src/lib/article-markdown.mjs';

test('Button directives stand on their own, including between text lines and consecutive buttons', () => {
  const source = [
    'Before', '::button[作品](/works/?sort=abc#collection)', '::button[返回](#main)',
    '::button[Read](https://blog.moeqy.com/post(2)?ref=site&x=2)', 'After',
    '[普通链接](/privacy/)',
  ].join('\r\n');
  const $ = load(renderArticleMarkdown(source));
  assert.equal($('a.article-button').length, 3);
  assert.equal($('p').first().text(), 'Before');
  assert.equal($('a:not(.article-button)').text(), '普通链接');
  assert.equal($('.article-button').first().attr('href'), '/works/?sort=abc#collection');
  assert.equal($('.article-button[target]').length, 1);
  const blog = $('.article-button[target="_blank"]');
  assert.equal(blog.attr('rel'), 'noopener noreferrer');
  assert.equal(blog.attr('href'), 'https://blog.moeqy.com/post(2)?ref=site&x=2');
  assert.equal(buttonDestination('https://www.moeqy.com/works/'), 'internal');
  assert.equal(buttonDestination('http://example.org/'), 'external');
  assert.equal(buttonDestination('https://www.moeqy.com.example.com'), 'external');
  assert.doesNotMatch(marked.parse(source), /article-button/);
});

test('Button labels round trip as text, and invalid URLs and code samples produce no links', () => {
  const label = 'A [link] (B) \\ <img src=x> & "hi"';
  const source = formatButton(label, '/about/');
  assert.equal(parseButton(source).label, label);
  const $ = load(renderArticleMarkdown(source));
  assert.equal($('.article-button').text(), label);
  assert.equal($('img').length, 0);
  for (const href of ['javascript:alert(1)', 'data:text/html,hello', '//example.org', 'https://', '/\\example.org', '/"test', '/a b', 'https://user:pass@example.org']) {
    assert.equal(buttonDestination(href), null, href);
    assert.equal(load(renderArticleMarkdown(formatButton('Link', href)))('a').length, 0, href);
  }
  const code = '::button[Example](/privacy/)';
  const examples = load(renderArticleMarkdown(['~~~md',code,'~~~','','    '+code,'',String.fromCharCode(96)+code+String.fromCharCode(96)].join('\n')));
  assert.equal(examples('code').length, 3);
  assert.equal(examples('a').length, 0);
});
