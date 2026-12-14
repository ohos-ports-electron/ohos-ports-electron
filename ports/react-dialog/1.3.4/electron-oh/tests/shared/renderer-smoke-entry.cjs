'use strict';
// Real-Chromium renderer smoke for @ohos-ports-electron/react-dialog.
// Bundled per phase by tools/build-renderer-smoke.py with esbuild from the exact
// frozen install tree; __INSTALL_DIR__ and __PKG__ are replaced at build time.
// Runs in a hidden BrowserWindow with contextIsolation; reports real DOM
// assertions to the main process through the limited smoke preload bridge.
const React = require('__INSTALL_DIR__/node_modules/react');
const { createRoot } = require('__INSTALL_DIR__/node_modules/react-dom/client');
const Dialog = require('__INSTALL_DIR__/node_modules/__PKG__');
const h = React.createElement;

const assertions = [];
const eq = (name, actual, expected) => assertions.push({ name, expected, actual, status: JSON.stringify(actual) === JSON.stringify(expected) ? 'passed' : 'failed' });
const ok = (name, v) => eq(name, Boolean(v), true);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function Demo() {
  return h('div', { id: 'app' },
    h(Dialog.Root, { onOpenChange: () => {} },
      h(Dialog.Trigger, { id: 'dialog-trigger' }, 'Edit profile'),
      h(Dialog.Portal, null,
        h(Dialog.Overlay, { id: 'dialog-overlay' }),
        h(Dialog.Content, { id: 'dialog-content' },
          h(Dialog.Title, { id: 'dialog-title' }, 'Edit profile'),
          h(Dialog.Description, { id: 'dialog-description' }, 'Change your display name'),
          h('input', { id: 'dialog-input', defaultValue: 'Ada' }),
          h(Dialog.Close, { id: 'dialog-close' }, 'Cancel')))));
}

async function main() {
  const container = document.getElementById('root');
  const root = createRoot(container);
  root.render(h(Demo));
  await wait(50);
  const trigger = document.getElementById('dialog-trigger');
  ok('renderer trigger mounted', trigger);
  trigger.focus();
  trigger.click();
  await wait(80);
  const content = document.getElementById('dialog-content');
  ok('renderer dialog opened by real click', content);
  eq('renderer content role', content && content.getAttribute('role'), 'dialog');
  eq('renderer omits aria-modal (upstream aria-hide strategy)', content && content.getAttribute('aria-modal'), null);
  eq('renderer content portaled to body', content && document.body.contains(content), true);
  eq('renderer aria-labelledby', content && content.getAttribute('aria-labelledby'), 'dialog-title');
  ok('renderer initial focus inside content', content && content.contains(document.activeElement));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  await wait(120);
  eq('renderer Escape closed dialog', document.getElementById('dialog-content'), null);
  eq('renderer focus returned to trigger', document.activeElement === trigger, true);
  root.unmount();
  await wait(50);
  eq('renderer unmount removed trigger', document.getElementById('dialog-trigger'), null);
  eq('renderer no focus guards left', document.querySelectorAll('[data-radix-focus-guard]').length, 0);
  window.smokeBridge.report({ assertions });
}

main().catch((e) => window.smokeBridge.report({ assertions, error: String(e && e.stack || e) }));