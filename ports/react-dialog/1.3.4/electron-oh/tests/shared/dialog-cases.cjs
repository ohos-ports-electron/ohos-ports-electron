'use strict';
// @ohos-ports-electron/react-dialog shared device assertions.
// Scope: public API of @radix-ui/react-dialog 1.3.4 (Root/Trigger/Portal/Overlay/
// Content/Title/Description/Close, controlled & uncontrolled open state, ARIA
// wiring, focus management, dismiss paths, modal suppression, scroll lock, SSR,
// cleanup). Derived from the radix-ui/primitives harmony reference CASE-03
// dialog scenario, narrowed to this single package and extended per public API.
// AlertDialog (separate package) is intentionally out of scope.

function tree(h, opts) {
  const Dialog = opts.Dialog;
  const open = opts.open; // undefined => uncontrolled
  const rootProps = { onOpenChange: opts.onOpenChange };
  if (open !== undefined) rootProps.open = open;
  if (opts.modal !== undefined) rootProps.modal = opts.modal;
  if (opts.defaultOpen !== undefined) rootProps.defaultOpen = opts.defaultOpen;
  return h(
    'div', { id: opts.appId || 'app' },
    h('button', { id: 'outside-button' }, 'Outside'),
    h(
      Dialog.Root, rootProps,
      h(Dialog.Trigger, { id: 'dialog-trigger' }, 'Edit profile'),
      h(
        Dialog.Portal, null,
        h(Dialog.Overlay, { id: 'dialog-overlay' }),
        h(
          Dialog.Content, { id: 'dialog-content' },
          h(Dialog.Title, { id: 'dialog-title' }, 'Edit profile'),
          h(Dialog.Description, { id: 'dialog-description' }, 'Change your display name'),
          h('input', { id: 'dialog-input', defaultValue: 'Ada' }),
          h(Dialog.Close, { id: 'dialog-close' }, 'Cancel'),
        ),
      ),
    ),
  );
}

const CASES = {
  'package loads': async (ctx) => {
    const D = ctx.Dialog;
    for (const name of ['Root', 'Trigger', 'Portal', 'Overlay', 'Content', 'Title', 'Description', 'Close']) {
      ctx.ok('export ' + name + ' is renderable', D[name] && (typeof D[name] === 'function' || typeof D[name] === 'object'));
    }
    ctx.eq('alias DialogContent === Content', D.DialogContent === D.Content, true);
    ctx.eq('alias DialogTrigger === Trigger', D.DialogTrigger === D.Trigger, true);
    ctx.eq('createDialogScope is function', typeof D.createDialogScope, 'function');
  },

  'uncontrolled open via trigger': async (ctx) => {
    const { h, document, click, wait, eq, ok } = ctx;
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
    const trigger = document.getElementById('dialog-trigger');
    eq('initially closed', document.getElementById('dialog-content'), null);
    eq('trigger aria-expanded initially false', trigger.getAttribute('aria-expanded'), 'false');
    click(trigger);
    await wait(30);
    const content = document.getElementById('dialog-content');
    ok('content rendered after trigger click', content);
    eq('content portaled into body', document.body.contains(content), true);
    eq('content role', content.getAttribute('role'), 'dialog');
    // Upstream src/dialog.tsx:327 — 1.3.x aria-hides outside content instead of
    // setting aria-modal ("better supported equivalent"); assert the real contract.
    eq('content omits aria-modal (aria-hide strategy)', content.getAttribute('aria-modal'), null);
    eq('content data-state open', content.getAttribute('data-state'), 'open');
    eq('overlay data-state open', document.getElementById('dialog-overlay').getAttribute('data-state'), 'open');
    eq('trigger aria-expanded true', trigger.getAttribute('aria-expanded'), 'true');
  },

  'aria title and description wiring': async (ctx) => {
    const { h, document, click, wait, eq } = ctx;
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
    click(document.getElementById('dialog-trigger'));
    await wait(30);
    const content = document.getElementById('dialog-content');
    eq('aria-labelledby points at title', content.getAttribute('aria-labelledby'), 'dialog-title');
    eq('aria-describedby points at description', content.getAttribute('aria-describedby'), 'dialog-description');
    eq('title text', document.getElementById('dialog-title').textContent, 'Edit profile');
    eq('description text', document.getElementById('dialog-description').textContent, 'Change your display name');
    eq('trigger aria-controls points at content', document.getElementById('dialog-trigger').getAttribute('aria-controls'), content.id);
  },

  'initial focus and focus guards': async (ctx) => {
    const { h, document, click, wait, eq, ok } = ctx;
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
    const trigger = document.getElementById('dialog-trigger');
    trigger.focus();
    click(trigger);
    await wait(30);
    const content = document.getElementById('dialog-content');
    ok('initial focus inside content', content.contains(document.activeElement));
    ok('focus guards present (>=2)', document.querySelectorAll('[data-radix-focus-guard]').length >= 2);
    eq('focus guard count', document.querySelectorAll('[data-radix-focus-guard]').length, 2);
  },

  'close button and focus return': async (ctx) => {
    const { h, document, click, wait, eq } = ctx;
    const calls = [];
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: (v) => calls.push(v) }));
    const trigger = document.getElementById('dialog-trigger');
    trigger.focus();
    click(trigger);
    await wait(30);
    click(document.getElementById('dialog-close'));
    await wait(40);
    eq('content removed after Close', document.getElementById('dialog-content'), null);
    eq('trigger aria-expanded false after close', trigger.getAttribute('aria-expanded'), 'false');
    eq('focus returned to trigger', document.activeElement === trigger, true);
    eq('onOpenChange call sequence', calls, [true, false]);
  },

  'escape dismiss': async (ctx) => {
    const { h, document, window, click, wait, eq, ok, act } = ctx;
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
    const trigger = document.getElementById('dialog-trigger');
    trigger.focus();
    click(trigger);
    await wait(30);
    ok('open before Escape', document.getElementById('dialog-content'));
    act(() => {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await wait(40);
    eq('content removed after Escape', document.getElementById('dialog-content'), null);
    eq('focus returned to trigger after Escape', document.activeElement === trigger, true);
  },

  'outside pointer dismiss': async (ctx) => {
    const { h, document, click, wait, eq, ok } = ctx;
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
    const trigger = document.getElementById('dialog-trigger');
    click(trigger);
    await wait(30);
    ok('open before outside click', document.getElementById('dialog-content'));
    click(document.body);
    await wait(60);
    eq('content removed after outside pointer', document.getElementById('dialog-content'), null);
    click(trigger);
    await wait(30);
    click(document.getElementById('dialog-input'));
    await wait(40);
    ok('inside click keeps dialog open', document.getElementById('dialog-content'));
    click(document.getElementById('dialog-close'));
    await wait(40);
    eq('closed via Close after inside click', document.getElementById('dialog-content'), null);
  },

  'controlled open state': async (ctx) => {
    const { h, document, click, wait, eq, ok, rerender } = ctx;
    const calls = [];
    const element = (open) => tree(h, { Dialog: ctx.Dialog, open, onOpenChange: (v) => calls.push(v) });
    await ctx.mount(element(false));
    click(document.getElementById('dialog-trigger'));
    await wait(30);
    eq('controlled false stays closed after trigger', document.getElementById('dialog-content'), null);
    eq('onOpenChange requested true', calls, [true]);
    rerender(element(true));
    await wait(30);
    ok('controlled true mounts content', document.getElementById('dialog-content'));
    click(document.getElementById('dialog-close'));
    await wait(40);
    eq('onOpenChange requested false', calls, [true, false]);
    ok('controlled true keeps content until prop changes', document.getElementById('dialog-content'));
    rerender(element(false));
    await wait(40);
    eq('controlled false unmounts content', document.getElementById('dialog-content'), null);
  },

  'modal suppresses outside content': async (ctx) => {
    const { h, document, click, wait, eq, ok } = ctx;
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
    click(document.getElementById('dialog-trigger'));
    await wait(30);
    const app = document.getElementById('app');
    ok('modal dialog hides outside subtree', app.closest('[inert],[aria-hidden=true]') !== null);
    ctx.unmount();
    await wait(20);
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, modal: false, appId: 'app-nonmodal', onOpenChange: () => {} }));
    click(document.getElementById('dialog-trigger'));
    await wait(30);
    ok('non-modal content rendered', document.getElementById('dialog-content'));
    const appNonModal = document.getElementById('app-nonmodal');
    eq('non-modal leaves outside subtree visible', appNonModal.closest('[aria-hidden=true]'), null);
    eq('non-modal content role', document.getElementById('dialog-content').getAttribute('role'), 'dialog');
  },

  'scroll lock while open': async (ctx) => {
    const { h, document, window, click, wait, eq, ok } = ctx;
    await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
    const before = window.getComputedStyle(document.body).overflow;
    click(document.getElementById('dialog-trigger'));
    await wait(40);
    ok('dialog open', document.getElementById('dialog-content'));
    // react-remove-scroll-bar locks via body[data-scroll-locked] + injected
    // stylesheet (overflow:hidden !important), not an inline body style.
    eq('body data-scroll-locked counter while open', document.body.getAttribute('data-scroll-locked'), '1');
    eq('computed body overflow locked while open', window.getComputedStyle(document.body).overflow, 'hidden');
    click(document.getElementById('dialog-close'));
    await wait(60);
    eq('data-scroll-locked removed after close', document.body.getAttribute('data-scroll-locked'), null);
    eq('computed body overflow restored after close', window.getComputedStyle(document.body).overflow, before);
  },

  'ssr render': async (ctx) => {
    const { h } = ctx;
    const { renderToString } = require('react-dom/server');
    const html = renderToString(tree(h, { Dialog: ctx.Dialog, defaultOpen: false, onOpenChange: () => {} }));
    ctx.ok('SSR contains trigger label', html.includes('Edit profile'));
    ctx.ok('SSR trigger aria-expanded false', html.includes('aria-expanded="false"'));
    ctx.eq('SSR closed dialog renders no content', html.includes('role="dialog"'), false);
    const openHtml = renderToString(tree(h, { Dialog: ctx.Dialog, defaultOpen: true, onOpenChange: () => {} }));
    // Portal is client-only (useLayoutEffect); SSR marks the trigger expanded
    // but does not emit portal content on the server.
    ctx.ok('SSR defaultOpen trigger aria-expanded true', openHtml.includes('aria-expanded="true"'));
    ctx.eq('SSR portal content stays client-only', openHtml.includes('role="dialog"'), false);
  },

  'unmount cleanup': async (ctx) => {
    const { h, document, click, wait, eq } = ctx;
    for (let cycle = 0; cycle < 3; cycle += 1) {
      await ctx.mount(tree(h, { Dialog: ctx.Dialog, onOpenChange: () => {} }));
      click(document.getElementById('dialog-trigger'));
      await wait(30);
      eq('cycle ' + cycle + ' open', Boolean(document.getElementById('dialog-content')), true);
      ctx.unmount();
      await wait(30);
      eq('cycle ' + cycle + ' content removed on unmount', document.getElementById('dialog-content'), null);
      eq('cycle ' + cycle + ' focus guards removed', document.querySelectorAll('[data-radix-focus-guard]').length, 0);
      eq('cycle ' + cycle + ' scroll lock released', document.body.getAttribute('data-scroll-locked'), null);
    }
  },
};

module.exports = { CASES, tree };