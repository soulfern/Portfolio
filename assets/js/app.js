(() => {
  'use strict';

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const root = document.documentElement;
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduceNow = reduceQuery.matches;
  const onReduceChange = (event) => { reduceNow = event.matches; };
  if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onReduceChange);
  else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);

  const yearEl = $('#yr');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- theme: dark default, per-tab sessionStorage, icon swap via CSS ---------- */
  const sw = $('#sw');
  const themeMeta = $('#tc');

  /* ---------- mobile nav menu ---------- */
  const nav = $('#nav');
  const hb = $('#hb');
  if (nav && hb) {
    const menuIsOpen = () => nav.classList.contains('open');
    function setMenu(open, returnFocus = false) {
      nav.classList.toggle('open', open);
      hb.setAttribute('aria-expanded', String(open));
      hb.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (!open && returnFocus) hb.focus();
    }
    hb.addEventListener('click', () => setMenu(!menuIsOpen()));
    $$('nav ul a').forEach((link) => link.addEventListener('click', () => setMenu(false)));
    document.addEventListener('pointerdown', (event) => {
      if (menuIsOpen() && !nav.contains(event.target)) setMenu(false);
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menuIsOpen()) setMenu(false, true);
    });
    window.addEventListener('scroll', () => {
      if (menuIsOpen()) setMenu(false);
    }, { passive: true });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 860) setMenu(false);
    });
    const desktopQuery = window.matchMedia('(min-width: 861px)');
    const onDesktopChange = (event) => {
      if (event.matches) setMenu(false);
    };
    if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', onDesktopChange);
    else if (desktopQuery.addListener) desktopQuery.addListener(onDesktopChange);
  }

  function applyTheme(theme, persist) {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (sw) sw.setAttribute('aria-checked', String(theme === 'dark'));
    if (themeMeta) themeMeta.content = theme === 'dark' ? '#0d1218' : '#e8e5de';
    if (persist) {
      try { sessionStorage.setItem('theme', theme); } catch (err) { /* storage can be blocked */ }
    }
  }

  applyTheme(root.dataset.theme === 'light' ? 'light' : 'dark', false);

  if (sw) {
    sw.addEventListener('click', () => {
      applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
    });
  }

  /* ---------- background grid: rAF-throttled pointer warp/parallax (disabled for touch / reduced motion) ---------- */
  const grid = $('.bg-grid');
  let gridRaf = 0;
  let gridX = 0;
  let gridY = 0;

  function paintGrid() {
    gridRaf = 0;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    root.style.setProperty('--px', ((gridX / w - 0.5) * 2).toFixed(3));
    root.style.setProperty('--py', ((gridY / h - 0.5) * 2).toFixed(3));
  }

  if (grid) {
    window.addEventListener('pointermove', (event) => {
      if (reduceNow || event.pointerType === 'touch') return;
      gridX = event.clientX;
      gridY = event.clientY;
      if (!gridRaf) gridRaf = window.requestAnimationFrame(paintGrid);
    }, { passive: true });
  }

  /* ---------- page-like scroll snapping: one wheel gesture or key press = one page ---------- */
  const pages = $$('.page');
  const WHEEL_QUIET = 140;
  const WHEEL_LOCK = 520;
  let wheelLocked = false;
  let lockStart = 0;
  let quietTimer = 0;
  let unlockTimer = 0;

  function snapTargets() {
    const max = Math.max(0, root.scrollHeight - window.innerHeight);
    const targets = [];
    pages.forEach((page) => {
      const top = Math.min(max, Math.max(0, Math.round(page.getBoundingClientRect().top + window.scrollY)));
      if (!targets.length || top > targets[targets.length - 1] + 2) targets.push(top);
    });
    if (!targets.length) targets.push(0);
    if (max > targets[targets.length - 1] + 2) targets.push(max);
    return targets;
  }

  function scrollToTarget(top) {
    window.scrollTo({ top, behavior: reduceNow ? 'auto' : 'smooth' });
  }

  function stepPage(direction) {
    const targets = snapTargets();
    const y = window.scrollY;
    if (direction > 0) {
      const next = targets.find((top) => top > y + 2);
      if (next === undefined) return false;
      scrollToTarget(next);
      return true;
    }
    for (let i = targets.length - 1; i >= 0; i -= 1) {
      if (targets[i] < y - 2) {
        scrollToTarget(targets[i]);
        return true;
      }
    }
    return false;
  }

  function releaseWheel() {
    wheelLocked = false;
    window.clearTimeout(quietTimer);
    window.clearTimeout(unlockTimer);
    quietTimer = 0;
    unlockTimer = 0;
  }

  function onWheelQuiet() {
    quietTimer = 0;
    const left = WHEEL_LOCK - (performance.now() - lockStart);
    if (left > 0) unlockTimer = window.setTimeout(releaseWheel, left);
    else releaseWheel();
  }

  window.addEventListener('wheel', (event) => {
    if (event.ctrlKey) return; // pinch zoom / browser zoom stay native
    const absY = Math.abs(event.deltaY);
    if (absY === 0 || absY <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    if (wheelLocked) {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(onWheelQuiet, WHEEL_QUIET);
      return;
    }
    if (!stepPage(event.deltaY > 0 ? 1 : -1)) return;
    wheelLocked = true;
    lockStart = performance.now();
    window.clearTimeout(quietTimer);
    window.clearTimeout(unlockTimer);
    quietTimer = window.setTimeout(onWheelQuiet, WHEEL_QUIET);
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    const target = event.target instanceof Element ? event.target : null;
    const interactive = target && target.closest('a, button, input, textarea, select, summary, [contenteditable="true"]');
    const targets = snapTargets();
    const max = targets[targets.length - 1];

    if (key === 'ArrowDown' || key === 'PageDown' || (key === ' ' && !event.shiftKey && !interactive)) {
      event.preventDefault();
      const next = targets.find((top) => top > window.scrollY + 2);
      if (next !== undefined && !wheelLocked) scrollToTarget(next);
      return;
    }
    if (key === 'ArrowUp' || key === 'PageUp' || (key === ' ' && event.shiftKey && !interactive)) {
      event.preventDefault();
      if (wheelLocked) return;
      for (let i = targets.length - 1; i >= 0; i -= 1) {
        if (targets[i] < window.scrollY - 2) { scrollToTarget(targets[i]); break; }
      }
      return;
    }
    if (key === 'Home') {
      event.preventDefault();
      if (!wheelLocked) scrollToTarget(0);
    } else if (key === 'End') {
      event.preventDefault();
      if (!wheelLocked) scrollToTarget(max);
    }
  });

  /* ---------- nav scroll spy ---------- */
  const navLinks = $$('nav ul a');
  const spyBySection = new Map(navLinks.map((link) => [link.getAttribute('href').slice(1), link]));
  const spySections = $$('main section[id]');
  const inView = new Set();
  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) inView.add(entry.target.id);
        else inView.delete(entry.target.id);
      });
      let active = null;
      spySections.forEach((section) => {
        const link = spyBySection.get(section.id);
        if (inView.has(section.id) && link) active = link;
      });
      navLinks.forEach((link) => {
        const on = link === active;
        link.classList.toggle('on', on);
        if (on) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    spySections.forEach((section) => spy.observe(section));
  }

  /* ---------- hero scroll cue: fades out on click or once hero is left, returns at top ---------- */
  const cue = $('.scroll-cue');
  const CUE_HIDE_Y = 32;
  let cueClickAt = 0;
  let cueRaf = 0;

  function setCueHidden(hidden) {
    if (!cue) return;
    cue.classList.toggle('is-hidden', hidden);
    if (hidden) {
      cue.setAttribute('aria-hidden', 'true');
      cue.setAttribute('tabindex', '-1');
      if (document.activeElement === cue) cue.blur();
    } else {
      cue.removeAttribute('aria-hidden');
      cue.removeAttribute('tabindex');
    }
  }

  function syncCue() {
    cueRaf = 0;
    if (!cue) return;
    const y = window.scrollY;
    if (y > CUE_HIDE_Y) {
      cueClickAt = 0;
      setCueHidden(true);
      return;
    }
    const justClicked = cueClickAt > 0 && performance.now() - cueClickAt < 900;
    setCueHidden(justClicked);
  }

  if (cue) {
    cue.addEventListener('click', () => {
      cueClickAt = performance.now();
      setCueHidden(true);
      window.setTimeout(syncCue, 920);
    });
    window.addEventListener('scroll', () => {
      if (!cueRaf) cueRaf = window.requestAnimationFrame(syncCue);
    }, { passive: true });
    syncCue();
  }

  /* ---------- scroll-reveal stagger ---------- */
  $$('[data-stg]').forEach((group) => {
    const kind = group.dataset.stg || 'up';
    const step = Number(group.dataset.step) || 70;
    $$(':scope > *', group).forEach((child, i) => {
      if (child.hasAttribute('data-r')) return;
      child.dataset.r = kind;
      child.style.setProperty('--d', Math.min(i * step, 480) + 'ms');
    });
  });

  const revealObserver = (!reduceNow && 'IntersectionObserver' in window)
    ? new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          observer.unobserve(el);
          el.classList.add('in');
          const delay = parseFloat(el.style.getPropertyValue('--d')) || 0;
          window.setTimeout(() => {
            el.removeAttribute('data-r');
            el.style.removeProperty('--d');
          }, delay + 850);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
    : null;

  function watchReveal(el) {
    if (revealObserver) {
      revealObserver.observe(el);
    } else {
      el.classList.add('in');
      el.removeAttribute('data-r');
    }
  }
  $$('[data-r]').forEach(watchReveal);

  /* ---------- press feedback: social key pop ---------- */
  document.addEventListener('pointerdown', (event) => {
    if (reduceNow) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const key = target.closest('.ib');
    if (!key) return;
    key.classList.remove('pop');
    void key.offsetWidth;
    key.classList.add('pop');
    window.setTimeout(() => key.classList.remove('pop'), 540);
  });
})();
