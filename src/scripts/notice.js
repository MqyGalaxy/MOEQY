// Runs inline at the start of the notice, before the page reserves space for it.
(() => {
  const notice = document.querySelector('[data-notice-id]');
  const id = notice.dataset.noticeId;
  const key = 'moeqy.dismissedNotice';
  const reloadKey = 'moeqy.noticeReload';

  function setDismissed(dismissed) {
    if (notice.classList.contains('dismissed') === dismissed) return;
    notice.classList.toggle('dismissed', dismissed);
    notice.dispatchEvent(new Event('noticechange'));
  }

  function sync() {
    try { setDismissed(localStorage.getItem(key) === id); }
    catch { /* Storage can be disabled. The close button still works locally. */ }
  }

  // Browsers report both kinds of refresh as "reload". Prefer the actual
  // shortcut when available. Browser UI commands may bypass page key events.
  window.addEventListener('keydown', event => {
    const f5 = event.key === 'F5';
    if (!f5 && !((event.ctrlKey || event.metaKey) && event.code === 'KeyR')) return;
    if (!notice.classList.contains('dismissed') || event.defaultPrevented) return;
    const forced = event.shiftKey || (f5 && event.ctrlKey);
    try { sessionStorage.setItem(reloadKey, JSON.stringify({ forced, time: Date.now() })); }
    catch { /* Fall back to resource timing. */ }
  });

  function isForcedReload() {
    const shortcut = sessionStorage.getItem(reloadKey);
    sessionStorage.removeItem(reloadKey);
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return false;
    if (shortcut) {
      const { forced, time } = JSON.parse(shortcut);
      if (Math.abs(performance.timeOrigin - time) < 5000) return forced;
    }
    // A cache-bypassing reload downloads the full body of every blocking
    // stylesheet. Cached or revalidated sheets indicate an ordinary reload.
    const styles = [...document.querySelectorAll('link[rel="stylesheet"]')];
    return styles.length > 0 && styles.every(sheet => {
      const entry = performance.getEntriesByName(sheet.href, 'resource')[0];
      return entry?.transferSize > 300 && entry.encodedBodySize > 0;
    });
  }

  try {
    if (localStorage.getItem(key) === id && isForcedReload()) localStorage.removeItem(key);
  } catch { /* Keep the dismissal if reload detection is unavailable. */ }
  sync();
  notice.addEventListener('click', event => {
    if (!event.target.closest('[data-dismiss-notice]')) return;
    setDismissed(true);
    try { localStorage.setItem(key, id); } catch { /* Page-only dismissal. */ }
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) sync();
  });
})();
