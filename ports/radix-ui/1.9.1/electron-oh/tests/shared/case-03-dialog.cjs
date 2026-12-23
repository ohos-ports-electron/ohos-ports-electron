'use strict';

// CASE-03 打开模态对话框编辑资料：焦点进入对话框、Escape/遮罩关闭后焦点回到触发器；警告对话框取消不提交、确认才执行动作。
const Dialog = require('library-under-test').Dialog;
const AlertDialog = require('library-under-test').AlertDialog;

module.exports = {
  id: 'CASE-03',
  description:
    '用户在资料页打开模态对话框修改姓名，用 Escape 或点击遮罩关闭后焦点回到打开按钮；在警告对话框里取消不执行删除，确认后才执行。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document, window } = ctx;
    const observed = { action: 0 };

    function Demo() {
      const [open, setOpen] = React.useState(false);
      const [alertOpen, setAlertOpen] = React.useState(false);
      return h(
        'div',
        { id: 'app' },
        h(
          Dialog.Root,
          { open, onOpenChange: setOpen },
          h(Dialog.Trigger, { id: 'dialog-trigger' }, 'Edit profile'),
          h(
            Dialog.Portal,
            null,
            h(Dialog.Overlay, { id: 'dialog-overlay' }),
            h(
              Dialog.Content,
              { id: 'dialog-content' },
              h(Dialog.Title, { id: 'dialog-title' }, 'Edit profile'),
              h(Dialog.Description, { id: 'dialog-description' }, 'Change your display name'),
              h('input', { id: 'dialog-input', defaultValue: 'Ada' }),
              h(Dialog.Close, { id: 'dialog-close' }, 'Cancel'),
            ),
          ),
        ),
        h(
          AlertDialog.Root,
          { open: alertOpen, onOpenChange: setAlertOpen },
          h(AlertDialog.Trigger, { id: 'alert-trigger' }, 'Delete'),
          h(
            AlertDialog.Portal,
            null,
            h(AlertDialog.Overlay, null),
            h(
              AlertDialog.Content,
              { id: 'alert-content' },
              h(AlertDialog.Title, { id: 'alert-title' }, 'Delete item?'),
              h(AlertDialog.Description, { id: 'alert-description' }, 'This cannot be undone'),
              h(AlertDialog.Cancel, { id: 'alert-cancel' }, 'Cancel'),
              h(AlertDialog.Action, { id: 'alert-action', onClick: () => { observed.action += 1; } }, 'Delete'),
            ),
          ),
        ),
      );
    }

    // Step 1: 聚焦触发器后打开 Dialog，检查 Portal 挂载、ARIA 关联、初始焦点与焦点守卫。
    await ctx.mount(h(Demo));
    const dialogTrigger = document.getElementById('dialog-trigger');
    dialogTrigger.focus();
    ctx.click(dialogTrigger);
    await wait(30);
    const content = document.getElementById('dialog-content');
    checkTruthy('Dialog 内容已渲染', content);
    check('Dialog 内容位于页面 body 内', document.body.contains(content), true);
    check('Dialog 角色为 dialog', content.getAttribute('role'), 'dialog');
    const appNode = document.getElementById('app');
    check('Dialog 打开时页面其他内容被 inert 或 aria-hidden 抑制', appNode.closest('[inert],[aria-hidden=true]') !== null, true);
    check('Dialog aria-labelledby 指向标题', content.getAttribute('aria-labelledby'), 'dialog-title');
    check('Dialog aria-describedby 指向描述', content.getAttribute('aria-describedby'), 'dialog-description');
    check('Dialog 触发器 aria-expanded', dialogTrigger.getAttribute('aria-expanded'), 'true');
    check('初始焦点在对话框内部', content.contains(document.activeElement), true);
    check('焦点守卫数量不少于 2', document.querySelectorAll('[data-radix-focus-guard]').length >= 2, true);

    // Step 2: 点击关闭按钮，检查对话框卸载且焦点回到触发器。
    ctx.click(document.getElementById('dialog-close'));
    await wait(40);
    check('关闭后 Dialog 内容移除', document.getElementById('dialog-content'), null);
    check('关闭后触发器 aria-expanded', dialogTrigger.getAttribute('aria-expanded'), 'false');
    check('关闭后焦点回到触发器', document.activeElement === dialogTrigger, true);

    // Step 3: 重新打开后用 Escape 关闭，检查 DismissableLayer 的键盘关闭路径。
    ctx.click(dialogTrigger);
    await wait(30);
    checkTruthy('Escape 前 Dialog 已打开', document.getElementById('dialog-content'));
    ctx.act(() => {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await wait(40);
    check('Escape 后 Dialog 内容移除', document.getElementById('dialog-content'), null);
    check('Escape 后焦点回到触发器', document.activeElement === dialogTrigger, true);

    // Step 4: 重新打开后点击遮罩外部，检查 DismissableLayer 的指针关闭路径。
    ctx.click(dialogTrigger);
    await wait(30);
    checkTruthy('外部点击前 Dialog 已打开', document.getElementById('dialog-content'));
    ctx.click(document.body);
    await wait(60);
    check('外部点击后 Dialog 内容移除', document.getElementById('dialog-content'), null);

    // Step 5: 打开 AlertDialog 并点击取消，检查取消不执行动作且对话框关闭。
    const alertTrigger = document.getElementById('alert-trigger');
    alertTrigger.focus();
    ctx.click(alertTrigger);
    await wait(30);
    const alertContent = document.getElementById('alert-content');
    checkTruthy('AlertDialog 内容已渲染', alertContent);
    check('AlertDialog 角色为 alertdialog', alertContent.getAttribute('role'), 'alertdialog');
    check('AlertDialog 标题关联', alertContent.getAttribute('aria-labelledby'), 'alert-title');
    check('AlertDialog 描述关联', alertContent.getAttribute('aria-describedby'), 'alert-description');
    ctx.click(document.getElementById('alert-cancel'));
    await wait(40);
    check('取消后 AlertDialog 关闭', document.getElementById('alert-content'), null);
    check('取消后未执行动作', observed.action, 0);

    // Step 6: 重新打开 AlertDialog 并点击确认，检查动作执行且对话框关闭。
    ctx.click(alertTrigger);
    await wait(30);
    ctx.click(document.getElementById('alert-action'));
    await wait(40);
    check('确认后动作执行一次', observed.action, 1);
    check('确认后 AlertDialog 关闭', document.getElementById('alert-content'), null);
  },
};
