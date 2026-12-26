import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { load } from 'cheerio';
import { marked } from 'marked';
import { Window } from 'happy-dom';

const read = file => fs.readFileSync(file, 'utf8');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const languages = [['', '发送邮件'], ['en/', 'Send an email'], ['ja/', 'メールを送る']];
const address = 'mail@moeqy.com';
const compile = (file, dependencies = {}) => {
  const exports = {};
  const code = ts.transpileModule(read(file), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(code, { exports, Buffer, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
  return exports;
};
const config = compile('src/lib/contact.ts');
const htmlHelpers = compile('src/lib/contact-html.ts', { cheerio: { load }, './contact': config });

const mailto = 'mailto:' + address;

test('Native email links are present before scripts run, separate from footer navigation', () => {
  const pages = walk('dist').filter(file => file.endsWith('.html') && !file.includes(path.join('img', 'icon')));
  assert.ok(pages.length);
  for (const file of pages) {
    const $ = load(read(file));
    const lang = $('html').attr('lang');
    const prefix = lang === 'zh-CN' ? '' : lang + '/';
    const footer = $('.footer-contact');
    assert.equal(footer.text().trim(), 'Contact Us', file);
    assert.equal(footer.attr('href'), '/' + prefix + 'about/#contact-us', file);
    assert.equal(footer.attr('target'), undefined, file);
    assert.equal($('[data-email], .footer-contact svg').length, 0, file);
    assert.doesNotMatch($.text(), /mail#moeqy\.com/i, file);
    assert.ok(!$('meta[name="description"]').attr('content')?.includes(address), file);
    assert.ok(!$('.news-row').text().includes(address), file);
    for (const area of ['.side-nav', '#site-menu', '.site-footer']) {
      const icon = $(area).find('use[href$="#icon-youxiang"]').closest('a');
      assert.equal(icon.length, 1, file);
      assert.equal(icon.attr('href'), mailto, file);
      assert.ok(icon.attr('aria-label'), file);
    }
    $('a[href^="mailto:"]').each((_, el) => {
      assert.equal($(el).attr('href'), mailto, file);
      assert.equal($(el).attr('target'), undefined, file);
      if ($(el).parents('main').length) assert.ok($(el).text().includes(address), file);
    });
  }
});

test('Feedback, FAQ, privacy and archived articles show the working recipient in context', () => {
  for (const [prefix] of languages) {
    for (const [route, scope] of [['feedback', '.feedback-links'], ['faq', '.faq-answer'], ['privacy', 'article.prose']]) {
      const $ = load(read('dist/' + prefix + route + '/index.html'));
      const email = $(scope).find('a[href="' + mailto + '"]');
      assert.equal(email.length, 1, prefix + route);
      assert.equal(email.parents('[hidden]').length, 0);
      assert.equal((route === 'feedback' ? email.find('.email-address') : email).text(), address);
    }
  }
  for (const prefix of ['', 'en/']) {
    for (const [post, count] of [['gonggao/20220325', 2], ['gonggao/20250708', 1], ['news/20250708', 1]]) {
      const $ = load(read('dist/' + prefix + post + '/post-1/index.html'));
      assert.equal($('article.prose a[href="' + mailto + '"]').length, count);
    }
  }
});

test('All six contact modules preserve social accounts and display the email address', () => {
  for (const [prefix] of languages) for (const route of ['about', 'help/translate']) {
    const $ = load(read(`dist/${prefix}${route}/index.html`));
    assert.equal($('#contact-us').length, 1);
    assert.equal($('#contact-heading').length, 1);
    assert.equal($('.about-contact').length, 0);
    assert.deepEqual($('.contact-links a').map((_, el) => $(el).attr('href')).get(), [
      'https://github.com/MqyGalaxy', mailto, 'https://space.bilibili.com/147114872', 'https://music.163.com/#/user/home?id=431446496',
    ]);
    assert.equal($('.contact-link-email .email-address').text(), address);
    assert.equal($('.contact-decoration').attr('aria-hidden'), 'true');
  }
  // Preserve Japanese copy after the original contact block, and all other prose.
  for (const route of ['about', 'help-translate', 'privacy']) {
    const $ = load(read(`dist/ja/${route.replace('help-translate', 'help/translate')}/index.html`));
    const expected = load(marked.parse(read(`src/content/documents/ja/${route}.md`)));
    expected('.about-contact').parent().remove();
    $('.contact-section').remove();
    const clean = text => text.replace(/\s+/g, '');
    assert.equal(clean($('article.prose').text()), clean(expected.text()));
  }
});

test('Legacy address conversion preserves structure, literal markup, unrelated links and source order', () => {
  const input = '<p>A &lt;b&gt; &amp; mail#moeqy.com <code>mail@moeqy.com</code> (please replace # with @)</p><a href="mailto:mail@moeqy.com">Email</a><a href="https://example.com">keep me</a>';
  const output = htmlHelpers.linkContactEmail(input);
  const $ = load(output);
  assert.equal($('[href^="mailto:"]').length, 3);
  assert.equal($('a a').length, 0);
  assert.equal($('b').length, 0);
  assert.equal($('p').text(), 'A <b> & mail@moeqy.com mail@moeqy.com');
  assert.equal($('code a').length, 1);
  assert.equal($('a[href="https://example.com"]').text(), 'keep me');
  assert.equal(htmlHelpers.linkContactEmail(output), output);
  const parts = htmlHelpers.documentContactParts('<p>before</p><div class="layout-1"><div>title</div><p class="about-contact">old</p></div><p>after</p>');
  assert.deepEqual(Array.from(parts), ['<p>before</p>', '<p>after</p>']);
});

const siteCode = ts.transpileModule(read('src/scripts/site.ts'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
function setup(prefix) {
  const w = new Window({ url: `https://www.moeqy.com/${prefix}about/`, settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableIframePageLoading: true } });
  w.document.write(read(`dist/${prefix}about/index.html`).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ''));
  w.eval(siteCode);
  return w;
}

test('Site scripts leave mouse and keyboard-generated clicks to the browser', () => {
  for (const [prefix, label] of languages) {
    const w = setup(prefix);
    try {
      for (const selector of ['.side-nav', '#site-menu', '.site-footer', '.contact-section']) {
        const anchor = w.document.querySelector(selector + ' a[href^="mailto:"]');
        if (selector !== '.contact-section') assert.equal(anchor.getAttribute('aria-label'), label);
        assert.equal(anchor.tabIndex, 0);
        for (const detail of [0, 1]) {
          const event = new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail });
          (detail ? anchor.querySelector('use') : anchor).dispatchEvent(event);
          assert.equal(event.defaultPrevented, false);
          assert.equal(anchor.getAttribute('href'), mailto);
        }
      }
    } finally {
      w.happyDOM.abort();
    }
  }
});
