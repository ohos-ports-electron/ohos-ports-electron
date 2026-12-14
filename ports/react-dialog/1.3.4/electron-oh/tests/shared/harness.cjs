// Adapted from radix-ui/primitives harmony adaptation tests-generated/core-scenarios/lib/harness.cjs
// (React 19 act-based mount/check/event helpers; rerender added for controlled-mode case).
'use strict';

const { inspect } = require('node:util');
const React = require('react');
const { createRoot } = require('react-dom/client');
const { flushSync } = require('react-dom');
const { act } = React;

function createHarness(dom) {
  const window = dom.window;
  const document = window.document;
  let current = null;
  let checks = 0;

  async function mount(element) {
    const container = document.createElement('div');
    container.setAttribute('data-case-root', '');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(element);
    });
    current = { container, root };
    return current;
  }

  function rerender(element) {
    if (!current) throw new Error('rerender without mount');
    act(() => {
      current.root.render(element);
    });
  }

  function unmount() {
    if (!current) return;
    const { container, root } = current;
    current = null;
    act(() => {
      root.unmount();
    });
    if (container.parentNode) container.parentNode.removeChild(container);
  }

  async function wait(ms) {
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, ms));
    });
  }

  function fail(label, expected, actual) {
    throw new Error(`${label}: expected ${inspect(expected)}, actual ${inspect(actual)}`);
  }

  function check(label, actual, expected) {
    checks += 1;
    let ok = false;
    try {
      ok = inspect(actual) === inspect(expected);
    } catch {
      ok = false;
    }
    if (!ok) fail(label, expected, actual);
    return actual;
  }

  function checkTruthy(label, actual, expectedDescription) {
    checks += 1;
    if (!actual) fail(label, expectedDescription ?? 'truthy', actual);
    return actual;
  }

  function checkFalsy(label, actual, expectedDescription) {
    checks += 1;
    if (actual) fail(label, expectedDescription ?? 'falsy', actual);
    return actual;
  }

  function checkIncludes(label, haystack, needle) {
    checks += 1;
    const text = String(haystack ?? '');
    if (!text.includes(needle)) fail(label, `contains ${inspect(needle)}`, text.slice(0, 400));
    return text;
  }

  function checkMatch(label, actual, regex) {
    checks += 1;
    const text = String(actual ?? '');
    if (!regex.test(text)) fail(label, `match ${regex}`, text);
    return text;
  }

  function getChecks() {
    return checks;
  }

  // Event helpers that mirror what Chromium renders produce for real users.
  function pointer(target, type, init = {}) {
    act(() => {
      target.dispatchEvent(new window.PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerType: 'mouse',
        isPrimary: true,
        ...init,
      }));
    });
  }

  function mouse(target, type, init = {}) {
    act(() => {
      target.dispatchEvent(new window.MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        ...init,
      }));
    });
  }

  function click(target) {
    mouse(target, 'pointerdown');
    mouse(target, 'mousedown');
    mouse(target, 'pointerup');
    mouse(target, 'mouseup');
    mouse(target, 'click');
  }

  function key(target, key, init = {}) {
    act(() => {
      target.dispatchEvent(new window.KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }));
      target.dispatchEvent(new window.KeyboardEvent('keyup', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }));
    });
  }

  function input(target, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    act(() => {
      setter.call(target, value);
      target.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  }

  return {
    React,
    h: React.createElement,
    act,
    window,
    document,
    mount,
    rerender,
    unmount,
    wait,
    check,
    checkTruthy,
    checkFalsy,
    checkIncludes,
    checkMatch,
    getChecks,
    pointer,
    mouse,
    click,
    key,
    input,
  };
}

module.exports = { createHarness };
