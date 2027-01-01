/* Backstamp marketing site */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const motion = root.classList.contains('motion');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);

  /* ── Download link: always the newest release ─────────────────────────────
     Release DMGs carry the version in their filename, so there is no stable
     "latest" asset URL. Resolve it from the GitHub API; the markup's default
     href (the releases page) is the fallback if this fails. */
  const REPO = 'ahadik/backstamp';
  async function latestRelease() {
    try {
      const cached = sessionStorage.getItem('bs-release');
      if (cached) return JSON.parse(cached);
    } catch (_) { /* storage unavailable */ }
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' }
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const json = await res.json();
    const dmgs = (json.assets || []).filter(a => /\.dmg$/i.test(a.name));
    const asset = dmgs.find(a => /aarch64|arm64/i.test(a.name)) || dmgs[0];
    const out = { tag: json.tag_name || '', url: asset ? asset.browser_download_url : '' };
    if (out.url) try { sessionStorage.setItem('bs-release', JSON.stringify(out)); } catch (_) { /* ignore */ }
    return out;
  }
  latestRelease().then(rel => {
    if (rel.url) $$('[data-download]').forEach(a => { a.href = rel.url; });
    if (rel.tag) $$('[data-version]').forEach(el => { el.textContent = ` · ${rel.tag}`; });
  }).catch(() => { /* keep the releases-page fallback */ });

  /* ── "Send this to your Mac" for phone visitors ───────────────────────── */
  const share = $('[data-share]');
  if (share && navigator.maxTouchPoints > 0 && window.matchMedia('(max-width: 900px)').matches) {
    /* a phone can't run the app: lead with "send it to my Mac", keep the DMG as a text link */
    const box = share.parentElement, dl = $('[data-download]', box);
    share.hidden = false;
    share.className = 'btn btn--primary btn--lg';
    share.textContent = 'Send the link to my Mac';
    dl.className = 'textlink';
    dl.textContent = 'Download the Mac app anyway';
    box.prepend(share);
    share.addEventListener('click', async () => {
      const data = { title: 'Backstamp', text: 'Backstamp — photo metadata for Mac', url: 'https://backstamp.app/' };
      try {
        if (navigator.share) await navigator.share(data);
        else { await navigator.clipboard.writeText(data.url); share.textContent = 'Link copied'; }
      } catch (_) { /* dismissed */ }
    });
  }

  /* ── Nav ──────────────────────────────────────────────────────────────── */
  const nav = $('[data-nav]');
  const onNav = () => nav.classList.toggle('is-stuck', window.scrollY > 8);
  onNav();
  window.addEventListener('scroll', onNav, { passive: true });

  /* ── Hero: scattered prints file themselves into date blocks ──────────── */
  (function hero() {
    const hero = $('[data-hero]');
    if (!hero || !motion) return;
    const stage = $('.hero__stage', hero);
    const prints = $$('.print', hero);
    let geo = [];
    let ticking = false;

    function measure() {
      const sr = stage.getBoundingClientRect();
      geo = prints.map(p => {
        p.style.cssText = p.dataset.base || (p.dataset.base = p.getAttribute('style') || '');
        if (getComputedStyle(p).display === 'none') return null;
        const slot = $(`.slot[data-slot="${p.dataset.slot}"]`, hero);
        if (!slot || !slot.offsetWidth) return null;
        const s = slot.getBoundingClientRect();
        const cs = getComputedStyle(p);
        const w = p.offsetWidth, h = p.offsetHeight, bw = parseFloat(cs.getPropertyValue('--bw')) || 0;
        /* final scale: the picture inside the white border just covers its slot */
        const S = Math.max(s.width / (w - 2 * bw), s.height / (h - 2 * bw));
        return {
          w, h, bw, S, ix: (w - s.width / S) / 2, iy: (h - s.height / S) / 2, cx: p.offsetLeft, cy: p.offsetTop,
          r: parseFloat(cs.getPropertyValue(window.matchMedia('(max-width: 760px)').matches ? '--mr' : '--r')) || 0,
          sx: s.left - sr.left + s.width / 2, sy: s.top - sr.top + s.height / 2, sw: s.width, sh: s.height
        };
      });
      update();
    }

    function update() {
      ticking = false;
      const total = hero.offsetHeight - window.innerHeight;
      const p = clamp(-hero.getBoundingClientRect().top / total);
      const t = clamp(p / 0.94); /* the sequence runs the whole pinned scroll, so scrolling always moves something */
      stage.style.setProperty('--a', (1 - clamp(t / 0.28)).toFixed(3));
      stage.style.setProperty('--b', ease(clamp((t - 0.3) / 0.4)).toFixed(3));
      stage.classList.toggle('is-ordered', t > 0.3);
      const n = prints.length;
      prints.forEach((el, i) => {
        const g = geo[i];
        if (!g) return;
        const ti = ease(clamp(t * 1.3 - (i / n) * 0.3));
        el.style.setProperty('--ti', ti.toFixed(3));
        if (ti === 0) { el.style.cssText = el.dataset.base; return; }
        /* move, turn and scale the whole print (compositor only), and crop it to the slot's shape */
        const sc = lerp(1, g.S, ti), fx = g.ix * ti, fy = g.iy * ti, b = g.bw * (1 - ti);
        const st = el.style;
        st.setProperty('--fx', fx.toFixed(2) + 'px');
        st.setProperty('--fy', fy.toFixed(2) + 'px');
        st.setProperty('--cx', Math.max(0, fx + b - g.bw).toFixed(2) + 'px');
        st.setProperty('--cy', Math.max(0, fy + b - g.bw).toFixed(2) + 'px');
        st.setProperty('--rad', lerp(10, 7 / g.S, ti).toFixed(2) + 'px');
        st.setProperty('--irad', lerp(4, 7 / g.S, ti).toFixed(2) + 'px');
        st.setProperty('--inv', (1 / sc).toFixed(4));
        st.transform =
          `translate(-50%, -50%) translate(${(g.sx - g.cx) * ti}px, ${(g.sy - g.cy) * ti}px) rotate(${g.r * (1 - ti)}deg) scale(${sc.toFixed(4)})`;
      });
    }

    const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    let rt;
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(measure, 120); });
    window.addEventListener('load', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    measure();
  })();

  /* ── Reveal on scroll ─────────────────────────────────────────────────── */
  const revealTargets = $$('.band .headline, .flow__diagram, .feature__head, .tabs, .demo, .card, .tile-card, .formats, .faq__list, .cta__inner');
  if (motion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealTargets.forEach(el => { el.setAttribute('data-reveal', ''); io.observe(el); });
  } else {
    revealTargets.forEach(el => el.classList.add('is-in'));
  }

  /* run `on(true|false)` as an element enters/leaves the viewport */
  function whenVisible(el, on, threshold = 0.25) {
    if (!('IntersectionObserver' in window)) { on(true); return; }
    new IntersectionObserver(es => es.forEach(e => on(e.isIntersecting)), { threshold }).observe(el);
  }

  /* ── Metadata flow: cycle the four inputs ─────────────────────────────── */
  (function flow() {
    const el = $('[data-flow]');
    if (!el) return;
    const groups = ['[data-flow-chip]', '[data-flow-wire]', '[data-flow-row]'].map(s => $$(s, el));
    if (!motion) { groups[2].forEach(r => r.classList.add('is-active')); return; }
    let i = 0, timer = null;
    const set = n => { i = n; groups.forEach(g => g.forEach((x, k) => x.classList.toggle('is-active', k === i))); };
    whenVisible(el, vis => {
      clearInterval(timer);
      if (vis) timer = setInterval(() => set((i + 1) % 4), 1900);
    });
  })();

  /* ── Demo building blocks ─────────────────────────────────────────────── */
  const photo = id => `assets/img/photos/${id}-sq.webp`;
  const thumb = (id, o = {}) =>
    `<figure class="thumb${o.sel ? ' is-selected' : ''}" data-id="${id}">` +
    `<img src="${photo(id)}" alt="" width="360" height="360" loading="lazy" decoding="async">` +
    `<span class="thumb__check"></span><span class="thumb__pin${o.pin ? ' is-on' : ''}"></span>` +
    `<span class="thumb__badge">${o.t || ''}</span></figure>`;
  const block = (title, count, inner, attr = '', cols = '') =>
    `<div class="dateblock" ${attr}><div class="dateblock__head"><b>${title}</b><span data-count>${count}</span></div>` +
    `<div class="thumbs ${cols}">${inner}</div></div>`;
  const win = (body, cls = '', zone = 'US Pacific') =>
    `<div class="win ${cls}"><div class="win__bar"><span class="win__lights"><i></i><i></i><i></i></span>` +
    `<span class="pill">Import Photos</span><span class="win__spacer"></span>` +
    `<span class="pill pill--select">${zone}</span></div>${body}</div>`;
  const plural = n => `${n} photo${n === 1 ? '' : 's'}`;
  const toMin = s => { const m = /(\d+):(\d+) (AM|PM)/.exec(s); return ((+m[1] % 12) + (m[3] === 'PM' ? 12 : 0)) * 60 + +m[2]; };
  const toClock = min => { const h = Math.floor(min / 60) % 24, m = min % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const PIN = '<path d="M0 0C-9-12-14-18-14-26a14 14 0 1 1 28 0c0 8-5 14-14 26Z" fill="#6E9A41" stroke="#fff" stroke-width="3"/><circle cy="-26" r="5" fill="#fff"/>';
  /* a real loop above Stinson Beach (Matt Davis, Steep Ravine and Dipsea trails), projected onto assets/img/map-trail.webp */
  const ROUTE = 'M104.9 210.2L107.4 207.7L108.8 204.9L108.6 203.3L111.0 199.3L112.8 196.5L114.3 192.7L116.2 185.6L117.2 179.9L119.8 172.1L121.4 169.2L122.7 166.9L124.0 165.5L125.0 164.2L126.8 161.3L126.6 158.4L127.5 156.4L127.1 154.8L124.8 153.4L123.6 151.5L126.8 150.9L124.8 149.7L126.7 148.2L132.7 145.9L134.9 146.2L134.9 148.0L134.2 149.7L133.9 152.3L134.9 155.1L136.0 153.3L135.7 151.4L136.3 149.3L139.2 147.5L141.3 146.0L139.5 148.9L137.4 150.0L140.2 154.3L144.3 156.6L148.6 159.6L149.9 161.3L150.9 164.9L151.8 167.3L154.2 168.4L156.7 166.6L160.2 166.4L164.0 168.1L166.0 168.6L167.7 168.1L166.1 167.2L164.1 166.1L162.1 165.1L160.4 164.7L162.7 164.5L164.5 164.8L166.3 165.5L168.6 165.3L170.6 165.8L172.6 166.3L175.7 167.1L177.0 168.2L177.2 170.0L177.0 172.3L179.5 172.7L183.1 172.4L185.2 176.0L187.4 174.7L191.4 170.8L192.3 168.5L193.7 166.8L192.9 168.6L193.6 171.5L195.0 169.8L195.5 167.2L195.8 165.1L195.9 163.2L196.9 165.9L198.2 167.4L199.5 166.2L201.2 163.7L202.8 162.1L210.1 155.0L211.7 152.2L211.5 154.3L212.6 156.5L214.6 155.9L215.8 154.4L217.6 151.4L218.7 148.7L218.7 146.7L218.6 143.6L219.9 142.1L222.2 142.0L220.9 144.6L221.0 147.5L220.7 150.0L223.0 148.0L223.8 146.1L224.8 144.1L224.9 142.3L225.7 144.4L227.7 144.9L229.2 142.8L231.3 141.2L234.3 139.4L235.7 141.3L234.1 142.5L232.5 144.3L230.6 146.2L231.0 147.8L232.6 148.5L237.4 144.1L241.9 143.1L244.7 141.3L247.5 139.5L248.7 137.4L250.1 135.8L250.8 140.3L248.7 143.8L245.6 146.7L243.1 148.9L242.3 152.6L244.2 152.6L245.1 151.1L247.6 149.4L249.7 148.2L251.8 146.8L253.7 145.7L257.3 143.6L257.0 140.8L259.8 139.4L261.3 140.9L262.8 141.5L261.7 143.3L262.3 145.2L262.7 147.7L259.7 149.7L257.2 152.2L256.8 153.8L258.6 154.5L260.0 153.6L262.1 152.0L265.9 151.2L267.8 151.0L269.4 149.8L270.0 148.0L271.5 144.2L270.7 142.0L272.3 139.2L270.4 136.7L269.3 133.9L271.0 131.8L272.9 131.1L276.5 129.4L277.9 128.2L280.2 128.7L279.3 131.4L277.9 133.0L277.0 134.6L277.5 137.5L279.8 140.7L281.3 143.1L283.8 147.6L286.4 147.7L292.6 147.0L298.7 147.6L296.8 145.6L289.1 141.6L287.9 139.1L289.2 135.4L293.1 131.9L295.7 130.8L296.4 132.5L295.2 135.3L295.5 137.3L297.4 138.8L299.8 140.1L302.4 141.8L304.9 143.2L305.1 141.5L303.3 140.3L302.1 138.8L301.7 137.2L302.2 135.1L303.2 133.8L304.4 132.7L312.9 127.9L316.4 124.5L318.5 123.2L322.3 121.8L323.8 121.0L324.8 122.6L326.8 121.7L328.4 119.0L329.9 117.7L333.8 116.2L337.4 114.8L339.8 114.5L343.9 114.7L347.1 114.1L348.5 113.3L354.9 108.3L357.7 106.7L359.6 108.6L360.8 115.7L362.3 118.7L364.4 121.1L367.0 121.8L368.6 121.2L372.3 119.4L378.7 113.2L380.1 112.4L381.9 113.6L384.5 120.3L384.4 123.5L385.1 125.9L386.7 127.2L388.7 128.4L390.7 128.3L393.2 126.9L397.1 123.4L399.0 122.0L400.9 121.2L402.4 119.8L403.3 118.2L405.1 117.2L406.6 115.8L407.8 114.2L408.5 112.4L409.8 111.1L411.3 109.9L412.9 110.3L412.8 112.9L411.9 115.8L410.9 119.7L411.0 123.7L411.0 130.4L411.1 132.5L412.5 134.7L413.8 135.8L416.0 137.2L421.3 139.3L425.1 141.4L428.0 143.3L430.7 144.6L434.6 145.4L436.9 146.2L442.9 152.8L444.2 154.0L446.3 154.7L448.8 155.1L450.4 154.4L453.1 152.2L454.7 149.8L455.1 147.9L454.1 144.8L452.1 141.4L451.5 138.5L452.0 136.9L455.9 137.7L462.8 138.2L467.5 139.1L471.8 139.3L473.6 137.5L474.1 126.8L474.5 123.3L475.9 122.4L477.6 122.9L479.4 123.1L481.7 121.1L482.7 119.5L484.2 117.9L485.8 124.7L486.8 127.8L488.2 129.9L491.7 134.3L493.8 135.1L495.5 134.2L497.2 133.7L500.8 132.4L503.8 130.7L506.0 130.1L507.7 130.1L510.0 131.2L512.0 131.2L515.8 129.9L518.4 129.8L520.8 130.8L522.0 132.9L523.6 134.1L525.7 133.5L529.2 129.6L531.6 128.6L534.2 128.0L536.1 127.1L537.8 125.0L539.0 123.6L540.7 124.2L544.4 124.8L546.2 123.8L547.8 122.4L548.4 120.4L548.8 118.6L550.3 117.9L552.5 117.9L557.3 114.2L558.7 112.2L560.3 107.6L560.6 106.0L560.9 101.3L559.7 98.8L558.1 96.5L553.6 90.9L551.9 88.0L549.7 82.8L547.9 77.3L547.3 75.0L549.2 73.4L551.3 73.8L552.9 74.4L556.3 74.9L558.6 68.8L560.2 63.6L560.3 60.9L560.9 58.3L562.2 56.5L564.0 55.1L565.8 54.6L567.4 54.4L569.5 57.2L573.3 61.7L576.9 67.1L580.3 70.5L581.6 71.5L584.6 72.9L588.7 72.5L590.6 72.5L592.1 73.8L593.2 75.5L594.0 77.1L594.5 80.0L596.0 81.8L597.7 81.0L600.1 79.5L602.8 78.7L607.2 78.8L610.7 77.8L612.5 77.0L614.4 76.5L616.2 77.1L616.3 78.8L616.0 80.8L617.3 86.4L618.3 88.7L620.0 90.3L621.5 91.1L625.6 92.4L629.0 94.3L630.6 94.5L634.9 93.3L636.9 93.9L636.8 96.3L637.1 98.7L637.8 100.2L639.8 101.5L643.0 102.3L645.4 102.4L648.6 102.0L652.5 100.6L654.3 100.1L655.7 101.9L655.6 104.0L657.0 108.5L659.3 111.8L668.1 112.9L677.3 120.7L679.4 121.1L680.8 119.6L683.5 118.8L685.7 117.4L687.8 116.0L689.2 117.0L695.1 126.7L691.8 133.6L687.0 139.5L683.1 144.2L681.3 145.4L679.5 146.1L678.1 147.8L677.3 152.5L675.4 153.2L673.1 153.0L671.0 152.9L669.1 153.8L667.7 155.8L668.2 157.6L668.2 159.9L665.1 160.9L660.0 160.7L657.9 161.0L656.1 161.3L654.6 162.5L652.9 163.5L653.9 161.0L655.2 159.7L656.7 158.9L658.9 158.0L655.9 157.0L651.2 159.4L648.6 161.7L649.4 159.3L652.4 155.8L655.5 150.7L656.1 149.1L652.7 150.2L648.8 153.6L646.6 154.7L643.4 157.0L640.0 157.8L637.6 158.2L634.3 159.3L627.8 159.0L624.7 159.4L622.8 160.0L619.4 161.2L617.5 163.0L615.2 164.9L613.6 167.1L612.8 169.7L612.0 171.8L611.2 173.9L609.7 176.6L609.0 178.7L606.2 183.7L605.2 187.8L601.8 191.8L600.5 193.6L600.1 196.4L599.2 198.2L597.4 199.8L595.6 201.1L593.5 201.8L589.2 201.6L586.7 202.8L583.9 204.9L581.7 207.2L578.7 211.2L577.4 212.3L576.0 213.6L574.6 217.0L574.1 218.6L572.3 220.5L570.5 222.8L568.3 226.5L567.7 229.0L566.7 230.7L563.4 233.9L561.1 236.5L560.0 238.8L558.0 241.8L554.4 245.5L551.8 247.4L549.4 250.8L548.7 255.5L549.0 258.2L550.0 260.3L549.4 262.6L547.9 268.2L547.1 270.9L547.1 274.1L546.9 276.9L545.7 278.2L543.4 279.9L542.5 281.6L542.1 284.6L542.9 286.9L540.4 287.9L539.1 290.3L537.7 291.7L535.2 292.9L531.6 293.4L527.5 293.5L522.3 294.3L518.1 295.1L515.6 296.8L513.1 299.2L510.6 302.1L509.3 303.9L505.4 304.0L503.0 304.4L501.9 305.9L500.5 309.0L499.4 311.6L497.3 314.6L495.8 316.5L494.9 319.3L492.4 320.6L490.8 321.1L488.9 321.5L482.5 322.1L479.1 322.5L475.5 323.6L472.3 323.8L467.8 324.8L464.5 326.9L463.3 328.7L462.7 331.8L462.6 335.5L462.1 338.1L460.7 339.3L459.2 340.2L457.6 340.7L453.9 341.5L450.0 343.7L447.9 346.0L445.8 347.3L443.9 348.0L442.1 347.9L440.1 347.2L437.2 348.6L434.9 348.9L432.9 348.6L431.0 347.5L429.1 347.0L426.0 347.0L424.2 346.9L421.5 346.7L418.8 347.0L417.2 348.4L415.7 350.4L414.1 353.3L412.8 357.2L411.2 359.9L409.0 362.7L407.9 364.6L407.1 368.1L404.4 371.2L404.1 373.5L402.7 376.7L402.2 379.5L400.7 381.6L398.7 382.9L397.7 384.5L396.3 385.8L394.8 390.3L393.8 392.0L392.5 393.9L391.4 395.9L388.4 396.9L385.0 398.4L377.4 398.9L370.8 396.4L364.5 395.0L360.2 394.3L357.8 394.4L355.5 394.5L354.1 395.4L352.3 395.3L348.1 395.3L345.5 395.6L343.5 396.1L335.5 398.2L325.4 400.7L320.3 398.7L318.5 398.2L316.5 398.3L314.8 402.0L311.6 407.8L310.8 409.2L310.4 407.4L310.5 404.6L310.2 402.8L308.6 399.7L306.3 396.3L303.8 392.6L302.3 390.8L299.2 388.2L297.7 387.1L294.4 386.0L287.0 384.9L280.6 384.2L274.6 383.4L270.3 384.1L268.3 384.2L264.7 381.8L261.2 379.7L258.5 378.5L256.4 377.3L253.9 375.7L246.8 371.7L243.7 370.0L241.7 368.9L236.9 365.4L234.5 364.0L233.0 363.2L224.2 357.0L218.1 352.9L216.3 351.6L213.1 349.1L210.9 347.5L209.4 345.9L206.0 343.9L204.0 343.3L202.5 341.9L200.4 340.4L199.8 338.9L198.5 335.9L197.6 334.5L193.2 332.6L191.2 331.6L189.8 330.5L187.8 328.8L184.3 324.5L182.2 321.1L181.1 318.9L180.9 316.3L180.6 314.7L180.9 312.3L183.2 306.4L184.3 304.8L186.0 304.0L188.1 304.1L189.9 305.0L192.3 305.0L192.7 303.0L191.0 300.4L189.3 295.9L187.7 293.6L184.3 289.9L183.0 288.7L170.6 284.8L166.4 284.9L164.9 282.7L155.7 279.7L152.3 279.1L149.9 279.0L147.4 279.4L145.1 280.2L143.0 280.1L141.4 279.1L139.6 278.8L137.7 279.0L135.5 278.1L132.7 279.6L130.9 278.4L128.3 275.1L127.8 272.1L127.3 269.9L126.1 268.1L122.4 263.4L117.8 258.0L111.7 251.0L110.1 250.0L108.3 250.5L108.3 250.5';
  const world = (layers, overlay) =>
    `<div class="world">${layers}<svg viewBox="0 0 800 480" aria-hidden="true">${overlay}</svg></div><span class="map__attr">© OpenStreetMap</span>`;
  const mapImg = (name, cls = '') => `<img class="${cls}" src="assets/img/${name}.webp" width="1600" height="960" alt="" decoding="async">`;

  /* ── Time-stamping: one window, one story told across three tabs ──────────
     S0 → (drag and drop) → S1 → (tween) → S2 → (timezone) → S3 */
  const DAY = 'Saturday, May 16, 2026';
  const A = ['film-363', '6:48 PM'], B = ['film-367', '7:20 PM'], C = ['film-255', '7:52 PM'];
  const U1 = 'film-263', U2 = 'film-258', U3 = 'film-317';
  const TIME = {
    s0: { dated: [A, B, C], none: [U1, U2, U3] },
    s1: { dated: [A, B, [U1, '7:20 PM'], [U2, '7:20 PM'], C], none: [U3] },
    s2: { dated: [A, B, [U1, '7:20 PM'], [U2, '7:20 PM'], [U3, '7:36 PM'], C], none: [] }
  };
  const ZONES = ['US Pacific', 'US Mountain', 'US Eastern', 'Central Europe'];
  const zoned = (t, z) => (z ? `${t}<small>${z}</small>` : t);
  const timeWin = (s, o = {}) => win(
    `<div class="win__split"><div class="win__main">` +
    block(DAY, plural(s.dated.length), s.dated.map(([id, t]) => thumb(id, { t: zoned(t, o.abbr), pin: 1, sel: o.sel })).join(''), 'data-b="dated"') +
    block('No Date', plural(s.none.length), s.none.map(id => thumb(id)).join(''), 'data-b="none"') +
    `</div><aside class="insp"><h5>Date &amp; Time</h5>` +
    `<div class="row"><label>Date</label><span class="field" data-i="date">${o.date || '—'}</span></div>` +
    `<div class="row"><label>Time</label><span class="field" data-i="time">${o.time || '—'}</span></div>` +
    `<div class="row row--menu"><label>Zone</label><span class="field field--select" data-tz>${o.zone || ZONES[0]}</span>` +
    `<div class="menu">${ZONES.map(z => `<span>${z}</span>`).join('')}</div></div></aside></div>`, 'win--time', o.zone);
  const setField = (stage, key, text) => {
    const f = $(`[data-i="${key}"]`, stage);
    if (f.textContent === text) return;
    f.textContent = text;
    f.classList.add('is-flash');
    setTimeout(() => f.classList.remove('is-flash'), 700);
  };
  const stampThumb = (el, text) => {
    el.classList.remove('is-drag', 'is-selected');
    const badge = $('.thumb__badge', el);
    badge.textContent = text; badge.classList.add('is-new');
    $('.thumb__pin', el).classList.add('is-on');
  };
  const counts = (stage, a, b) => {
    $('[data-b=dated] [data-count]', stage).textContent = plural(a);
    $('[data-b=none] [data-count]', stage).textContent = plural(b);
  };

  const DEMOS = {
    /* 1. Drop undated scans on a dated photo */
    dnd: {
      dur: 8200,
      summary: 'Drop undated scans on a photo that already has the right details. They inherit its date, time and location.',
      html: () => timeWin(TIME.s0),
      final(stage) { stage.innerHTML = timeWin(TIME.s1, { date: '05/16/2026', time: '7:20 PM' }); },
      async run(h) {
        const target = h.$('[data-b=dated] .thumbs').children[1];
        const [a, b] = h.$$('[data-b=none] .thumb');
        await h.wait(800);
        await h.to(a); await h.click(); a.classList.add('is-selected');
        setField(h.stage, 'date', 'No date');
        await h.to(b, { dur: 450 }); await h.click(); b.classList.add('is-selected');
        await h.wait(400);
        const d = h.drag([b, a], h.rel(target, 0.55, 0.55));
        await h.wait(450); target.classList.add('is-drop');
        await d; await h.wait(350);
        h.up(); target.classList.remove('is-drop');
        await h.flip(h.$$('.thumb'), () => {
          target.after(a, b);
          [a, b].forEach(el => stampThumb(el, '7:20 PM'));
          counts(h.stage, 5, 1);
        });
        setField(h.stage, 'date', '05/16/2026'); setField(h.stage, 'time', '7:20 PM');
        await h.wait(1300);
        h.$$('.is-new').forEach(el => el.classList.remove('is-new'));
        await h.wait(900);
      }
    },

    /* 2. Drop the last scan between two photos: time and place are interpolated */
    tween: {
      dur: 7600,
      summary: 'Drop a photo between two others and Backstamp interpolates its time and GPS position.',
      html: () => timeWin(TIME.s1, { date: '05/16/2026', time: '7:20 PM' }),
      final(stage) { stage.innerHTML = timeWin(TIME.s2, { date: '05/16/2026', time: '7:36 PM' }); },
      async run(h) {
        const row = h.$('[data-b=dated] .thumbs').children;
        const left = row[3], right = row[4];
        const u = h.$('[data-b=none] .thumb');
        await h.wait(800);
        await h.to(u);
        /* on narrow screens the row wraps between the two photos: then the gap is at the start of the next row */
        const wrapped = left.offsetTop !== right.offsetTop;
        const mark = wrapped ? right : left;
        const gap = wrapped
          ? { x: h.rel(right, 0, 0.5).x, y: h.rel(right, 0.5, 0.6).y }
          : { x: (h.rel(left, 1, 0.5).x + h.rel(right, 0, 0.5).x) / 2, y: h.rel(left, 0.5, 0.6).y };
        const d = h.drag([u], gap);
        await h.wait(450); mark.classList.add('is-gap'); mark.classList.toggle('is-gap--before', wrapped);
        await d; await h.wait(350);
        h.up();
        await h.flip(h.$$('.thumb'), () => { mark.classList.remove('is-gap', 'is-gap--before'); left.after(u); stampThumb(u, '7:20 PM'); counts(h.stage, 6, 0); });
        const badge = $('.thumb__badge', u);
        for (const m of [1164, 1168, 1172, 1176]) { badge.textContent = toClock(m); await h.wait(120); }
        setField(h.stage, 'time', '7:36 PM');
        await h.wait(1500);
        badge.classList.remove('is-new');
        await h.wait(800);
      }
    },

    /* 3. Set the timezone for the whole day at once */
    tz: {
      dur: 9800,
      summary: 'Select a whole trip and set its timezone once.',
      html: () => timeWin(TIME.s2, { abbr: 'PDT', date: '05/16/2026', time: '7:36 PM' }),
      shift: 3, /* Pacific → Eastern */
      final(stage) {
        const moved = { dated: TIME.s2.dated.map(([id, t]) => [id, toClock(toMin(t) + this.shift * 60)]), none: [] };
        stage.innerHTML = timeWin(moved, { abbr: 'EDT', sel: 1, date: '05/16/2026', time: 'Multiple Values', zone: ZONES[2] });
      },
      async run(h) {
        const thumbs = h.$$('.thumb'), field = h.$('[data-tz]'), menu = h.$('.menu');
        await h.wait(700);
        await h.to(thumbs[0]); await h.click(); thumbs[0].classList.add('is-selected');
        await h.to(thumbs[thumbs.length - 1], { dur: 600 }); await h.click(); thumbs.forEach(t => t.classList.add('is-selected'));
        setField(h.stage, 'time', 'Multiple Values');
        await h.wait(400);
        await h.to(field, { fx: 0.7 }); await h.click();
        field.classList.add('is-focus'); menu.classList.add('is-open');
        await h.wait(400);
        await h.to(menu.children[2], { fx: 0.4, dur: 500 });
        menu.children[2].classList.add('is-hover');
        await h.wait(300); await h.click();
        menu.classList.remove('is-open'); field.classList.remove('is-focus');
        field.textContent = ZONES[2]; field.classList.add('is-flash');
        h.$('.pill--select').textContent = ZONES[2];
        /* every capture time rolls forward to the new zone, one photo after another */
        await Promise.all(h.$$('.thumb__badge').map(async (b, i) => {
          const from = toMin(b.firstChild.textContent);
          await h.wait(i * 110);
          b.classList.add('is-new', 'is-roll');
          $('small', b).textContent = 'EDT';
          for (let k = 1; k <= this.shift; k++) { b.firstChild.textContent = toClock(from + k * 60); await h.wait(170); }
        }));
        await h.wait(1100);
        field.classList.remove('is-flash');
        h.$$('.thumb__badge').forEach(b => b.classList.remove('is-new', 'is-roll'));
        await h.wait(1300);
      }
    },

    /* ── Geotagging: one window (search panel + map) across both tabs ─────── */
    search: {
      dur: 11200,
      summary: 'Search for a place and every selected photo gets its coordinates.',
      html: () => geoWin(),
      final(stage) { stage.innerHTML = geoWin({ located: 1 }); },
      async run(h) {
        const field = h.$('[data-q]'), qt = h.$('[data-qt]'), menu = h.$('.menu');
        await h.wait(800);
        await h.to(field, { fx: 0.3 }); await h.click();
        field.classList.add('is-focus');
        for (const ch of 'Stinson Beach') { qt.textContent += ch; await h.wait(70); }
        menu.classList.add('is-open');
        await h.wait(450);
        await h.to(menu.children[0], { fx: 0.45, dur: 450 });
        menu.children[0].classList.add('is-hover');
        await h.wait(300); await h.click();
        qt.textContent = 'Stinson Beach, California';
        menu.classList.remove('is-open'); field.classList.remove('is-focus');
        h.$('.map').classList.add('is-zoomed');
        await h.wait(2500);
        h.$('.mappin').classList.add('is-on');
        await h.wait(450);
        h.$('[data-coords]').classList.add('is-on');
        for (const p of h.$$('.thumb__pin')) { p.classList.add('is-on'); await h.wait(160); }
        await h.wait(2200);
      }
    },

    gpx: {
      dur: 12400,
      summary: 'Import a GPX track and Backstamp pins each photo to the point on the route that matches its capture time.',
      stops: [0.1, 0.36, 0.6, 0.86],
      times: ['11:40', '12:15', '12:50', '1:25'],
      html: () => geoWin({ located: 1 }) + `<div class="gpxfile" data-file><i>GPX</i><span>Matt_Davis_Loop.gpx</span></div>`,
      addPin(stage, i) {
        const path = $('[data-route]', stage);
        const pt = path.getPointAtLength(path.getTotalLength() * this.stops[i]);
        $('[data-pins]', stage).insertAdjacentHTML('beforeend',
          `<g transform="translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})"><g class="mappin"><circle r="11" fill="#ACEE68" stroke="#1D2C0D" stroke-width="3"/><text class="pinlabel" y="-19" text-anchor="middle">${this.times[i]}</text></g></g>`);
        const pin = $('[data-pins]', stage).lastElementChild.firstElementChild;
        requestAnimationFrame(() => requestAnimationFrame(() => pin.classList.add('is-on')));
        const badge = $$('.insp .thumb__badge', stage)[i];
        if (badge) { badge.classList.add('is-new'); setTimeout(() => badge.classList.remove('is-new'), 900); }
      },
      done(stage) {
        $('[data-locate]', stage).classList.add('is-done');
        $('[data-locate]', stage).textContent = '4 photos located';
        $('[data-coords]', stage).textContent = 'Multiple locations';
      },
      final(stage) {
        stage.innerHTML = geoWin({ located: 1, trail: 1 });
        $$('.route', stage).forEach(r => r.classList.add('is-drawn'));
        this.stops.forEach((_, i) => this.addPin(stage, i));
        this.done(stage);
      },
      async run(h) {
        const file = h.$('[data-file]'), map = h.$('.map'), btn = h.$('[data-locate]');
        await h.wait(900);
        await h.to(file, { fx: 0.5, fy: 0.4 });
        h.down(); file.classList.add('is-drag');
        await h.wait(200);
        const from = h.rel(file, 0.5, 0.4), dest = h.rel(map, 0.5, 0.5);
        file.style.transform = `translate(${dest.x - from.x}px, ${dest.y - from.y}px)`;
        const move = h.to(dest, { dur: 900 }); move.catch(() => {});
        await h.wait(500); map.classList.add('is-drop');
        await move; await h.wait(450);
        h.up(); file.classList.add('is-gone'); map.classList.remove('is-drop');
        map.classList.add('is-trail');
        await h.wait(1500);
        h.$$('.route').forEach(r => r.classList.add('is-drawn'));
        await h.wait(2700);
        btn.classList.remove('pill--quiet');
        await h.to(btn); await h.click();
        btn.classList.add('is-hit'); await h.wait(200); btn.classList.remove('is-hit');
        for (let i = 0; i < 4; i++) { this.addPin(h.stage, i); await h.wait(380); }
        this.done(h.stage);
        await h.to(map, { fx: 0.9, fy: 0.9 });
        await h.wait(1400);
      }
    }
  };

  /* search panel on the left, live map on the right; `located` = Stinson Beach already set, `trail` = track view */
  function geoWin(o = {}) {
    const shots = [['film-258', '11:40 AM'], ['film-255', '12:15 PM'], ['film-263', '12:50 PM'], ['film-317', '1:25 PM']];
    return win(`<div class="win__split"><aside class="insp"><h5>Location</h5>` +
      `<div class="row--menu"><span class="field field--q" data-q><span><span data-qt>${o.located ? 'Stinson Beach, California' : ''}</span><i class="caret"></i></span></span>` +
      `<div class="menu"><span>Stinson Beach, California</span><span>Stinson Beach Park</span><span>Stinson Gulch Trail</span></div></div>` +
      `<p class="coords${o.located ? ' is-on' : ''}" data-coords>37.9005° N, 122.6444° W</p><h5>Selected</h5>` +
      `<div class="thumbs thumbs--2">${shots.map(([id, t]) => thumb(id, { sel: 1, t, pin: o.located })).join('')}</div>` +
      `<span class="pill pill--block${o.trail ? '' : ' pill--quiet'}" data-locate>Locate Photos on GPX</span></aside>` +
      `<div class="map${o.located ? ' is-zoomed' : ''}${o.trail ? ' is-trail' : ''}"><div class="world">` +
      `<div class="world__trail">${mapImg('map-trail')}<svg viewBox="0 0 800 480" aria-hidden="true">` +
      `<path class="route route--case" pathLength="1" d="${ROUTE}"/><path class="route" data-route pathLength="1" d="${ROUTE}"/><g data-pins></g></svg></div>` +
      `<div class="world__pan"><div class="world__zoom">${mapImg('map-wide')}${mapImg('map-stinson', 'world__detail')}</div>` +
      `<svg viewBox="0 0 800 480" aria-hidden="true"><g transform="translate(430 250)"><g class="mappin${o.located ? ' is-on' : ''}">${PIN}</g></g></svg></div>` +
      `</div><span class="map__drop">Drop to import track</span><span class="map__attr">© OpenStreetMap</span></div></div>`, 'win--map');
  }

  /* ── Demo runner: one stage per feature section, driven by its tabs ───── */
  const ABORT = Symbol('abort');

  function helpers(stage, capEl, signal) {
    let cur = null, pos = { x: 0, y: 0 };
    const wait = ms => new Promise((res, rej) => {
      if (signal.aborted) return rej(ABORT);
      const onAbort = () => { clearTimeout(t); rej(ABORT); };
      const t = setTimeout(() => { signal.removeEventListener('abort', onAbort); res(); }, ms);
      signal.addEventListener('abort', onAbort, { once: true });
    });
    const rel = (el, fx = 0.5, fy = 0.5) => {
      const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
      return { x: r.left - s.left + r.width * fx, y: r.top - s.top + r.height * fy };
    };
    const place = (p, dur) => {
      cur.style.transitionDuration = dur + 'ms';
      cur.style.transform = `translate(${p.x}px, ${p.y}px)`;
      pos = p;
    };
    const h = {
      stage, wait, rel,
      $: s => $(s, stage), $$: s => $$(s, stage),
      mountCursor() {
        cur = document.createElement('div');
        cur.className = 'cursor';
        cur.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-cursor"/></svg>';
        stage.append(cur);
        const s = stage.getBoundingClientRect();
        place({ x: s.width * 0.62, y: s.height * 0.9 }, 0);
      },
      async to(target, { fx = 0.5, fy = 0.6, dur = 700 } = {}) {
        place(target instanceof Element ? rel(target, fx, fy) : target, dur);
        await wait(dur + 60);
      },
      down() { cur.classList.add('is-down'); },
      up() { cur.classList.remove('is-down'); },
      async click() { h.down(); await wait(170); h.up(); await wait(130); },
      /* pick up `items` and carry them (stacked) to a point, cursor in step */
      drag(items, point, dur = 700) {
        h.down();
        items.forEach((el, i) => {
          const c = rel(el, 0.5, 0.5);
          el.classList.add('is-drag');
          el.style.transform = `translate(${point.x - c.x + i * 12}px, ${point.y - c.y + i * 12}px) scale(.86)`;
        });
        const p = h.to(point, { dur });
        p.catch(() => {});
        return p;
      },
      /* FLIP: animate every element from where it was to where `mutate` puts it */
      async flip(els, mutate, dur = 720) {
        const first = els.map(e => e.getBoundingClientRect());
        mutate();
        els.forEach(e => { e.style.transition = 'none'; e.style.transform = ''; });
        const last = els.map(e => e.getBoundingClientRect());
        els.forEach((e, i) => {
          const dx = first[i].left - last[i].left, dy = first[i].top - last[i].top;
          if (dx || dy) e.style.transform = `translate(${dx}px, ${dy}px)`;
        });
        void stage.offsetWidth;
        els.forEach(e => { e.style.transition = ''; e.style.transform = ''; });
        await wait(dur);
      },
      caption() { /* on-screen captions were removed; the summary stays for screen readers */ }
    };
    return h;
  }

  $$('[data-demo-panel]').forEach(panel => {
    const stage = $('[data-stage]', panel);
    const capEl = $('[data-caption]', panel);
    const toggle = $('[data-toggle]', panel);
    const tablist = panel.previousElementSibling;
    const tabs = $$('.tab', tablist);
    let name = tabs[0].dataset.demo;
    let ctl = null, visible = false, paused = false, auto = motion, minH = 0;

    /* keep the stage as tall as the tallest demo shown so far, so the page below never shifts */
    const hold = () => {
      const hgt = stage.offsetHeight;
      if (hgt > minH) { minH = hgt; stage.style.minHeight = hgt + 'px'; }
    };
    let lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth; minH = 0; stage.style.minHeight = '';
    });

    const showStatic = () => {
      const demo = DEMOS[name];
      stage.innerHTML = demo.html();
      demo.final(stage);
      capEl.textContent = demo.summary;
      hold();
    };

    function stop() { if (ctl) { ctl.abort(); ctl = null; } }

    async function play() {
      stop();
      if (!motion) { showStatic(); return; }
      ctl = new AbortController();
      const signal = ctl.signal;
      const demo = DEMOS[name];
      const h = helpers(stage, capEl, signal);
      capEl.textContent = demo.summary;
      try {
        for (;;) {
          stage.innerHTML = demo.html();
          hold();
          h.mountCursor();
          const t0 = performance.now();
          await demo.run(h);
          await h.wait(Math.max(0, demo.dur - (performance.now() - t0)));
          if (auto) { select(tabs[(tabs.findIndex(t => t.dataset.demo === name) + 1) % tabs.length], false); return; }
        }
      } catch (e) { if (e !== ABORT) console.error(e); }
    }

    function restartBar() {
      tablist.classList.toggle('is-auto', auto);
      tablist.style.setProperty('--dur', DEMOS[name].dur + 'ms');
      tabs.forEach(t => { const bar = $('.tab__bar i', t); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; });
    }

    function select(tab, byUser) {
      name = tab.dataset.demo;
      tabs.forEach(t => {
        const on = t === tab;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', tab.id);
      restartBar();
      if (visible && !paused) play(); else { stop(); showStatic(); }
    }

    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, true));
      tab.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const next = tabs[(i + d + tabs.length) % tabs.length];
        next.focus(); select(next, true);
      });
    });

    const setPaused = p => {
      paused = p;
      tablist.classList.toggle('is-paused', p || !visible);
      toggle.setAttribute('aria-label', p ? 'Play animation' : 'Pause animation');
      $('use', toggle).setAttribute('href', p ? '#i-play' : '#i-pause');
      if (p) stop(); else if (visible) { restartBar(); play(); }
    };
    toggle.addEventListener('click', () => setPaused(!paused));

    showStatic();
    restartBar();
    whenVisible(panel, vis => {
      visible = vis;
      tablist.classList.toggle('is-paused', paused || !vis);
      if (!motion) return;
      if (vis && !paused) { restartBar(); play(); } else stop();
    }, 0.35);
  });

  /* ── Film: filter by camera / stock ───────────────────────────────────── */
  (function film() {
    const el = $('[data-film]');
    if (!el) return;
    const SETS = {
      gold: { ids: ['film-334', 'film-363', 'film-367', 'film-40', 'film-42'], f: { make: 'Nikon', model: 'FM2', lens: '50mm f/1.8', vendor: 'Kodak', stock: 'Gold 200' } },
      hp5: { ids: ['film-255', 'film-258', 'film-263', 'film-300', 'film-317'], f: { make: 'Nikon', model: 'FM2', lens: '28mm f/2.8', vendor: 'Ilford', stock: 'HP5 Plus 400' } },
      r5: { ids: ['digital-1897', 'digital-2396'], f: { make: 'Canon', model: 'EOS R5', lens: 'RF 24–70mm f/2.8', vendor: 'None', stock: 'None' } },
      all: { ids: null, f: { make: 'Multiple Values', model: 'Multiple Values', lens: 'Multiple Values', vendor: 'Multiple Values', stock: 'Multiple Values' } }
    };
    const ORDER = ['film-363', 'film-255', 'digital-1897', 'film-40', 'film-258', 'film-334', 'film-263', 'film-42', 'film-300', 'digital-2396', 'film-367', 'film-317'];
    const grid = $('[data-filmgrid]', el);
    grid.innerHTML = ORDER.map(id => thumb(id)).join('');
    const buttons = $$('[data-filter]', el);
    const keys = buttons.map(b => b.dataset.filter);
    let current = 'gold', timer = null, auto = motion;

    function set(key) {
      current = key;
      const set = SETS[key];
      buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === key));
      $$('.thumb', grid).forEach(t => t.classList.toggle('is-dim', !!set.ids && !set.ids.includes(t.dataset.id)));
      Object.entries(set.f).forEach(([k, v]) => {
        const field = $(`[data-f="${k}"]`, el);
        if (field.textContent === v) return;
        field.textContent = v;
        field.classList.add('is-flash');
        setTimeout(() => field.classList.remove('is-flash'), 600);
      });
    }
    buttons.forEach(b => b.addEventListener('click', () => { auto = false; clearInterval(timer); set(b.dataset.filter); }));
    set('gold');
    whenVisible(el, vis => {
      clearInterval(timer);
      if (vis && auto) timer = setInterval(() => {
        set(keys[(keys.indexOf(current) + 1) % keys.length]);
        if (current === keys[0]) { auto = false; clearInterval(timer); } /* one pass, then leave it to the visitor */
      }, 3400);
    });
  })();
})();
