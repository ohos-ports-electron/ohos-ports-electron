'use strict';

// CASE-05 悬停查看工具提示和悬停卡片、点击打开弹出框，并确认浮层内容定位、ARIA 关联和关闭行为。
const Tooltip = require('library-under-test').Tooltip;
const HoverCard = require('library-under-test').HoverCard;
const Popover = require('library-under-test').Popover;

module.exports = {
  id: 'CASE-05',
  description:
    '用户在成员列表里悬停查看操作提示与成员卡片，点击按钮打开筛选弹出框，按 Escape 或点击外部关闭浮层。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document, window } = ctx;

    function Demo() {
      return h(
        'div',
        { id: 'app' },
        h(
          Tooltip.Provider,
          { delayDuration: 0, skipDelayDuration: 0 },
          h(
            Tooltip.Root,
            null,
            h(Tooltip.Trigger, { id: 'tip-trigger' }, 'More info'),
            h(
              Tooltip.Portal,
              null,
              h(
                Tooltip.Content,
                { id: 'tip-content' },
                'Opens the details panel',
                h(Tooltip.Arrow),
              ),
            ),
          ),
        ),
        h(
          HoverCard.Root,
          { openDelay: 0, closeDelay: 0 },
          h(HoverCard.Trigger, { asChild: true }, h('a', { id: 'hc-trigger', href: '#profile' }, 'Ada Lovelace')),
          h(
            HoverCard.Portal,
            null,
            h(
              HoverCard.Content,
              { id: 'hc-content' },
              'Mathematician and writer',
              h(HoverCard.Arrow),
            ),
          ),
        ),
        h(
          Popover.Root,
          null,
          h(Popover.Trigger, { id: 'pop-trigger' }, 'Filters'),
          h(
            Popover.Portal,
            null,
            h(
              Popover.Content,
              { id: 'pop-content' },
              h('span', null, 'Only active members'),
              h(Popover.Arrow),
            ),
          ),
        ),
      );
    }

    // Step 1: 悬停工具提示触发器，检查 tooltip 内容、ARIA 关联与箭头。
    await ctx.mount(h(Demo));
    const tipTrigger = document.getElementById('tip-trigger');
    ctx.pointer(tipTrigger, 'pointermove');
    ctx.pointer(tipTrigger, 'pointerenter');
    ctx.mouse(tipTrigger, 'mouseover');
    await wait(80);
    const tipContent = document.getElementById('tip-content');
    checkTruthy('Tooltip 内容已渲染', tipContent);
    check('Tooltip 角色为 tooltip', tipContent.getAttribute('role'), 'tooltip');
    check('Tooltip 文案', tipContent.textContent.startsWith('Opens the details panel'), true);
    check('Tooltip 触发器 aria-describedby 指向内容', tipTrigger.getAttribute('aria-describedby'), 'tip-content');
    check('Tooltip 箭头已渲染', tipContent.querySelector('svg') !== null, true);

    // Step 2: 移出工具提示触发器，检查浮层关闭。
    ctx.pointer(tipTrigger, 'pointerdown');
    ctx.pointer(tipTrigger, 'pointerup');
    await wait(700);
    check('移出后 Tooltip 内容移除', document.getElementById('tip-content'), null);

    // Step 3: 悬停成员链接，检查 HoverCard 内容、角色与箭头。
    const hcTrigger = document.getElementById('hc-trigger');
    ctx.pointer(hcTrigger, 'pointerover', { relatedTarget: document.body });
    ctx.pointer(hcTrigger, 'pointerenter');
    ctx.mouse(hcTrigger, 'mouseover');
    ctx.act(() => {
      hcTrigger.focus();
    });
    await wait(120);
    const hcContent = document.getElementById('hc-content');
    checkTruthy('HoverCard 内容已渲染', hcContent);
    check('HoverCard 打开状态', hcContent.getAttribute('data-state'), 'open');
    check('HoverCard 文案', hcContent.textContent.startsWith('Mathematician and writer'), true);
    check('HoverCard 位于 Popper 容器内', hcContent.closest('[data-radix-popper-content-wrapper]') !== null, true);
    check('HoverCard 箭头已渲染', hcContent.querySelector('svg') !== null, true);

    // Step 4: 点击弹出框触发器，检查打开状态、内容与定位容器。
    const popTrigger = document.getElementById('pop-trigger');
    popTrigger.focus();
    ctx.click(popTrigger);
    await wait(60);
    const popContent = document.getElementById('pop-content');
    checkTruthy('Popover 内容已渲染', popContent);
    check('Popover 角色为 dialog', popContent.getAttribute('role'), 'dialog');
    check('Popover 打开后 aria-expanded', popTrigger.getAttribute('aria-expanded'), 'true');
    check('Popover 位于 Popper 容器内', popContent.closest('[data-radix-popper-content-wrapper]') !== null, true);
    check('Popover 箭头已渲染', popContent.querySelector('svg') !== null, true);

    // Step 5: 用 Escape 关闭弹出框，检查关闭路径。
    ctx.act(() => {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await wait(60);
    check('Escape 后 Popover 关闭', document.getElementById('pop-content'), null);

    // Step 6: 重新打开后点击外部关闭，检查指针关闭路径。
    ctx.click(popTrigger);
    await wait(60);
    checkTruthy('重新打开后 Popover 内容存在', document.getElementById('pop-content'));
    ctx.click(document.body);
    await wait(80);
    check('点击外部后 Popover 关闭', document.getElementById('pop-content'), null);
  },
};
