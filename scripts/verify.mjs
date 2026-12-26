import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { parse } from 'yaml';
import { createHash } from 'node:crypto';
import { renderArticleMarkdown } from '../src/lib/article-markdown.mjs';
import { versionedUrl } from './icon-assets.mjs';
import { colorizeCovers, resolvePostCover } from '../src/data/post-covers.mjs';
import { pickupText } from '../src/lib/pickup-data.mjs';
const root = path.resolve('dist');
const walk = dir => fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const clean = s => s.replace(/\s+/g,'').replaceAll('↗','').trim();
// Only the intentionally replaced email text is normalized; all other prose
// still has to match the archive. Contact sections are checked independently.
const emailCopy = text => text
  .replace(/\s*(?:（请将\s*#\s*改为\s*@）|\(please replace\s*#\s*with\s*@\)|\(please change\s*#\s*to\s*@\)|（#を@に置き換えてください）|请将#修改为@。)/gi, '')
  .replace(/mail[@#]moeqy\.com/gi, 'mail@moeqy.com');
const resolveUrl = url => {
  const pathname=decodeURIComponent(new URL(url,'https://www.moeqy.com').pathname);
  const direct=path.join(root,pathname);
  return fs.existsSync(direct) && fs.statSync(direct).isFile() ? direct : path.join(direct,'index.html');
};
const legacy=JSON.parse(fs.readFileSync('src/data/legacy-routes.json','utf8'));
for(const route of legacy) assert.ok(fs.existsSync(resolveUrl('/'+route)),`Missing old route: ${route}`);
const errors=[];
const pages=walk(root).filter(f=>f.endsWith('.html')&&!f.includes(path.join('img','icon')));
let linkCount=0;
const iconFiles = new Map();
const checkedStyles = new Set();
const checkVersion = href => {
  const file = href.split('?')[0];
  assert.match(file, /^\/(?!\/)/, 'Icons must be served locally');
  assert.equal(href, versionedUrl(file, root), 'Stale icon asset: ' + href);
};
function checkStyle(css, base) {
  assert.doesNotMatch(css, /@import\s+(?:url\()?\s*["']?(?:https?:)?\/\//i, 'External CSS import: ' + base);
  for (const [, value] of css.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) {
    if (value.startsWith('data:')) continue;
    const url = new URL(value, base);
    if (!/\.(?:woff2?|ttf|eot|otf)$/i.test(url.pathname) && !url.pathname.startsWith('/img/icon/')) continue;
    assert.equal(url.origin, 'https://www.moeqy.com', 'External font or icon: ' + value);
    assert.ok(fs.existsSync(resolveUrl(url.pathname)), 'Missing font or icon: ' + value);
    if (url.pathname.startsWith('/img/icon/')) checkVersion(url.pathname + url.search);
  }
}
const noticeSettings=JSON.parse(fs.readFileSync('src/data/home-notice.json','utf8'));
const noticeTranslations=new Map();
const noticeIds=new Set();
for(const file of pages){
  const $=load(fs.readFileSync(file,'utf8'));
  assert.equal($('main').length,1,`Main landmark: ${file}`);
  assert.equal($('h1').length,1,`Page title: ${file}`);
  assert.ok($('html').attr('lang'),`Document language: ${file}`);
  const notice=$('body > .privacy-notice');
  assert.equal(notice.length,Number(noticeSettings.enabled),`Site notice: ${file}`);
  if(noticeSettings.enabled){
    const lang=$('html').attr('lang');
    if(!noticeTranslations.has(lang))noticeTranslations.set(lang,parse(fs.readFileSync(`src/data/${lang}.yml`,'utf8')).index.window);
    const copy=noticeTranslations.get(lang);
    assert.equal(notice.find('.notice-message > span').text(),copy.text,file);
    assert.equal(notice.find('.notice-message a').attr('href') || '',copy.href,file);
    assert.equal(notice.attr('data-notice-style'),noticeSettings.style,file);
    assert.match(notice.attr('data-notice-id'),/^[a-f0-9]{16}$/,file);
    noticeIds.add(notice.attr('data-notice-id'));
    assert.equal(notice.find('button[data-dismiss-notice]').length,1,file);
    assert.equal(notice.find('script[data-notice-init]').length,1,file);
  }
  const languageChoices=$('#language-dialog .language-choices a');
  assert.equal(languageChoices.length,3,`All languages in dialog: ${file}`);
  assert.equal(languageChoices.filter('[aria-current]').attr('hreflang'),$('html').attr('lang'),`Current language: ${file}`);
  languageChoices.each((_,choice)=>{
    const code=$(choice).attr('hreflang');
    assert.equal($(choice).attr('href'),$(`.header-language a[lang="${code}"]`).attr('href'),`Language destination: ${file}`);
  });
  $('link[rel~="icon"]').each((_, el) => checkVersion($(el).attr('href')));
  $('link[rel="stylesheet"]').each((_, el) => {
    const href = $(el).attr('href');
    if (checkedStyles.has(href)) return;
    const url = new URL(href, 'https://www.moeqy.com');
    assert.equal(url.origin, 'https://www.moeqy.com', 'External stylesheet: ' + href);
    const css = fs.readFileSync(resolveUrl(href), 'utf8');
    if (css.includes('/img/icon/')) checkVersion(href);
    checkStyle(css, url);
    checkedStyles.add(href);
  });
  $('style').each((_, el) => checkStyle($(el).text(), 'https://www.moeqy.com/'));
  // Every UI icon must have explicit geometry and a real local SVG target.
  // This catches new font placeholders and missing sprite symbols at build time.
  $('.ui-icon').each((_, el) => {
    const icon = $(el);
    assert.equal(el.tagName, 'svg', `Use the shared SVG Icon component: ${file}`);
    assert.match(icon.attr('viewBox') || '', /^0 0 \d+ \d+$/, `Icon viewBox: ${file}`);
    assert.equal(icon.attr('aria-hidden'), 'true', `Decorative icon accessibility: ${file}`);
    assert.ok(icon.find('use[href]').length, `Missing SVG reference: ${file}`);
  });
  $('svg use[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (href.startsWith('#')) return;
    const [asset, id] = href.split('#');
    assert.ok(asset && id, `Icon source: ${file}`);
    if (!iconFiles.has(asset)) {
      checkVersion(asset);
      iconFiles.set(asset, load(fs.readFileSync(resolveUrl(asset), 'utf8'), { xmlMode: true }));
    }
    assert.equal(iconFiles.get(asset)(`[id="${id}"]`).length, 1, `Missing icon ${asset}#${id}`);
  });
  const ids=$('[id]').map((_,e)=>$(e).attr('id')).get();
  assert.equal(ids.length,new Set(ids).size,`Duplicate IDs: ${file}`);
  $('[href], [src], [poster]').each((_,el)=>{
    for(const attr of ['href','src','poster']){
      const value=$(el).attr(attr); if(!value||value.startsWith('#')||/^(mailto:|data:|https?:|\/\/)/.test(value))continue;
      const base='/'+path.relative(root,file).replaceAll('\\','/');
      const resolved=new URL(value,'https://www.moeqy.com'+base);
      const target=resolveUrl(resolved.pathname);
      linkCount++;
      if(!fs.existsSync(target))errors.push(`${path.relative(root,file)}: ${attr}=${value}`);
    }
  });
  $('[role=tab]').each((_,el)=>assert.ok($(`[id="${$(el).attr('aria-controls')}"]`).length,`Tab panel missing: ${file}`));
}
assert.equal(noticeIds.size,Number(noticeSettings.enabled),'One notice identity across every page and language');
assert.deepEqual([...new Set(errors)],[], 'Broken internal links or resources');
const docs=JSON.parse(fs.readFileSync('src/data/documents.json','utf8'));
for(const [key,html] of Object.entries(docs)){
  const [lang,...segments]=key.split('/');
  const out=load(fs.readFileSync(resolveUrl(`/${lang==='en'?'en/':''}${segments.join('/')}/`),'utf8'));
  const expected=load(html);
  if(segments.join('/')==='help/translate') expected('.block').filter((_,el)=>expected(el).find('.about-title').text().startsWith('日本語')).find('.block-tag span').text(lang==='en'?'Implemented':'已上线');
  const oldContact = expected('.about-contact').parent('.layout-1');
  assert.equal(out('.contact-section').length, oldContact.length, `Contact section preserved: ${key}`);
  oldContact.remove();
  out('.contact-section').remove();
  assert.equal(clean(out('article.prose').text()),clean(emailCopy(expected.text())),`Incomplete document ${key}`);
}
const sourcePosts=walk('src/content/posts').filter(f=>f.endsWith('.md')).filter(file=>parse(fs.readFileSync(file,'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]).draft!==true);
const coverSprite=versionedUrl('/img/icon/news.svg',root);
function checkCovers($, selector, expectedPosts) {
  const cards=$(selector);
  const covers=colorizeCovers(expectedPosts.map(resolvePostCover));
  assert.equal(cards.length,expectedPosts.length,selector);
  cards.each((index,el)=>{
    const post=expectedPosts[index], expected=covers[index], cover=$(el).find('.post-cover');
    assert.equal(cover.length,1,post.slug);
    assert.equal(cover.attr('data-cover-tone'),expected.tone,post.slug);
    if ($(el).is('.archive-news-card')) assert.equal($(el).attr('data-cover-tone'),expected.tone,post.slug);
    if(expected.image){
      const src=cover.find('img').attr('src');
      assert.equal(src?.split('?')[0],expected.image,post.slug);
    }else{
      assert.equal(cover.find('.news-illustration use').last().attr('href'),coverSprite+'#'+expected.illustration,post.slug);
    }
  });
}
const legacyHtml=JSON.parse(fs.readFileSync('src/data/legacy-post-html.json','utf8'));
const legacyHashes=JSON.parse(fs.readFileSync('src/data/legacy-post-hashes.json','utf8'));
const legacyBodyHashes=JSON.parse(fs.readFileSync('src/data/legacy-post-body-hashes.json','utf8'));
const postMetadata=[];
for(const file of sourcePosts){
  const raw=fs.readFileSync(file,'utf8'); const meta=parse(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
  const slug=path.relative('src/content/posts',file).replaceAll('\\','/').replace(/\.md$/,'');
  postMetadata.push({...meta,slug});
  const body=raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n([\s\S]*)$/)[1];
  const original=legacyHashes[slug]===createHash('sha256').update(raw).digest('hex') || legacyBodyHashes[slug]===createHash('sha256').update(body.replaceAll('\r\n','\n')).digest('hex');
  const expected=original?legacyHtml[slug]:renderArticleMarkdown(body.replace('<!--more-->','<span id="more"></span>'));
  for(const prefix of (meta.lang || meta.language)==='ja' ? ['ja/'] : ['','en/']){
    const p=load(fs.readFileSync(resolveUrl('/'+prefix+slug+'/'),'utf8'));
    assert.ok(p('h1').text().includes(meta.title),`Article title missing ${slug}`);
    assert.ok(p('article.prose').text().trim().length>0,`Article content missing ${slug}`);
    assert.equal(clean(p('article.prose').text()),clean(emailCopy(load(expected).text())),`Article content differs from ${original?'legacy snapshot':'current Markdown'}: ${slug}`);
  }
}
const faq=load(fs.readFileSync(resolveUrl('/faq/'),'utf8'));
assert.equal(faq('.faq-panel details').length,14);
assert.equal(faq('.faq-tabs [role=tab]').length,5);
for(const lang of ['','en/']){
  const p=load(fs.readFileSync(resolveUrl('/'+lang+'pages/'),'utf8'));
  assert.equal(p('.news-row, .archive-news-card').length,sourcePosts.length,'Complete all-posts page');
}
const zhCount=postMetadata.filter(p=>p.lang==='zh-CN').length,enCount=postMetadata.filter(p=>p.lang==='en').length,tagCount=postMetadata.filter(p=>p.lang==='zh-CN' && (p.tag || p.tags || []).map(String).includes('1')).length;
const expectedCounts={'/archives/':Math.min(6,zhCount),'/archives/page/2/':Math.min(6,zhCount>6?zhCount-6:zhCount),'/tags/1/':Math.min(6,tagCount),'/tags/1/page/2/':Math.min(6,tagCount>6?tagCount-6:tagCount),'/en/archives/':Math.min(6,enCount)};
for(const [route,count] of Object.entries(expectedCounts))assert.equal(load(fs.readFileSync(resolveUrl(route),'utf8'))('.news-row, .archive-news-card').length,count,`Legacy pagination: ${route}`);
const configuredPickups=JSON.parse(fs.readFileSync('src/data/pickups.json','utf8')).filter(item=>item.enabled!==false);
const rotation=JSON.parse(fs.readFileSync('src/data/pickup-settings.json','utf8'));
assert.ok(configuredPickups.length,'At least one enabled PICK UP visual');
for(const [lang,prefix] of [['zh-CN',''],['en','en/'],['ja','ja/']]){
  const home=load(fs.readFileSync(resolveUrl('/'+prefix),'utf8'));
  const items=JSON.parse(home('[data-pickup-data]').text());
  const dictionary=parse(fs.readFileSync(`src/data/${lang}.yml`,'utf8'));
  assert.deepEqual(items.map(item=>item.id),configuredPickups.map(item=>item.id),'Enabled PICK UP order');
  assert.equal(new Set(items.map(item=>item.id)).size,items.length);
  assert.equal(home('[data-pickup-select]').length,items.length);
  assert.equal(home('#pickup').attr('data-interval'),String(rotation.interval));
  assert.equal(home('#pickup').attr('data-autoplay'),String(rotation.autoplay));
  for(const [index,item] of items.entries()){
    const config=configuredPickups[index],copy=pickupText(config,lang,dictionary);
    assert.equal(item.title,copy.title);
    assert.equal(item.description,copy.description);
    assert.equal(item.href,copy.href);
    assert.equal(item.titleHref,copy.titleHref||copy.href);
    assert.equal(item.poster,config.poster);
    assert.equal(item.video,config.video);
    for(const url of [item.poster,item.video,item.href,item.titleHref].filter(value=>value?.startsWith('/')))
      assert.ok(fs.existsSync(resolveUrl(url)),`Missing PICK UP resource: ${url}`);
    assert.ok(item.title && item.description && item.cta && item.category && item.status,'Complete PICK UP copy');
  }
  const first=items[0];
  assert.equal(clean(home('#pickup h1').text()),clean(first.title));
  assert.equal(home('#pickup h1 a').attr('href'),first.titleHref);
  assert.equal(home('#pickup .feature-button').attr('href'),first.href);
  assert.equal(clean(home('.pickup-description').text()),clean(first.description));
  assert.equal(clean(home('#pickup-introduction>p').text()),clean(first.description));
  assert.equal(home('#pickup .pickup-meta time').attr('datetime'),first.date);
  assert.equal(home('#pickup video source').attr('src'),first.video);
  assert.equal(home('#pickup .pickup-poster').attr('src'),first.poster);
  assert.equal(home('#pickup [data-video-open]').attr('data-player'),first.player);
}
for(const prefix of ['', 'en/']){
  const home=load(fs.readFileSync(resolveUrl('/'+prefix),'utf8'));
  const about=load(fs.readFileSync(resolveUrl('/'+prefix+'about/'),'utf8'));
  const archive=load(fs.readFileSync(resolveUrl('/'+prefix+'archives/'),'utf8'));
  assert.deepEqual(home('main>section[id]').map((_,e)=>home(e).attr('id')).get(),['pickup','introduction','news','works','about']);
  assert.equal(home('.hero').length,0);assert.equal(about('.hero').length,1);
  assert.equal(home('.interest-panel').length,4);assert.equal(about('.interest-panel').length,0);
  const introSource=parse(fs.readFileSync(`src/data/${prefix ? 'en' : 'zh-CN'}.yml`,'utf8')).index;
  assert.deepEqual(home('.intro-copy>p').map((_,e)=>home(e).text()).get(),[introSource.about.text1,introSource.about.text2]);
  for(const key of ['acgn','video','game','more']) {
    assert.equal(home(`#interest-${key} .interest-sheet>p`).text(),introSource.detailed[key].text,`Complete interest copy: ${prefix}${key}`);
    assert.equal(home(`#interest-${key}`).attr('hidden'),undefined,'All interests remain readable without JavaScript');
    assert.ok(!home(`#interest-${key} img`).attr('src').includes('MqyGalaxy'),'Use site mascot, not author persona');
  }
  assert.equal(about('.dream-ticker').length,1);assert.ok(about('#about-content').length);
  assert.equal(home('.home-news-card').length,3);
  const dateOf = post => String(post.date).replaceAll('/','-');
  const latest = postMetadata.filter(p=>p.lang===(prefix?'en':'zh-CN'))
    .sort((a,b)=>dateOf(b).localeCompare(dateOf(a)) || a.slug.localeCompare(b.slug));
  const hrefOf = post => '/' + prefix + post.slug + '/';
  assert.deepEqual(home('.home-news-card').map((_,e)=>home(e).attr('href')).get(), latest.slice(0,3).map(hrefOf));
  const pinned = latest.filter(p=>p.pinned===true);
  const ordered = [...pinned, ...latest.filter(p=>p.pinned!==true)];
  checkCovers(home,'.home-news-card',latest.slice(0,3));
  checkCovers(archive,'.archive-news-card',ordered.slice(0,6));
  for(const post of latest){
    const article=load(fs.readFileSync(resolveUrl(hrefOf(post)),'utf8'));
    checkCovers(article,'.news-compact .archive-news-card',latest.filter(item=>item!==post).slice(0,2));
  }
  assert.deepEqual(archive('.archive-news-card').map((_,e)=>archive(e).attr('href')).get(),ordered.slice(0,6).map(hrefOf));
  assert.deepEqual(archive('.news-pinned.news-featured .archive-news-card:has(.news-pin)').map((_,e)=>archive(e).attr('href')).get(),pinned.slice(0,6).map(hrefOf));
  assert.equal(home('.feature-button').length,2);
  assert.equal(home('#pickup div[data-video-surface]').length,1);
  assert.equal(home('#pickup button.pickup-play[data-video-open]').length,1);
  assert.equal(home('[data-video-surface][data-video-open]').length,0);
  assert.equal(home('.pickup-paper-cover').attr('aria-hidden'),'true');
  for(const profile of ['desktop','mobile']) {
    const paper=home(`#pickup-paper-${profile}-shape`).attr('d');
    const boundary=home(profile==='desktop'?'#pickup-curve path':'#pickup-curve-mobile path').attr('d');
    assert.equal(paper.replace(/^M0 1 /,'M0 0 ').replace(/ L1 1 Z$/,' L1 0 Z'),boundary);
    assert.equal(home(`.pickup-paper-${profile}>use[fill="#fdeef5"]`).length,1,'The foreground must contain opaque paper, not only a transparent texture');
  }
  assert.equal(home('[data-video-surface] .pickup-word-main').text(),'PICKUP');
  assert.equal(home('.pickup-graphic').attr('aria-hidden'),'true');
  assert.equal(home('#pickup h1').length,1);
  assert.equal(home('[data-pickup-select][aria-pressed="true"]').length,1);
  assert.equal(home('.pickup-summary').length,0);
  assert.equal(home('[data-introduction-open]').length,3);
  assert.equal(home('.pickup-note-board .pickup-note-works').attr('href'),'#works');
  const extensions = versionedUrl('/img/icon/extensions.svg');
  assert.equal(home('.pickup-note-letter .pickup-note-corner use').attr('href'),extensions+'#icon-plus-bold');
  assert.equal(home('.pickup-note-project>.ui-icon use').attr('href'),extensions+'#icon-gamepad');
  assert.equal(home('.pickup-note-empty').attr('aria-hidden'),'true');
  assert.equal(home('.pickup-expand .ui-icon use').attr('href'),versionedUrl('/img/icon/library.svg')+'#icon-window-down');
  home('[data-introduction-open]').each((_,trigger) => assert.equal(home(trigger).attr('href'),home('.pickup-actions .feature-button').attr('href')));
  assert.equal(home('.pickup-scroll').attr('href'),'#introduction');
  assert.equal(home('.pickup-scroll .ui-icon use').attr('href'),extensions+'#icon-scroll-down');
  assert.equal(home('.brand-white').attr('src'),'/images/moeqy-fff-logo.svg');
  assert.equal(home('.brand-white').attr('width'),home('.brand-color').attr('width'));
  assert.equal(home('.brand-white').attr('height'),home('.brand-color').attr('height'));
  assert.equal(home('.menu-toggle span').length,3);assert.equal(home('.menu-toggle small').length,0);
  assert.equal(home(`.header-language a[lang="${prefix ? 'zh-CN' : 'en'}"]`).attr('href'),prefix ? '/' : '/en/');
  assert.equal(about(`.header-language a[lang="${prefix ? 'zh-CN' : 'en'}"]`).attr('href'),prefix ? '/about/' : '/en/about/');
  const workData=JSON.parse(fs.readFileSync('src/data/works.json','utf8')).filter(work=>work.enabled);
  assert.equal(home('[data-work-panel]').length,workData.filter(work=>work.homeFeatured).length);
  assert.equal(new Set(workData.map(work=>work.id)).size,workData.length,'Unique work IDs');
  for(const work of workData){
    const text=work.text[prefix ? 'en' : 'zh-CN'] || work.text['zh-CN'];
    if(work.homeFeatured) {
      const panel=home(`#work-panel-${work.id}`);
      assert.equal(clean(panel.find('h3').text()),clean(text.title+(text.subtitle||'')));
      assert.equal(clean(panel.find('.works-copy>p').text()),clean(text.description));
      assert.equal(panel.find('.works-visit').attr('href'),work.href.startsWith('/') ? '/'+prefix+work.href.replace(/^\//,'') : work.href);
      assert.equal(panel.find('.works-visit').attr('target'),'_blank');
      assert.equal(panel.find('.works-detail-cover').attr('href'),`/${prefix}works/${work.id}/`);
    }
  }
  const directory=load(fs.readFileSync(resolveUrl(`/${prefix}works/`),'utf8'));
  assert.equal(directory('[data-work-panel]').length,workData.filter(work=>work.pageFeatured).length);
  assert.deepEqual(directory('[data-work-card]').map((_,el)=>directory(el).attr('data-work-card')).get(),workData.map(work=>work.id));
  assert.equal(directory('.side-nav [aria-current="page"] b').text(),'WORKS');
  assert.equal(home('.works-all-link a').attr('href'),`/${prefix}works/`);
  for(const work of workData) {
    const detailPath=`/${prefix}works/${work.id}/`;
    const detail=load(fs.readFileSync(resolveUrl(detailPath),'utf8'));
    assert.equal(detail('[data-work-detail]').attr('data-work-detail'),work.id);
    assert.equal(detail('h1').text(),work.text[prefix ? 'en' : 'zh-CN'].title);
    assert.ok(detail('.product-story h2').length);
    assert.equal(detail('.article-meta time').length,0);
    assert.equal(detail('.side-nav [aria-current="page"] b').text(),'WORKS');
    assert.equal(detail(`.header-language a[lang="${prefix ? 'zh-CN' : 'en'}"]`).attr('href'),`/${prefix ? '' : 'en/'}works/${work.id}/`);
    assert.ok(directory(`[data-work-card="${work.id}"] a[href="${detailPath}"]`).length >= 3);
  }
}
assert.ok(fs.existsSync(path.join(root,'sitemap.xml')));
console.log(`PASS: ${pages.length} pages with site notice checks; all ${legacy.length} legacy routes; ${sourcePosts.length} articles in their published languages; 6 complete documents; 14 FAQ answers; ${linkCount} internal links/assets; original archive pagination.`);
