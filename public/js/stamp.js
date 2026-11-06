(function () {
  'use strict';

  var bannerId = 'glpi-stamp-banner';
  var watermarkId = 'glpi-stamp-watermark';
  var cssId = 'glpi-stamp-styles';
  var scriptUrl = document.currentScript && document.currentScript.src;

  function readConfig() {
    var meta = document.querySelector('meta[name="stamp-config"]');
    if (!meta) return null;

    try {
      var config = JSON.parse(meta.getAttribute('content') || '{}');
      return config && typeof config === 'object' ? config : null;
    } catch (error) {
      return null;
    }
  }

  function boundedNumber(value, fallback, minimum, maximum) {
    var number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(maximum, Math.max(minimum, number));
  }

  function validColor(value) {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#c6531b';
  }

  function addStylesheet() {
    if (document.getElementById(cssId)) return;
    var link = document.createElement('link');
    link.id = cssId;
    link.rel = 'stylesheet';
    link.href = new URL('../css/stamp.css', scriptUrl || window.location.href).href;
    document.head.appendChild(link);
  }

  function setup() {
    if (document.getElementById(bannerId) || document.getElementById(watermarkId)) return;

    var config = readConfig();
    if (!config || typeof config.text !== 'string' || !config.text.trim()) return;

    var modes = ['both', 'banner', 'watermark'];
    var mode = modes.indexOf(config.mode) !== -1 ? config.mode : 'both';
    var positions = ['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
    var position = positions.indexOf(config.position) !== -1 ? config.position : 'center';
    var color = validColor(config.color);
    var opacity = boundedNumber(config.opacity, 18, 5, 50) / 100;
    var size = boundedNumber(config.size, 48, 20, 120);
    var rotation = boundedNumber(config.rotation, -30, -60, 60);
    var root = document.documentElement;

    root.style.setProperty('--stamp-color', color);
    root.style.setProperty('--stamp-opacity', String(opacity));
    root.style.setProperty('--stamp-size', size + 'px');
    root.style.setProperty('--stamp-rotation', rotation + 'deg');
    root.style.setProperty('--stamp-position', position);
    addStylesheet();

    if (mode === 'both' || mode === 'banner') {
      var banner = document.createElement('div');
      banner.id = bannerId;
      banner.className = 'glpi-stamp-banner';
      banner.textContent = config.text;
      banner.setAttribute('role', 'status');
      document.body.appendChild(banner);

      var measureBanner = function () {
        var height = Math.ceil(banner.getBoundingClientRect().height);
        var bodyStyle = window.getComputedStyle(document.body);
        if (!document.body.hasAttribute('data-stamp-padding-saved')) {
          root.style.setProperty('--stamp-original-padding-bottom', bodyStyle.paddingBottom);
          document.body.setAttribute('data-stamp-padding-saved', 'true');
        }
        root.style.setProperty('--stamp-banner-height', height + 'px');
        document.body.classList.add('glpi-stamp-has-banner');
      };

      measureBanner();
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(measureBanner).observe(banner);
      } else {
        window.addEventListener('resize', measureBanner);
      }
    }

    if (mode === 'both' || mode === 'watermark') {
      var watermark = document.createElement('div');
      watermark.id = watermarkId;
      watermark.className = 'glpi-stamp-watermark glpi-stamp-position-' + position;
      watermark.textContent = config.text;
      watermark.setAttribute('aria-hidden', 'true');
      document.body.appendChild(watermark);
    }
  }

  function onReady(callback) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', callback, { once: true });
    } else {
      callback();
    }
  }

  onReady(setup);
})();
