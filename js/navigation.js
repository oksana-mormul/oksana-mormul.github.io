/* Мобильное меню, текущий раздел и плавная прокрутка без изменения touch-скролла. */
(function () {
  'use strict';

  document.documentElement.classList.add('js');
  var header = document.querySelector('.masthead');
  var menuButton = header ? header.querySelector('.menu-toggle') : null;
  var navigation = header ? header.querySelector('nav') : null;
  var menuOpen = false;
  var activeFrame = 0;
  var activeId = '';
  var sectionLinks = navigation ? Array.from(navigation.querySelectorAll('a[href^="#"]')) : [];
  var sections = sectionLinks.map(function (link) {
    return document.getElementById(link.getAttribute('href').slice(1));
  }).filter(Boolean);

  function setMenu(open, restoreFocus) {
    if (!header || !menuButton) return;
    menuOpen = Boolean(open);
    header.classList.toggle('menu-open', menuOpen);
    menuButton.setAttribute('aria-expanded', String(menuOpen));
    menuButton.setAttribute('aria-label', menuOpen ? 'Закрыть меню' : 'Открыть меню');
    menuButton.querySelectorAll('[data-menu-icon]').forEach(function (icon) {
      var show = icon.dataset.menuIcon === (menuOpen ? 'close' : 'open');
      icon.style.display = show ? '' : 'none';
      if (show) icon.removeAttribute('hidden');
      else icon.setAttribute('hidden', '');
    });
    if (restoreFocus) menuButton.focus({ preventScroll: true });
  }

  function updateActive() {
    activeFrame = 0;
    if (!sectionLinks.length) return;
    var current = sections[0] ? sections[0].id : '';
    sections.forEach(function (section) {
      if (section.getBoundingClientRect().top <= window.innerHeight * 0.3) current = section.id;
    });
    if (window.scrollY < 5) current = 'home';
    else if (document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 3) current = 'contacts';
    if (current === activeId) return;
    activeId = current;
    sectionLinks.forEach(function (link) {
      if (link.getAttribute('href') === '#' + current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function queueActive() {
    if (!activeFrame) activeFrame = window.requestAnimationFrame(updateActive);
  }

  if (menuButton) {
    setMenu(false, false);
    menuButton.addEventListener('click', function () { setMenu(!menuOpen, false); });
    document.addEventListener('pointerdown', function (event) {
      if (menuOpen && !header.contains(event.target)) setMenu(false, false);
    });
    document.addEventListener('focusin', function (event) {
      if (menuOpen && !header.contains(event.target)) setMenu(false, false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuOpen && !document.querySelector('dialog[open]')) {
        setMenu(false, header.contains(document.activeElement));
      }
    });
    header.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { setMenu(false, false); });
    });
  }
  if (sectionLinks.length) {
    updateActive();
    window.addEventListener('scroll', queueActive, { passive: true });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 779) setMenu(false, false);
      queueActive();
    });
  }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var frame = 0;
  var current = window.scrollY;
  var target = current;
  var lastTime = 0;
  var anchor = null;
  var writing = false;

  function maximum() { return Math.max(0, document.documentElement.scrollHeight - window.innerHeight); }
  function clamp(value) { return Math.max(0, Math.min(maximum(), value)); }
  function stop() {
    window.cancelAnimationFrame(frame);
    frame = 0;
    anchor = null;
    current = target = window.scrollY;
    lastTime = 0;
  }

  function writeScroll(position) {
    writing = true;
    window.scrollTo({ top: position, behavior: 'instant' });
    window.requestAnimationFrame(function () { writing = false; });
  }

  function tick(time) {
    var elapsed = lastTime ? Math.min(time - lastTime, 50) : 16.67;
    lastTime = time;
    target = clamp(target);
    if (anchor) {
      var progress = Math.min(1, (time - anchor.time) / anchor.duration);
      var eased = progress * progress * progress * (progress * (progress * 6 - 15) + 10);
      current = anchor.start + (target - anchor.start) * eased;
      if (progress === 1) anchor = null;
    } else current += (target - current) * (1 - Math.exp(-elapsed / 155));
    if (Math.abs(target - current) < 0.35) {
      writeScroll(target);
      frame = 0;
      anchor = null;
      lastTime = 0;
      return;
    }
    writeScroll(current);
    frame = window.requestAnimationFrame(tick);
  }

  function start() { if (!frame) frame = window.requestAnimationFrame(tick); }

  function nestedScroll(element, delta) {
    for (var node = element; node && node !== document.body; node = node.parentElement) {
      if (!(node instanceof Element)) continue;
      if (node.matches('dialog, select, textarea, input, [contenteditable="true"], [data-native-scroll]')) return true;
      var style = window.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
        if (delta > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
        if (delta < 0 && node.scrollTop > 0) return true;
      }
    }
    return false;
  }

  window.addEventListener('wheel', function (event) {
    if (reducedMotion.matches || !finePointer.matches || event.ctrlKey || event.metaKey ||
        event.defaultPrevented || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        document.querySelector('dialog[open]') || nestedScroll(event.target, event.deltaY)) return;
    var unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? window.innerHeight : 1;
    var delta = event.deltaY * unit;
    if (!delta) return;
    if (!frame) current = target = window.scrollY;
    if (clamp(target + delta) === target && !frame) return;
    event.preventDefault();
    if (anchor) target = current;
    anchor = null;
    target = clamp(target + delta);
    start();
  }, { passive: false });

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        !(event.target instanceof Element)) return;
    var link = event.target.closest('a[href^="#"]');
    if (!link || link.getAttribute('href') === '#' || link.hasAttribute('data-open-dialog')) return;
    var id;
    try { id = decodeURIComponent(link.getAttribute('href').slice(1)); } catch (error) { return; }
    var section = document.getElementById(id);
    if (!section) return;
    event.preventDefault();
    stop();
    var position = clamp(section.getBoundingClientRect().top + window.scrollY);
    try { window.history.pushState(null, '', '#' + encodeURIComponent(id)); }
    catch (error) { window.location.hash = id; }
    if (link.classList.contains('skip-link')) {
      if (!section.hasAttribute('tabindex')) section.setAttribute('tabindex', '-1');
      section.focus({ preventScroll: true });
    }
    if (reducedMotion.matches) { writeScroll(position); return; }
    target = position;
    anchor = {
      start: current,
      time: performance.now(),
      duration: 850 + Math.min(Math.abs(target - current) * 0.18, 650)
    };
    start();
  });

  document.addEventListener('keydown', function (event) {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) stop();
  });
  document.addEventListener('touchstart', stop, { passive: true });
  document.addEventListener('pointerdown', stop, { passive: true });
  document.addEventListener('site:dialog-open', stop);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
  window.addEventListener('scroll', function () {
    if (!writing && frame && Math.abs(window.scrollY - current) > 3) stop();
  }, { passive: true });
  window.addEventListener('resize', function () {
    if (frame) { target = clamp(target); current = clamp(current); }
  });
  window.addEventListener('popstate', stop);
  window.addEventListener('pagehide', stop);
  reducedMotion.addEventListener('change', stop);
  finePointer.addEventListener('change', stop);
  document.documentElement.classList.add('smooth-scroll-ready');
}());
