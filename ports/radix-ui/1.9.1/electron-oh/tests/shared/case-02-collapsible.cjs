'use strict';

// CASE-02 打开/关闭手风琴与可折叠面板，内容在打开时出现、关闭时卸载，并把浮层通过 Portal 挂到页面根节点。
const Accordion = require('library-under-test').Accordion;
const Collapsible = require('library-under-test').Collapsible;
const { Portal } = require('library-under-test').Portal;

module.exports = {
  id: 'CASE-02',
  description:
    '用户在设置页展开手风琴条目和可折叠面板查看内容，收起后内容从页面移除，同时确认浮层被 Portal 挂到页面根节点并可移除。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document } = ctx;

    function Demo() {
      const [showPortal, setShowPortal] = React.useState(true);
      return h(
        'div',
        { id: 'app' },
        h(
          Accordion.Root,
          { type: 'single', collapsible: true, defaultValue: 'intro' },
          h(
            Accordion.Item,
            { value: 'intro' },
            h(Accordion.Header, null, h(Accordion.Trigger, { id: 'acc-intro' }, 'Introduction')),
            h(Accordion.Content, { id: 'acc-intro-body' }, 'Introduction body'),
          ),
          h(
            Accordion.Item,
            { value: 'advanced' },
            h(Accordion.Header, null, h(Accordion.Trigger, { id: 'acc-adv' }, 'Advanced')),
            h(Accordion.Content, { id: 'acc-adv-body' }, 'Advanced body'),
          ),
        ),
        h(
          Collapsible.Root,
          { id: 'collapsible' },
          h(Collapsible.Trigger, { id: 'collapsible-trigger' }, 'Details'),
          h(Collapsible.Content, { id: 'collapsible-content' }, 'Collapsible body'),
        ),
        h('button', { id: 'portal-toggle', onClick: () => setShowPortal((value) => !value) }, 'toggle portal'),
        showPortal
          ? h(Portal, null, h('div', { id: 'portal-child' }, 'portaled'))
          : null,
      );
    }

    // Step 1: 挂载默认展开第一项的手风琴、收起状态的可折叠面板和 Portal，检查初始打开状态与内容挂载位置。
    await ctx.mount(h(Demo));
    const introTrigger = document.getElementById('acc-intro');
    const advTrigger = document.getElementById('acc-adv');
    check('手风琴第一项初始 aria-expanded', introTrigger.getAttribute('aria-expanded'), 'true');
    check('手风琴第一项初始 data-state', introTrigger.getAttribute('data-state'), 'open');
    check('手风琴第一项内容可见', document.getElementById('acc-intro-body')?.textContent, 'Introduction body');
    check('手风琴第二项初始 aria-expanded', advTrigger.getAttribute('aria-expanded'), 'false');
    check('手风琴第二项内容隐藏', document.getElementById('acc-adv-body').hidden, true);
    check('手风琴第二项内容为空', document.getElementById('acc-adv-body').textContent, '');
    check('可折叠面板初始 aria-expanded', document.getElementById('collapsible-trigger').getAttribute('aria-expanded'), 'false');
    check('可折叠内容初始隐藏', document.getElementById('collapsible-content').hidden, true);
    check('可折叠内容初始为空', document.getElementById('collapsible-content').textContent, '');
    const portalChild = document.getElementById('portal-child');
    checkTruthy('Portal 子节点已渲染', portalChild);
    check('Portal 子节点位于页面 body 内', document.body.contains(portalChild), true);
    check('Portal 子节点父级不是用例根节点', portalChild.parentElement === document.getElementById('app'), false);
    check('Portal 子节点不在用例容器内', document.getElementById('app').contains(portalChild), false);

    // Step 2: 点击第一项收手风琴，再点击第二项展开；检查内容卸载与单选手风琴的互斥状态。
    ctx.click(introTrigger);
    await wait(30);
    check('收起后第一项 aria-expanded', introTrigger.getAttribute('aria-expanded'), 'false');
    check('收起后第一项内容隐藏', document.getElementById('acc-intro-body').hidden, true);
    check('收起后第一项内容清空', document.getElementById('acc-intro-body').textContent, '');
    ctx.click(advTrigger);
    await wait(30);
    check('展开第二项 aria-expanded', advTrigger.getAttribute('aria-expanded'), 'true');
    check('第二项内容可见', document.getElementById('acc-adv-body')?.textContent, 'Advanced body');

    // Step 3: 打开再关闭可折叠面板，检查 Presence 在关闭后卸载内容。
    const collapsibleTrigger = document.getElementById('collapsible-trigger');
    ctx.click(collapsibleTrigger);
    await wait(30);
    check('可折叠面板打开后 aria-expanded', collapsibleTrigger.getAttribute('aria-expanded'), 'true');
    check('可折叠内容打开后 hidden 为 false', document.getElementById('collapsible-content').hidden, false);
    check('可折叠内容打开后可见', document.getElementById('collapsible-content')?.textContent, 'Collapsible body');
    ctx.click(collapsibleTrigger);
    await wait(30);
    check('可折叠面板关闭后 aria-expanded', collapsibleTrigger.getAttribute('aria-expanded'), 'false');
    check('可折叠内容关闭后隐藏', document.getElementById('collapsible-content').hidden, true);
    check('可折叠内容关闭后清空', document.getElementById('collapsible-content').textContent, '');

    // Step 4: 移除 Portal 承载的内容，检查 Portal 卸载后节点从 body 消失。
    ctx.click(document.getElementById('portal-toggle'));
    await wait(30);
    check('Portal 移除后子节点消失', document.getElementById('portal-child'), null);
  },
};
