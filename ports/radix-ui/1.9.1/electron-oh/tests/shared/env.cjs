'use strict';
// Shared jsdom environment for the @ohos-ports-electron/react-dialog scenario suite.
// Adapted from radix-ui/primitives harmony adaptation tests-generated/core-scenarios/lib/env.cjs
// (no_adaptation reference). DOM fixture is the verified @ohos-ports-electron/jsdom port.
// It mirrors the DOM/Web API surface a Chromium renderer (Electron) provides
// so the same CASE implementations can run on the Node host per case, and be
// replayed inside the Electron renderer at stage 3.

const { JSDOM } = require('jsdom');

function installPolyfills(window) {
  const w = window;
  if (!w.ResizeObserver) {
    w.ResizeObserver = class ResizeObserver {
      constructor(cb) { this._cb = cb; }
      observe(target) {
        this._cb([{ target, contentRect: target.getBoundingClientRect() }], this);
      }
      unobserve() {}
      disconnect() {}
    };
  }
  if (!w.IntersectionObserver) {
    w.IntersectionObserver = class IntersectionObserver {
      constructor(cb) { this._cb = cb; }
      observe(target) { this._cb([{ target, isIntersecting: true, intersectionRatio: 1 }], this); }
      unobserve() {}
      disconnect() {}
      takeRecords() { return []; }
    };
  }
  // jsdom reports an empty animationName instead of the browser's "none".
  // Radix Presence treats empty as a running animation and never unmounts.
  const nativeGetComputedStyle = w.getComputedStyle.bind(w);
  w.getComputedStyle = (element, pseudoElement) => {
    const styles = nativeGetComputedStyle(element, pseudoElement);
    return new Proxy(styles, {
      get(target, property) {
        const value = target[property];
        if (property === 'animationName' && (value === '' || value == null)) return 'none';
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  };
  if (!w.matchMedia) {
    w.matchMedia = (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return false; },
    });
  }
  if (!w.requestIdleCallback) {
    w.requestIdleCallback = (cb) => w.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 50 }), 0);
  }
  if (!w.cancelIdleCallback) {
    w.cancelIdleCallback = (id) => w.clearTimeout(id);
  }
  if (!w.PointerEvent) {
    w.PointerEvent = class PointerEvent extends w.MouseEvent {
      constructor(type, init = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
        this.pointerType = init.pointerType ?? 'mouse';
        this.isPrimary = init.isPrimary ?? true;
        this.width = init.width ?? 1;
        this.height = init.height ?? 1;
        this.pressure = init.pressure ?? 0.5;
      }
    };
  }

  // jsdom never loads images. Model a browser Image that resolves synchronously
  // (complete/naturalWidth) so Avatar's preload state machine can be exercised.
  w.Image = class FakeImage {
    constructor() {
      this._src = '';
      this.complete = true;
      this.naturalWidth = 0;
      this.naturalHeight = 0;
      this.onload = null;
      this.onerror = null;
    }
    set src(value) {
      this._src = String(value);
      const failed = /error|missing/i.test(this._src);
      this.complete = true;
      this.naturalWidth = failed ? 0 : 32;
      this.naturalHeight = failed ? 0 : 32;
      w.setTimeout(() => {
        if (failed) this.onerror && this.onerror(new w.Event('error'));
        else this.onload && this.onload(new w.Event('load'));
      }, 0);
    }
    get src() { return this._src; }
    addEventListener() {}
    removeEventListener() {}
  };

  if (!w.CSS) w.CSS = {};
  if (!w.CSS.supports) w.CSS.supports = () => true;
  if (!w.HTMLElement.prototype.scrollIntoView) {
    w.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};
  }
  if (!w.Element.prototype.hasPointerCapture) {
    w.Element.prototype.hasPointerCapture = () => false;
  }
  if (!w.Element.prototype.setPointerCapture) {
    w.Element.prototype.setPointerCapture = () => {};
  }
  if (!w.Element.prototype.releasePointerCapture) {
    w.Element.prototype.releasePointerCapture = () => {};
  }
  if (!w.Element.prototype.checkVisibility) {
    w.Element.prototype.checkVisibility = function checkVisibility() {
      return true;
    };
  }
  if (!w.HTMLElement.prototype.getClientRects) {
    w.HTMLElement.prototype.getClientRects = function getClientRects() {
      return [{ x: 0, y: 0, width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10 }];
    };
  }
}

function createEnvironment() {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body><div id="root"></div></body></html>',
    { url: 'http://localhost/', pretendToBeVisual: true },
  );
  installPolyfills(dom.window);
  const w = dom.window;
  // Radix packages read several globals directly (not via window).
  global.window = w;
  global.document = w.document;
  Object.defineProperty(global, 'navigator', { value: w.navigator, configurable: true });
  global.getComputedStyle = w.getComputedStyle.bind(w);
  global.MutationObserver = w.MutationObserver;
  global.ResizeObserver = w.ResizeObserver;
  global.IntersectionObserver = w.IntersectionObserver;
  global.requestAnimationFrame = w.requestAnimationFrame.bind(w);
  global.cancelAnimationFrame = w.cancelAnimationFrame.bind(w);
  global.requestIdleCallback = w.requestIdleCallback.bind(w);
  global.cancelIdleCallback = w.cancelIdleCallback.bind(w);
  global.HTMLElement = w.HTMLElement;
  global.HTMLInputElement = w.HTMLInputElement;
  global.HTMLButtonElement = w.HTMLButtonElement;
  global.HTMLFormElement = w.HTMLFormElement;
  global.Element = w.Element;
  global.Node = w.Node;
  global.NodeFilter = w.NodeFilter;
  global.Event = w.Event;
  global.EventTarget = w.EventTarget;
  global.CustomEvent = w.CustomEvent;
  global.MouseEvent = w.MouseEvent;
  global.KeyboardEvent = w.KeyboardEvent;
  global.PointerEvent = w.PointerEvent;
  global.FocusEvent = w.FocusEvent;
  global.InputEvent = w.InputEvent;
  global.ClipboardEvent = w.ClipboardEvent;
  global.DOMRect = w.DOMRect;
  global.DocumentFragment = w.DocumentFragment;
  global.getSelection = w.getSelection.bind(w);
  global.CSS = w.CSS;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  return dom;
}

module.exports = { createEnvironment, installPolyfills };
