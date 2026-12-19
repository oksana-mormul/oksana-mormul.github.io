/* Необязательные анимации: без JavaScript весь текст и изображения остаются видимыми. */
(function () {
  'use strict';

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var page = document.querySelector('.site');
  var hero = document.querySelector('.hero');
  var appearObserver = null;
  var frame = 0;
  var posX = 0;
  var posY = 0;
  var elements = page ? Array.from(page.querySelectorAll('[data-appear]')) : [];

  function initAppear() {
    if (!page) return;
    if (appearObserver) appearObserver.disconnect();
    page.classList.remove('animate');
    if (reducedMotion.matches || !('IntersectionObserver' in window)) return;
    try {
      appearObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('visible');
          appearObserver.unobserve(entry.target);
        });
      }, { threshold: 0.01, rootMargin: '0px 0px 80px' });
      elements.forEach(function (element) {
        var rect = element.getBoundingClientRect();
        if (rect.top <= window.innerHeight + 80 && rect.bottom >= 0) element.classList.add('visible');
        appearObserver.observe(element);
      });
      page.classList.add('animate');
    } catch (error) {
      page.classList.remove('animate');
    }
  }

  function drawHero() {
    frame = 0;
    if (!hero || reducedMotion.matches) return;
    var rect = hero.getBoundingClientRect();
    var progress = Math.min(1, Math.max(0, -rect.top / hero.offsetHeight));
    hero.style.setProperty('--shift-x', posX * 5 + 'px');
    hero.style.setProperty('--shift-y', (posY * 4 + progress * 28) + 'px');
    hero.style.setProperty('--front-y', -(posY * 7 + progress * 15) + 'px');
    hero.style.setProperty('--front-x', -posX * 10 + 'px');
  }

  function queueHero() {
    if (hero && !frame && !reducedMotion.matches) frame = window.requestAnimationFrame(drawHero);
  }

  if (hero) {
    hero.addEventListener('pointermove', function (event) {
      if (!finePointer.matches || reducedMotion.matches || event.pointerType === 'touch') return;
      var rect = hero.getBoundingClientRect();
      posX = 2 * (event.clientX - rect.x) / rect.width - 1;
      posY = 2 * (event.clientY - rect.y) / rect.height - 1;
      queueHero();
    });
    hero.addEventListener('pointerleave', function () { posX = posY = 0; queueHero(); });
    window.addEventListener('scroll', queueHero, { passive: true });
    window.addEventListener('pagehide', function () { window.cancelAnimationFrame(frame); frame = 0; });
  }
  reducedMotion.addEventListener('change', function () {
    window.cancelAnimationFrame(frame);
    frame = 0;
    initAppear();
    if (hero && reducedMotion.matches) {
      ['--shift-x', '--shift-y', '--front-y', '--front-x'].forEach(function (name) { hero.style.removeProperty(name); });
    } else queueHero();
  });
  initAppear();
  queueHero();

  document.querySelectorAll('.lotus-stage').forEach(function (stage) {
    var picture = stage.querySelector('.lotus-original');
    if (!picture) return;
    var observer = null;
    var inView = false;
    var started = false;
    var decoding = false;
    var timer = null;

    function finish() {
      window.clearTimeout(timer);
      timer = null;
      stage.dataset.state = 'open';
    }

    async function bloom() {
      if (started || decoding || !inView || !picture.complete || !picture.naturalWidth) return;
      decoding = true;
      try { if (picture.decode) await picture.decode(); } catch (error) { /* Загруженное изображение уже пригодно для показа. */ }
      decoding = false;
      if (!inView || reducedMotion.matches || started) return;
      started = true;
      stage.querySelectorAll('image[data-href]').forEach(function (layer) {
        layer.setAttribute('href', picture.currentSrc || layer.dataset.href);
      });
      stage.dataset.state = 'blooming';
      if (observer) observer.disconnect();
      timer = window.setTimeout(finish, 3800);
    }

    function initLotus() {
      if (observer) observer.disconnect();
      if (reducedMotion.matches || !('IntersectionObserver' in window) || started) {
        finish();
        return;
      }
      try {
        observer = new IntersectionObserver(function (entries) {
          inView = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.25;
          if (inView) bloom();
        }, { threshold: [0, 0.25], rootMargin: '0px 0px -40px 0px' });
        observer.observe(stage);
        stage.dataset.state = 'waiting';
      } catch (error) { finish(); }
    }

    picture.addEventListener('load', bloom);
    picture.addEventListener('error', finish);
    picture.addEventListener('animationend', function (event) {
      if (event.animationName === 'lotus-reveal') finish();
    });
    reducedMotion.addEventListener('change', initLotus);
    initLotus();
  });
}());
