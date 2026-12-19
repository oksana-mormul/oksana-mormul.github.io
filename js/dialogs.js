/* Окна описаний, документов, отзывов и связи. Содержимое хранится в HTML. */
(function () {
  'use strict';

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var states = new WeakMap();
  var stack = [];
  var previousOverflow = '';

  function resolveDialog(value) {
    if (typeof value !== 'string') return value;
    try { return document.querySelector(value); } catch (error) { return null; }
  }

  function getState(dialog) {
    if (!states.has(dialog)) {
      states.set(dialog, { trigger: null, timer: null, closing: false, backdropDown: false });
    }
    return states.get(dialog);
  }

  function resetClosing(dialog) {
    var state = getState(dialog);
    window.clearTimeout(state.timer);
    state.timer = null;
    state.closing = false;
    dialog.classList.remove('is-closing');
    ['--closing-opacity', '--closing-transform', '--closing-backdrop-opacity'].forEach(function (name) {
      dialog.style.removeProperty(name);
    });
  }

  function lockPage(dialog) {
    if (!stack.length) previousOverflow = document.body.style.overflow;
    if (!stack.includes(dialog)) stack.push(dialog);
    document.body.style.overflow = 'hidden';
  }

  function releasePage(dialog) {
    stack = stack.filter(function (item) { return item !== dialog && item.open; });
    document.body.style.overflow = stack.length ? 'hidden' : previousOverflow;
  }

  function pauseVideo(dialog) {
    dialog.querySelectorAll('video').forEach(function (video) { video.pause(); });
  }

  function clearVideo(dialog) {
    dialog.querySelectorAll('[data-media-video]').forEach(function (video) {
      video.pause();
      video.removeAttribute('src');
      video.removeAttribute('poster');
      video.load();
    });
    var errorMessage = dialog.querySelector('[data-video-error]');
    if (errorMessage) errorMessage.hidden = true;
  }

  function restoreFocus(dialog) {
    var trigger = getState(dialog).trigger;
    if (!trigger || !trigger.isConnected || typeof trigger.focus !== 'function') return;
    var owner = trigger.closest('dialog');
    if (owner && !owner.open) return;
    if (stack.length && !stack[stack.length - 1].contains(trigger)) return;
    trigger.focus({ preventScroll: true });
  }

  function onClosed(dialog) {
    resetClosing(dialog);
    clearVideo(dialog);
    releasePage(dialog);
    restoreFocus(dialog);
  }

  function openDialog(value, trigger) {
    var dialog = resolveDialog(value);
    if (!dialog || dialog.tagName !== 'DIALOG' || typeof dialog.showModal !== 'function') return false;
    if (dialog.open) {
      resetClosing(dialog);
      return true;
    }
    var state = getState(dialog);
    state.trigger = trigger || document.activeElement;
    resetClosing(dialog);
    state.backdropDown = false;
    dialog.querySelectorAll('.practice-dialog-content').forEach(function (content) { content.scrollTop = 0; });
    var status = dialog.querySelector('.max-copy-status');
    if (status) status.textContent = '';
    try {
      dialog.showModal();
    } catch (error) {
      return false;
    }
    lockPage(dialog);
    document.dispatchEvent(new CustomEvent('site:dialog-open', { detail: { dialog: dialog } }));
    return true;
  }

  function closeDialog(value) {
    var dialog = resolveDialog(value);
    if (!dialog || !dialog.open) return;
    var state = getState(dialog);
    if (state.closing) return;
    pauseVideo(dialog);
    if (reducedMotion.matches) {
      dialog.close();
      return;
    }
    var style = window.getComputedStyle(dialog);
    dialog.style.setProperty('--closing-opacity', style.opacity);
    dialog.style.setProperty('--closing-transform', style.transform);
    dialog.style.setProperty('--closing-backdrop-opacity', window.getComputedStyle(dialog, '::backdrop').opacity);
    var duration = parseFloat(style.getPropertyValue('--motion-dialog-close')) || 360;
    state.closing = true;
    dialog.classList.add('is-closing');
    state.timer = window.setTimeout(function () {
      state.timer = null;
      if (dialog.open) dialog.close();
    }, duration);
  }

  function outside(dialog, event) {
    var rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom;
  }

  document.querySelectorAll('dialog').forEach(function (dialog) {
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeDialog(dialog);
    });
    dialog.addEventListener('close', function () { onClosed(dialog); });
    dialog.addEventListener('pointerdown', function (event) {
      getState(dialog).backdropDown = event.target === dialog && outside(dialog, event);
    });
    dialog.addEventListener('click', function (event) {
      var state = getState(dialog);
      if (event.target === dialog && state.backdropDown && outside(dialog, event)) closeDialog(dialog);
      state.backdropDown = false;
    });
  });

  document.querySelectorAll('[data-media-video]').forEach(function (video) {
    video.addEventListener('error', function () {
      if (!video.getAttribute('src')) return;
      var dialog = video.closest('dialog');
      var message = dialog ? dialog.querySelector('[data-video-error]') : null;
      if (message) message.hidden = false;
    });
  });

  function plainClick(event) {
    return !event.defaultPrevented && event.button === 0 && !event.ctrlKey &&
      !event.metaKey && !event.shiftKey && !event.altKey;
  }

  function setMediaTitle(dialog, title) {
    var heading = dialog.querySelector('[data-media-title]');
    if (heading) heading.textContent = title;
  }

  function openImage(link) {
    var dialog = resolveDialog(link.dataset.openImage);
    if (!dialog || typeof dialog.showModal !== 'function') return false;
    var image = dialog.querySelector('[data-media-image]');
    if (!image) return false;
    var preview = link.querySelector('img');
    image.alt = preview ? preview.alt : (link.dataset.title || '');
    image.src = link.href;
    setMediaTitle(dialog, link.dataset.title || 'Просмотр изображения');
    return openDialog(dialog, link);
  }

  function openVideo(link) {
    var dialog = resolveDialog(link.dataset.openVideo);
    if (!dialog || typeof dialog.showModal !== 'function') return false;
    var video = dialog.querySelector('[data-media-video]');
    if (!video) return false;
    var title = link.dataset.title || 'Видеоотзыв';
    setMediaTitle(dialog, title);
    video.setAttribute('aria-label', title);
    video.preload = 'none';
    var errorMessage = dialog.querySelector('[data-video-error]');
    var download = dialog.querySelector('[data-video-download]');
    if (errorMessage) errorMessage.hidden = true;
    if (download) download.href = link.href;
    if (link.dataset.poster) video.poster = link.dataset.poster;
    video.src = link.href;
    video.load();
    return openDialog(dialog, link);
  }

  async function copyNumber(button) {
    var dialog = button.closest('dialog');
    var status = dialog ? dialog.querySelector('.max-copy-status') : null;
    var input = dialog ? dialog.querySelector('.max-phone') : null;
    var copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(button.dataset.copyNumber);
        copied = true;
      } else if (input) {
        input.focus();
        input.select();
        copied = document.execCommand('copy');
      }
    } catch (error) { /* Можно выделить номер вручную, если доступ к буферу закрыт. */ }
    if (!copied && input) {
      input.focus();
      input.select();
    }
    if (status) status.textContent = copied ? 'Номер скопирован' : 'Номер выделен. Скопируйте его вручную.';
  }

  document.addEventListener('click', function (event) {
    if (!(event.target instanceof Element)) return;
    var closeButton = event.target.closest('[data-close-dialog]');
    if (closeButton) {
      event.preventDefault();
      closeDialog(closeButton.closest('dialog'));
      return;
    }
    var copyButton = event.target.closest('[data-copy-number]');
    if (copyButton) {
      event.preventDefault();
      copyNumber(copyButton);
      return;
    }
    var number = event.target.closest('.max-phone');
    if (number && typeof number.select === 'function') number.select();
    if (!plainClick(event)) return;
    var opener = event.target.closest('[data-open-dialog], [data-open-image], [data-open-video]');
    if (!opener) return;
    var opened = false;
    if (opener.hasAttribute('data-open-image')) opened = openImage(opener);
    else if (opener.hasAttribute('data-open-video')) opened = openVideo(opener);
    else {
      var dialog = resolveDialog(opener.dataset.openDialog);
      if (dialog && opener.hasAttribute('data-contact-subject')) {
        dialog.querySelectorAll('[data-contact-subject-label]').forEach(function (label) {
          label.textContent = opener.dataset.contactSubject;
        });
      }
      opened = openDialog(dialog, opener);
    }
    if (opened) event.preventDefault();
  });

  reducedMotion.addEventListener('change', function () {
    if (!reducedMotion.matches) return;
    stack.slice().reverse().forEach(function (dialog) {
      if (getState(dialog).closing) dialog.close();
    });
  });

  window.SiteDialogs = { open: openDialog, close: closeDialog };
}());
