// Normalize legacy email references at build time without changing archived sources.
import { load } from 'cheerio';
import type { Lang } from './content';
import { contactCopy, emailAddress, mailto } from './contact';

const addressPattern = new RegExp(emailAddress.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('@', '[@#]'), 'gi');
const oldInstructions = /\s*(?:（请将\s*#\s*改为\s*@）|\(please replace\s*#\s*with\s*@\)|\(please change\s*#\s*to\s*@\)|（#を@に置き換えてください）|请将#修改为@。)/gi;

export function protectContactText(text: string, lang: Lang): string {
  return text.replace(oldInstructions, '').replace(addressPattern, contactCopy[lang].send);
}

export function linkContactEmail(html: string): string {
  const $ = load(html, null, false);
  $('a[href]').each((_, element) => {
    const anchor = $(element);
    if (anchor.attr('href')?.toLowerCase() === mailto) {
      anchor.attr('href', mailto).removeAttr('target').removeAttr('rel');
    }
  });
  // Text nodes only: never insert markup into attributes or nest links.
  $('*').add($.root()).contents().each((_, node) => {
    if (node.type !== 'text' || $(node).parents('script, style, noscript').length) return;
    const original = node.data;
    const text = original.replace(oldInstructions, '');
    const parts = text.split(addressPattern);
    if (parts.length === 1) { node.data = text; return; }
    if ($(node).parents('a').length) { node.data = parts.join(emailAddress); return; }
    const fragment = $('<span></span>');
    parts.forEach((part, index) => {
      if (index) fragment.append($('<a></a>').attr('href', mailto).text(emailAddress));
      fragment.append($('<span></span>').text(part).contents());
    });
    $(node).replaceWith(fragment.contents());
  });
  return $.html();
}

// Preserve the contact section's exact position, including trailing Japanese copy.
export function documentContactParts(html: string): string[] {
  const $ = load(html, null, false);
  const contacts = $('.layout-1').filter((_, el) => $(el).children('.about-contact').length > 0);
  if (!contacts.length) return [html];
  if (contacts.length !== 1) throw new Error('Expected one contact section per document');
  const marker = '<!--moeqy-contact-section-->';
  contacts.replaceWith(marker);
  return $.html().split(marker);
}
