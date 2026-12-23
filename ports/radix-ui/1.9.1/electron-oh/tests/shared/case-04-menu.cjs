'use strict';

// CASE-04 通过下拉菜单、右键菜单和菜单栏完成命令选择、复选与单选，并用方向键在菜单项间移动。
const DropdownMenu = require('library-under-test').DropdownMenu;
const ContextMenu = require('library-under-test').ContextMenu;
const Menubar = require('library-under-test').Menubar;

module.exports = {
  id: 'CASE-04',
  description:
    '用户在文件管理器里用下拉菜单重命名文件、切换复选项和单选项，用右键菜单复制，并在菜单栏里新建文件。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document, window } = ctx;
    const observed = { rename: 0, duplicate: 0, copy: 0, created: 0 };

    function DropdownDemo() {
      const [checked, setChecked] = React.useState(false);
      const [radio, setRadio] = React.useState('a');
      return h(
        DropdownMenu.Root,
        null,
        h(DropdownMenu.Trigger, { id: 'dm-trigger' }, 'Actions'),
        h(
          DropdownMenu.Portal,
          null,
          h(
            DropdownMenu.Content,
            { id: 'dm-content' },
            h(DropdownMenu.Item, { id: 'dm-rename', onSelect: () => { observed.rename += 1; } }, 'Rename'),
            h(DropdownMenu.Item, { id: 'dm-duplicate', onSelect: () => { observed.duplicate += 1; } }, 'Duplicate'),
            h(
              DropdownMenu.CheckboxItem,
              { id: 'dm-check', checked, onCheckedChange: setChecked },
              'Show hidden',
            ),
            h(
              DropdownMenu.RadioGroup,
              { value: radio, onValueChange: setRadio },
              h(DropdownMenu.RadioItem, { id: 'dm-radio-a', value: 'a' }, 'Sort by name'),
              h(DropdownMenu.RadioItem, { id: 'dm-radio-b', value: 'b' }, 'Sort by date'),
            ),
            h(DropdownMenu.Arrow),
          ),
        ),
      );
    }

    // Step 1: 聚焦触发器并打开下拉菜单，检查菜单内容、浮层容器、箭头与初始焦点。
    await ctx.mount(h(DropdownDemo));
    const dmTrigger = document.getElementById('dm-trigger');
    dmTrigger.focus();
    ctx.click(dmTrigger);
    await wait(40);
    const dmContent = document.getElementById('dm-content');
    checkTruthy('下拉菜单内容已渲染', dmContent);
    check('下拉菜单角色为 menu', dmContent.getAttribute('role'), 'menu');
    check('下拉菜单位于 Popper 容器内', dmContent.closest('[data-radix-popper-content-wrapper]') !== null, true);
    check('下拉菜单箭头已渲染', dmContent.querySelector('svg') !== null, true);
    check('下拉菜单第一项是 Rename', document.getElementById('dm-rename').textContent, 'Rename');

    // Step 2: 用 ArrowDown 在菜单项间移动，检查漫游焦点从第一项移到第二项。
    const activeBefore = document.activeElement;
    check('初始焦点在菜单容器或第一项', activeBefore === dmContent || activeBefore.id === 'dm-rename', true);
    ctx.key(document.activeElement, 'ArrowDown');
    await wait(20);
    check('第一次 ArrowDown 后焦点移到第一项', document.activeElement.id, 'dm-rename');
    ctx.key(document.activeElement, 'ArrowDown');
    await wait(20);
    check('第二次 ArrowDown 后焦点仍在菜单内', dmContent.contains(document.activeElement), true);
    check('第二次 ArrowDown 后焦点移到第二项', document.activeElement.id, 'dm-duplicate');

    // Step 3: 点击 Rename 选择命令，检查回调执行且菜单关闭。
    ctx.click(document.getElementById('dm-rename'));
    await wait(40);
    check('Rename 的 onSelect 执行一次', observed.rename, 1);
    check('选择命令后下拉菜单关闭', document.getElementById('dm-content'), null);

    // Step 4: 重新打开后切换复选项和单选项，检查 aria-checked 变化且菜单保持打开。
    ctx.click(dmTrigger);
    await wait(40);
    const checkItem = document.getElementById('dm-check');
    check('复选项初始 aria-checked', checkItem.getAttribute('aria-checked'), 'false');
    ctx.click(checkItem);
    await wait(40);
    check('复选项点击后菜单关闭', document.getElementById('dm-content'), null);
    ctx.click(dmTrigger);
    await wait(40);
    check('重新打开后复选项 aria-checked', document.getElementById('dm-check').getAttribute('aria-checked'), 'true');
    ctx.click(document.getElementById('dm-radio-b'));
    await wait(40);
    check('单选项点击后菜单关闭', document.getElementById('dm-content'), null);
    ctx.click(dmTrigger);
    await wait(40);
    check('重新打开后单选项 B aria-checked', document.getElementById('dm-radio-b').getAttribute('aria-checked'), 'true');
    check('重新打开后单选项 A aria-checked', document.getElementById('dm-radio-a').getAttribute('aria-checked'), 'false');
    ctx.act(() => {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await wait(40);
    check('Escape 后下拉菜单关闭', document.getElementById('dm-content'), null);

    // Step 5: 右键打开上下文菜单并选择 Copy，检查右键路径的渲染与选择回调。
    ctx.unmount();
    function ContextDemo() {
      return h(
        ContextMenu.Root,
        null,
        h(ContextMenu.Trigger, { id: 'cm-trigger' }, 'Right click here'),
        h(
          ContextMenu.Portal,
          null,
          h(
            ContextMenu.Content,
            { id: 'cm-content' },
            h(ContextMenu.Item, { id: 'cm-copy', onSelect: () => { observed.copy += 1; } }, 'Copy'),
            h(ContextMenu.Arrow),
          ),
        ),
      );
    }
    await ctx.mount(h(ContextDemo));
    ctx.mouse(document.getElementById('cm-trigger'), 'contextmenu', { clientX: 12, clientY: 18 });
    await wait(40);
    const cmContent = document.getElementById('cm-content');
    checkTruthy('上下文菜单内容已渲染', cmContent);
    check('上下文菜单角色为 menu', cmContent.getAttribute('role'), 'menu');
    check('上下文菜单包含 Copy', document.getElementById('cm-copy').textContent, 'Copy');
    ctx.click(document.getElementById('cm-copy'));
    await wait(40);
    check('Copy 的 onSelect 执行一次', observed.copy, 1);
    check('选择后上下文菜单关闭', document.getElementById('cm-content'), null);

    // Step 6: 打开菜单栏的 File 菜单并新建文件，检查菜单栏路径与回调。
    ctx.unmount();
    function MenubarDemo() {
      return h(
        Menubar.Root,
        null,
        h(
          Menubar.Menu,
          { value: 'file' },
          h(Menubar.Trigger, { id: 'mb-file' }, 'File'),
          h(
            Menubar.Portal,
            null,
            h(
              Menubar.Content,
              { id: 'mb-file-content' },
              h(Menubar.Item, { id: 'mb-new', onSelect: () => { observed.created += 1; } }, 'New'),
              h(Menubar.Arrow),
            ),
          ),
        ),
        h(
          Menubar.Menu,
          { value: 'edit' },
          h(Menubar.Trigger, { id: 'mb-edit' }, 'Edit'),
          h(
            Menubar.Portal,
            null,
            h(Menubar.Content, { id: 'mb-edit-content' }, h(Menubar.Item, null, 'Undo')),
          ),
        ),
      );
    }
    await ctx.mount(h(MenubarDemo));
    const fileTrigger = document.getElementById('mb-file');
    fileTrigger.focus();
    ctx.pointer(fileTrigger, 'pointerdown');
    await wait(40);
    check('File 菜单打开后 data-state', fileTrigger.getAttribute('data-state'), 'open');
    checkTruthy('File 菜单内容已渲染', document.getElementById('mb-file-content'));
    ctx.click(document.getElementById('mb-new'));
    await wait(40);
    check('New 的 onSelect 执行一次', observed.created, 1);
  },
};
