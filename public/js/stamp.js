/**
 * -------------------------------------------------------------------------
 * Stamp plugin for GLPI
 * Copyright (C) 2026 by the TICGAL Team.
 * https://www.tic.gal
 * -------------------------------------------------------------------------
 * LICENSE
 * This file is part of the Stamp plugin.
 * Stamp plugin is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 * Stamp plugin is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 * You should have received a copy of the GNU General Public License
 * along with Stamp. If not, see <http://www.gnu.org/licenses/>.
 * -------------------------------------------------------------------------
 * @package   stamp
 * @author    the TICGAL team
 * @copyright Copyright (c) 2026 TICGAL team
 * @license   AGPL License 3.0 or (at your option) any later version
 *            http://www.gnu.org/licenses/agpl-3.0-standalone.html
 * @link      https://www.tic.gal
 * @since     2026
 * -------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var bannerId = 'glpi-stamp-banner';
  var watermarkId = 'glpi-stamp-watermark';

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

  function bannerTextColor(color) {
    var channels = color.slice(1).match(/.{2}/g).map(function (channel) {
      var value = parseInt(channel, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    });
    var luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    // The equal-contrast point for black and white is relative luminance 0.1791.
    return luminance > 0.1791 ? '#000000' : '#ffffff';
  }

  function setup() {
    if (document.getElementById(bannerId) || document.getElementById(watermarkId)) return;

    var config = readConfig();
    if (!config || config.enabled === false || typeof config.text !== 'string' || !config.text.trim()) return;

    var modes = ['both', 'banner', 'watermark'];
    var mode = modes.indexOf(config.mode) !== -1 ? config.mode : 'both';
    var positions = ['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
    var position = positions.indexOf(config.position) !== -1 ? config.position : 'center';
    var color = validColor(config.color);
    var opacity = boundedNumber(config.opacity, 18, 5, 100) / 100;
    var size = boundedNumber(config.size, 48, 20, 120);
    var rotation = boundedNumber(config.rotation, -30, -90, 90);
    var root = document.documentElement;

    root.style.setProperty('--stamp-color', color);
    root.style.setProperty('--stamp-opacity', String(opacity));
    root.style.setProperty('--stamp-size', size + 'px');
    root.style.setProperty('--stamp-rotation', rotation + 'deg');
    root.style.setProperty('--stamp-position', position);
    var textColor = config.banner_text_color === 'white' ? '#ffffff'
      : config.banner_text_color === 'black' ? '#000000' : bannerTextColor(color);
    root.style.setProperty('--stamp-banner-text', textColor);

    if (mode === 'both' || mode === 'banner') {
      var banner = document.createElement('div');
      banner.id = bannerId;
      banner.className = 'glpi-stamp-banner';
      banner.textContent = config.text;
      var icon = document.createElement('i');
      icon.className = 'ti ti-rubber-stamp glpi-stamp-icon';
      icon.setAttribute('aria-hidden', 'true');
      banner.prepend(icon);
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

      var layoutWatermark = function () {
        var viewportWidth = root.clientWidth || window.innerWidth;
        var viewportHeight = window.innerHeight;
        var margin = Math.min(32, Math.round(Math.min(viewportWidth, viewportHeight) * 0.08));
        watermark.style.left = (viewportWidth / 2) + 'px';
        watermark.style.top = (viewportHeight / 2) + 'px';
        watermark.style.setProperty('--stamp-watermark-scale', '1');

        var bounds = watermark.getBoundingClientRect();
        var availableWidth = Math.max(1, viewportWidth - margin * 2);
        var availableHeight = Math.max(1, viewportHeight - margin * 2);
        var scale = Math.min(1, availableWidth / bounds.width, availableHeight / bounds.height);
        watermark.style.setProperty('--stamp-watermark-scale', String(scale));
        bounds = watermark.getBoundingClientRect();

        var targetLeft = (viewportWidth - bounds.width) / 2;
        var targetTop = (viewportHeight - bounds.height) / 2;
        if (position.indexOf('left') !== -1) targetLeft = margin;
        if (position.indexOf('right') !== -1) targetLeft = viewportWidth - margin - bounds.width;
        if (position.indexOf('top') !== -1) targetTop = margin;
        if (position.indexOf('bottom') !== -1) targetTop = viewportHeight - margin - bounds.height;

        watermark.style.left = (viewportWidth / 2 + targetLeft - bounds.left) + 'px';
        watermark.style.top = (viewportHeight / 2 + targetTop - bounds.top) + 'px';
      };
      layoutWatermark();
      window.addEventListener('resize', layoutWatermark);
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(layoutWatermark).observe(watermark);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutWatermark);
    }
  }

  function onReady(callback) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', callback, { once: true });
    } else {
      callback();
    }
  }

  function setupForm() {
    var customText = document.getElementById('stamp-text');
    if (!customText || customText.dataset.stampValidation) return;
    customText.dataset.stampValidation = 'true';
    var form = customText.form;

    var validateCustomText = function () {
      var tooLong = Array.from(customText.value).length > 500;
      customText.setCustomValidity(tooLong ? 'Please use no more than 500 Unicode code points.' : '');
    };

    // Select2 and Spectrum draw their own widgets; keep them in step with the original input.
    var syncWidget = function (input) {
      if (!window.jQuery) return;
      var $input = window.jQuery(input);
      if (input.tagName === 'SELECT') {
        if ($input.data('select2')) $input.trigger('change.select2');
      } else if (typeof $input.spectrum === 'function' && $input.data('spectrum.id') !== undefined) {
        $input.spectrum(input.disabled ? 'disable' : 'enable');
      }
    };

    // Disabled inputs are not submitted, so the server keeps saved values: every [data-stamp-setting] field is
    // disabled while inactive, and only Custom uses the text and color fields.
    var syncCustomText = function () {
      if (!form) return;
      var selected = form.querySelector('input[name="environment"]:checked');
      var isCustom = !!selected && selected.value === 'custom';
      var enabled = form.querySelector('input[type="checkbox"][name="enabled"]');
      var isActive = !enabled || enabled.checked;
      form.querySelectorAll('[data-stamp-setting] :is(input, select, textarea)[name]').forEach(function (input) {
        input.disabled = !isActive || (!isCustom && !!input.closest('[data-stamp-custom-field]'));
        syncWidget(input);
      });
      form.querySelectorAll('[data-stamp-custom-field]').forEach(function (field) {
        field.classList.toggle('d-none', !isCustom);
      });
      customText.required = isCustom && isActive;
    };

    customText.addEventListener('input', validateCustomText);
    if (form) {
      form.addEventListener('submit', validateCustomText);
      form.addEventListener('change', function (event) {
        var name = event.target && event.target.name;
        if (name === 'environment' || name === 'enabled') syncCustomText();
      });
    }
    syncCustomText();
    validateCustomText();
  }

  onReady(function () {
    setupForm();
    // GLPI loads settings tabs through AJAX, after the initial page is ready. Only Setup > General
    // (core's /front/config.form.php, or Stamp's own) can host the Stamp tab, so other pages skip the watcher.
    if (/\/front\/config\.form\.php$/.test(window.location.pathname)) {
      new MutationObserver(setupForm).observe(document.body, { childList: true, subtree: true });
    }
    setup();
  });
})();
