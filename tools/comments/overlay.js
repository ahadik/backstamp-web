/* Visual comment threads for local preview. Injected by tools/dev.py; never shipped.
   C = toggle comment mode · click anything to pin a note · Esc = close.
   A comment can be edited until Claude replies; after that it is frozen and you follow up in the thread. */
(() => {
  'use strict';
  const API = '/__comments';
  const host = document.createElement('div');
  host.id = 'bs-comments';
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
  [hidden] { display: none !important; }
  .bar { position: fixed; left: 16px; bottom: 16px; display: flex; gap: 8px; pointer-events: auto; }
  button { font: 600 13px/1 inherit; border: 0; border-radius: 99px; padding: 10px 14px; cursor: pointer; color: #131A16; background: #fff; box-shadow: 0 6px 20px rgb(0 0 0 / .25), 0 0 0 1px rgb(0 0 0 / .08); }
  button.on { background: #ACEE68; }
  button.ghost { background: #131A16; color: #fff; }
  .catch { position: fixed; inset: 0; cursor: crosshair; pointer-events: auto; display: none; }
  .hl { position: fixed; border: 2px solid #E0452B; background: rgb(224 69 43 / .08); border-radius: 4px; pointer-events: none; display: none; }
  .pin { position: fixed; left: 0; top: 0; width: 26px; height: 26px; margin: -26px 0 0 0; border-radius: 50% 50% 50% 0; transform-origin: 0 100%; background: #E0452B; color: #fff; font: 700 12px/22px inherit; text-align: center; border: 2px solid #fff; box-shadow: 0 3px 8px rgb(0 0 0 / .35); cursor: pointer; pointer-events: auto; }
  .pin span { display: block; transform: rotate(45deg); }
  .pin.replied { background: #3D6491; }
  .pin.resolved { background: #6E9A41; opacity: .8; }
  .pin.lost { filter: grayscale(1); }
  .hide-resolved .pin.resolved { display: none; }
  .card { position: fixed; width: 340px; max-height: min(72vh, 560px); display: none; flex-direction: column; border-radius: 12px; background: #fff; color: #131A16; box-shadow: 0 16px 40px rgb(0 0 0 / .3), 0 0 0 1px rgb(0 0 0 / .08); pointer-events: auto; overflow: hidden; }
  .card .where { padding: 10px 12px 0; font: 11px/1.3 ui-monospace, Menlo, monospace; color: #777B79; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: none; }
  .thread { display: grid; gap: 8px; padding: 10px 12px; overflow: auto; }
  .thread:empty { display: none; }
  .msg { max-width: 92%; padding: 8px 10px; border-radius: 10px; font-size: 13px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; background: #EBEFED; }
  .msg b { display: block; margin-bottom: 2px; font-size: 10px; letter-spacing: .06em; text-transform: uppercase; color: #777B79; }
  .msg.claude { justify-self: end; background: #DDF3E8; }
  .msg.claude b { color: #51732E; }
  .compose { flex: none; padding: 10px 12px 12px; }
  .compose textarea { width: 100%; min-height: 72px; resize: vertical; padding: 8px; border: 1px solid #C1C7C5; border-radius: 8px; font: 14px/1.4 inherit; color: inherit; }
  .compose .hint { margin: 0 0 6px; font-size: 11px; color: #777B79; }
  .compose .hint:empty { display: none; }
  .compose .row { display: flex; gap: 6px; justify-content: flex-end; margin-top: 8px; }
  .compose button { padding: 8px 12px; box-shadow: 0 0 0 1px rgb(0 0 0 / .12); }
  .compose button.primary { background: #131A16; color: #fff; }
  .list { position: fixed; left: 16px; bottom: 64px; width: 360px; max-height: 60vh; overflow: auto; padding: 6px; border-radius: 12px; background: #fff; color: #131A16; box-shadow: 0 16px 40px rgb(0 0 0 / .3), 0 0 0 1px rgb(0 0 0 / .08); pointer-events: auto; display: none; }
  .list p { margin: 0; padding: 12px; font-size: 13px; color: #777B79; }
  .list label { display: flex; align-items: center; gap: 6px; padding: 8px; font-size: 12px; color: #545756; }
  .item { display: grid; grid-template-columns: 24px 1fr; gap: 8px; padding: 8px; border-radius: 8px; font-size: 13px; line-height: 1.35; cursor: pointer; }
  .item:hover { background: #EBEFED; }
  .item b { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: #E0452B; color: #fff; font-size: 11px; }
  .item.replied b { background: #3D6491; }
  .item.resolved b { background: #6E9A41; }
  .item.resolved span { color: #777B79; }
  .hide-resolved .item.resolved { display: none; }
  .item small { display: block; color: #777B79; font: 11px/1.3 ui-monospace, Menlo, monospace; }
</style>
<div class="catch"></div><div class="hl"></div><div class="pins"></div>
<div class="list"></div>
<div class="card"><div class="where"></div><div class="thread"></div>
  <div class="compose"><p class="hint"></p><textarea></textarea>
  <div class="row"><button data-a="delete">Delete</button><button data-a="resolve">Resolve</button><button data-a="cancel">Close</button><button class="primary" data-a="save">Save</button></div></div></div>
<div class="bar"><button data-a="mode">Comment (C)</button><button class="ghost" data-a="list">0 comments</button><button class="ghost" data-a="resolved" hidden>Show resolved</button></div>`;
  document.documentElement.append(host);

  const q = s => root.querySelector(s);
  const catcher = q('.catch'), hl = q('.hl'), pins = q('.pins'), card = q('.card'), list = q('.list');
  const area = q('textarea'), where = q('.where'), threadEl = q('.thread'), hint = q('.hint');
  const modeBtn = q('[data-a=mode]'), listBtn = q('[data-a=list]'), resBtn = q('[data-a=resolved]');
  resBtn.addEventListener('click', e => { e.stopPropagation(); hideResolved = !hideResolved; render(); });
  let items = [], mode = false, draft = null, editing = null, hideResolved = true;
  const PAGE = location.pathname.replace(/\/$/, '/index.html');

  const api = (method, path = '', body) =>
    fetch(API + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());

  /* thread helpers */
  const thread = it => it.thread || [];
  const last = it => thread(it)[thread(it).length - 1];
  const answered = it => thread(it).some(m => m.by === 'claude');
  const editable = it => !!last(it) && last(it).by === 'user';          /* last word is yours and unanswered */
  const state = it => (it.status === 'resolved' ? 'resolved' : last(it) && last(it).by === 'claude' ? 'replied' : 'open');
  const first = it => (thread(it)[0] || {}).text || '';

  /* a selector that survives reloads: nearest id, then tag:nth-of-type steps */
  function selectorFor(el) {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.body; n = n.parentElement) {
      if (n.id) { parts.unshift('#' + CSS.escape(n.id)); break; }
      const tag = n.localName;
      const same = [...n.parentElement.children].filter(c => c.localName === tag);
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(n) + 1})` : tag);
    }
    return parts.join(' > ');
  }
  function contextFor(el) {
    const sec = el.closest('section, header, footer');
    const head = sec && sec.querySelector('h1, h2');
    const tab = sec && sec.querySelector('[role=tab][aria-selected=true]');
    return {
      section: sec ? (sec.id || sec.className.split(' ')[0]) : '',
      heading: head ? head.textContent.trim().slice(0, 80) : '',
      tab: tab ? tab.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) : '',
      classes: (el.getAttribute('class') || '').slice(0, 120)
    };
  }
  /* topmost element at a point that is actually visible (skips faded-out layers) */
  const shown = el => { for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (+c.opacity < 0.05 || c.visibility === 'hidden') return false; } return true; };
  const under = (x, y) => { host.style.display = 'none'; const els = document.elementsFromPoint(x, y); host.style.display = ''; return els.find(shown) || els[0]; };

  function setMode(on) {
    mode = on;
    catcher.style.display = on ? 'block' : 'none';
    modeBtn.classList.toggle('on', on);
    modeBtn.textContent = on ? 'Click anything… (Esc)' : 'Comment (C)';
    if (!on) hl.style.display = 'none';
  }
  function openCard(x, y, item) {
    editing = item || null;
    where.textContent = (item || draft).selector;
    threadEl.innerHTML = '';
    const canEdit = !item || editable(item);
    /* everything except a still-editable last message is shown as fixed history */
    const fixed = item ? (canEdit ? thread(item).slice(0, -1) : thread(item)) : [];
    fixed.forEach(m => {
      const d = document.createElement('div');
      d.className = 'msg ' + (m.by === 'claude' ? 'claude' : 'user');
      const b = document.createElement('b'); b.textContent = m.by === 'claude' ? 'Claude' : 'You';
      d.append(b, document.createTextNode(m.text));
      threadEl.append(d);
    });
    area.value = item && canEdit ? last(item).text : '';
    area.placeholder = !item ? 'What should change here?' : canEdit ? 'Edit your comment' : 'Follow up…';
    hint.textContent = !item ? '' : canEdit ? 'Editable until Claude replies.' : 'Earlier messages are locked. Add a follow-up to reopen the thread.';
    q('[data-a=save]').textContent = !item || canEdit ? 'Save' : 'Reply';
    q('[data-a=delete]').style.display = item && !answered(item) ? '' : 'none';
    q('[data-a=resolve]').style.display = item ? '' : 'none';
    q('[data-a=resolve]').textContent = item && item.status === 'resolved' ? 'Reopen' : 'Resolve';
    card.style.display = 'flex';
    const r = card.getBoundingClientRect();
    card.style.left = Math.max(8, Math.min(x + 14, innerWidth - r.width - 8)) + 'px';
    card.style.top = Math.max(8, Math.min(y + 8, innerHeight - r.height - 8)) + 'px';
    threadEl.scrollTop = threadEl.scrollHeight;
    area.focus();
  }
  function closeCard() { card.style.display = 'none'; draft = null; editing = null; }

  catcher.addEventListener('mousemove', e => {
    const el = under(e.clientX, e.clientY);
    if (!el) return;
    const r = el.getBoundingClientRect();
    Object.assign(hl.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  });
  catcher.addEventListener('click', e => {
    const el = under(e.clientX, e.clientY);
    if (!el) return;
    const r = el.getBoundingClientRect();
    draft = {
      page: PAGE, selector: selectorFor(el), context: contextFor(el),
      snippet: (el.innerText || el.getAttribute('alt') || el.getAttribute('src') || '').trim().replace(/\s+/g, ' ').slice(0, 140),
      fx: +((e.clientX - r.left) / (r.width || 1)).toFixed(3), fy: +((e.clientY - r.top) / (r.height || 1)).toFixed(3),
      pageX: Math.round(e.clientX + scrollX), pageY: Math.round(e.clientY + scrollY),
      viewport: innerWidth + 'x' + innerHeight, scrollY: Math.round(scrollY)
    };
    setMode(false);
    openCard(e.clientX, e.clientY);
  });

  root.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const act = a.dataset.a;
    if (act === 'mode') { closeCard(); setMode(!mode); }
    if (act === 'list') { list.style.display = list.style.display === 'block' ? 'none' : 'block'; }
    if (act === 'cancel') closeCard();
    if (act === 'save') {
      const text = area.value.trim();
      if (!text) return area.focus();
      if (!editing) await api('POST', '', { ...draft, text });
      else if (editable(editing)) await api('POST', '/' + editing.id, { text });
      else await api('POST', '/' + editing.id + '/reply', { text });
      closeCard(); refresh();
    }
    if (act === 'resolve' && editing) { await api('POST', '/' + editing.id, { status: editing.status === 'resolved' ? 'open' : 'resolved' }); closeCard(); refresh(); }
    if (act === 'delete' && editing) { await api('DELETE', '/' + editing.id); closeCard(); refresh(); }
  });
  area.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') closeCard();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); q('[data-a=save]').click(); }
  });
  ['keyup', 'keypress'].forEach(t => area.addEventListener(t, e => e.stopPropagation()));
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { setMode(false); closeCard(); return; }
    const t = e.composedPath()[0];
    if (e.key.toLowerCase() !== 'c' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    closeCard(); setMode(!mode);
  });

  function position() {
    items.forEach((item, i) => {
      const pin = pins.children[i];
      if (!pin) return;
      let el = null;
      try { el = document.querySelector(item.selector); } catch (_) { /* stale selector */ }
      const r = el && el.getBoundingClientRect();
      const ok = r && (r.width || r.height);
      const x = ok ? r.left + r.width * item.fx : item.pageX - scrollX;
      const y = ok ? r.top + r.height * item.fy : item.pageY - scrollY;
      pin.classList.toggle('lost', !ok);
      pin.style.transform = `translate(${x}px, ${y}px) rotate(-45deg)`;
    });
  }
  function render() {
    pins.className = 'pins' + (hideResolved ? ' hide-resolved' : '');
    list.className = 'list' + (hideResolved ? ' hide-resolved' : '');
    pins.innerHTML = items.map((it, i) => `<div class="pin ${state(it)}" data-i="${i}"><span>${i + 1}</span></div>`).join('');
    const n = k => items.filter(i => state(i) === k).length;
    listBtn.textContent = `${n('open')} open · ${n('replied')} replied`;
    resBtn.hidden = !n('resolved');
    resBtn.textContent = (hideResolved ? 'Show' : 'Hide') + ` resolved (${n('resolved')})`;
    const shown = items.filter(i => !hideResolved || state(i) !== 'resolved').length;
    list.innerHTML = shown ? '' : `<p>${items.length ? 'Nothing open. Resolved comments are hidden.' : 'No comments yet. Press C, then click anything on the page.'}</p>`;
    items.forEach((it, i) => {
      const row = document.createElement('div');
      row.className = 'item ' + state(it);
      row.dataset.i = i;
      const b = document.createElement('b'); b.textContent = i + 1;
      const body = document.createElement('div');
      const span = document.createElement('span'); span.textContent = first(it);
      const small = document.createElement('small');
      small.textContent = [state(it), thread(it).length > 1 ? thread(it).length + ' messages' : '', it.context && it.context.section].filter(Boolean).join(' · ');
      body.append(span, small); row.append(b, body); list.append(row);
    });
    position();
  }
  pins.addEventListener('click', e => {
    const p = e.target.closest('.pin');
    if (p) openCard(e.clientX, e.clientY, items[+p.dataset.i]);
  });
  list.addEventListener('click', e => {
    const row = e.target.closest('.item');
    if (!row) return;
    const it = items[+row.dataset.i];
    scrollTo({ top: Math.max(0, it.pageY - innerHeight / 2), behavior: 'smooth' });
    setTimeout(() => { const r = pins.children[+row.dataset.i].getBoundingClientRect(); openCard(r.left, r.top, it); }, 500);
  });
  async function refresh() {
    try { items = (await api('GET')).filter(i => i.page === PAGE); } catch (_) { items = []; }
    render();
  }
  addEventListener('scroll', position, { passive: true });
  addEventListener('resize', position);
  setInterval(position, 400);
  refresh();
})();
