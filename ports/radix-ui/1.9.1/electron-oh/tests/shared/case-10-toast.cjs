'use strict';

// CASE-10 保存后弹出 Toast 通知，包含标题、描述和撤销操作，点击关闭后通知消失。
const Toast = require('library-under-test').Toast;

module.exports = {
  id: 'CASE-10',
  description:
    '用户保存设置后看到成功的 Toast 通知，阅读标题与描述，点击撤销执行操作，再点击关闭让通知消失。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document } = ctx;
    const observed = { action: 0, openChanges: [] };

    function Demo() {
      const [open, setOpen] = React.useState(true);
      return h(
        Toast.Provider,
        { duration: 100000, swipeDirection: 'right', label: 'Notifications' },
        h(
          Toast.Root,
          {
            id: 'toast-root',
            open,
            type: 'foreground',
            onOpenChange: (value) => {
              observed.openChanges.push(value);
              setOpen(value);
            },
          },
          h(Toast.Title, { id: 'toast-title' }, 'Saved'),
          h(Toast.Description, { id: 'toast-description' }, 'All changes saved'),
          h(
            Toast.Action,
            {
              id: 'toast-action',
              altText: 'Undo save',
              onClick: () => {
                observed.action += 1;
              },
            },
            'Undo',
          ),
          h(Toast.Close, { id: 'toast-close', 'aria-label': 'Close notification' }, 'Close'),
        ),
        h(Toast.Viewport, { id: 'toast-viewport' }),
        h('button', { id: 'toast-show', onClick: () => setOpen(true) }, 'Show toast'),
      );
    }

    // Step 1: 挂载 Toast，检查角色、标题、描述、操作与视图容器。
    await ctx.mount(h(Demo));
    await wait(40);
    const root = document.getElementById('toast-root');
    checkTruthy('Toast 已渲染', root);
    check('Toast data-state 为 open', root.getAttribute('data-state'), 'open');
    const announce = document.querySelector('[role="status"]');
    checkTruthy('Toast 无障碍播报区域已渲染', announce);
    check('Toast 播报区域包含标题与描述', announce.textContent.includes('Saved') && announce.textContent.includes('All changes saved'), true);
    check('Toast 标题', document.getElementById('toast-title').textContent, 'Saved');
    check('Toast 描述', document.getElementById('toast-description').textContent, 'All changes saved');
    check('Toast 操作按钮文案', document.getElementById('toast-action').textContent, 'Undo');
    checkTruthy('Toast 视图容器已渲染', document.getElementById('toast-viewport'));

    // Step 2: 点击撤销操作，检查回调执行且通知按操作语义关闭。
    ctx.click(document.getElementById('toast-action'));
    await wait(80);
    check('撤销操作执行一次', observed.action, 1);
    check('撤销后通知关闭', document.getElementById('toast-root'), null);
    check('撤销关闭时 onOpenChange 收到 false', observed.openChanges.includes(false), true);

    // Step 3: 重新显示通知后点击关闭按钮，检查 onOpenChange 收到 false 且 Toast 消失。
    ctx.click(document.getElementById('toast-show'));
    await wait(80);
    checkTruthy('重新显示后 Toast 已渲染', document.getElementById('toast-root'));
    ctx.click(document.getElementById('toast-close'));
    await wait(120);
    check('关闭按钮触发关闭', observed.openChanges.filter((value) => value === false).length >= 2, true);
    check('关闭后 Toast 内容移除', document.getElementById('toast-root'), null);
  },
};
