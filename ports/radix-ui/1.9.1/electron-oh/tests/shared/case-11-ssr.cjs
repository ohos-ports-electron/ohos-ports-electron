'use strict';

// CASE-11 在 Node 服务端把整页组件渲染成 HTML 字符串，核对首屏状态/ARIA/文本，并验证 useId 在服务端与客户端首次渲染一致。
const React = require('react');
const { renderToString } = require('react-dom/server');
const { hydrateRoot } = require('react-dom/client');
const { DirectionProvider } = require('library-under-test').Direction;
const { useId } = ({useId: require('react').useId});
const Accordion = require('library-under-test').Accordion;
const Tabs = require('library-under-test').Tabs;
const Checkbox = require('library-under-test').Checkbox;
const Progress = require('library-under-test').Progress;
const Separator = require('library-under-test').Separator;
const Avatar = require('library-under-test').Avatar;
const Label = require('library-under-test').Label;
const Tooltip = require('library-under-test').Tooltip;
const Dialog = require('library-under-test').Dialog;
const DropdownMenu = require('library-under-test').DropdownMenu;
const Select = require('library-under-test').Select;
const Form = require('library-under-test').Form;

const h = React.createElement;

module.exports = {
  id: 'CASE-11',
  description:
    '服务端把带手风琴、标签页、复选框、进度、头像、表单和多种浮层触发器的页面渲染成 HTML，浏览器水合时标识保持一致。',
  async run(ctx) {
    const { check, checkIncludes, checkTruthy, act, document, window } = ctx;

    function IdProbe() {
      return h('span', { 'data-probe': '' }, useId());
    }

    function Page() {
      return h(
        DirectionProvider,
        { dir: 'rtl' },
        h(
          'main',
          { id: 'ssr-page', dir: 'rtl' },
          h(
            Accordion.Root,
            { type: 'single', collapsible: true, defaultValue: 'intro' },
            h(
              Accordion.Item,
              { value: 'intro' },
              h(Accordion.Header, null, h(Accordion.Trigger, { id: 'ssr-accordion-trigger' }, 'Introduction')),
              h(Accordion.Content, { id: 'ssr-accordion-content' }, 'Introduction body'),
            ),
          ),
          h(
            Tabs.Root,
            { defaultValue: 'details' },
            h(Tabs.List, null, h(Tabs.Trigger, { id: 'ssr-tab-details', value: 'details' }, 'Details')),
            h(Tabs.Content, { id: 'ssr-tab-panel', value: 'details' }, 'Details panel'),
          ),
          h(Checkbox.Root, { id: 'ssr-checkbox', checked: true, onCheckedChange: () => {} }),
          h(Progress.Root, { id: 'ssr-progress', value: 42, max: 100 }),
          h(Separator.Root, { id: 'ssr-separator', orientation: 'vertical' }),
          h(
            Avatar.Root,
            { id: 'ssr-avatar' },
            h(Avatar.Image, { src: 'avatar.png', alt: 'Ada' }),
            h(Avatar.Fallback, { id: 'ssr-avatar-fallback' }, 'AD'),
          ),
          h(Label.Root, { htmlFor: 'ssr-name' }, 'Name'),
          h('input', { id: 'ssr-name', name: 'name' }),
          h(
            Tooltip.Provider,
            null,
            h(Tooltip.Root, null, h(Tooltip.Trigger, { id: 'ssr-tooltip-trigger' }, 'Info')),
          ),
          h(
            Dialog.Root,
            null,
            h(Dialog.Trigger, { id: 'ssr-dialog-trigger' }, 'Edit'),
            h(Dialog.Portal, null, h(Dialog.Content, { id: 'ssr-dialog-content' }, h(Dialog.Title, null, 'Edit'))),
          ),
          h(
            DropdownMenu.Root,
            null,
            h(DropdownMenu.Trigger, { id: 'ssr-menu-trigger' }, 'Actions'),
          ),
          h(
            Select.Root,
            null,
            h(
              Select.Trigger,
              { id: 'ssr-select-trigger', 'aria-label': 'Fruit' },
              h(Select.Value, { placeholder: 'Pick a fruit' }),
            ),
          ),
          h(
            Form.Root,
            null,
            h(
              Form.Field,
              { name: 'email' },
              h(Form.Label, { id: 'ssr-form-label' }, 'Email'),
              h(Form.Control, { asChild: true }, h('input', { id: 'ssr-email', type: 'email', required: true })),
            ),
          ),
          h(IdProbe),
        ),
      );
    }

    // Step 1: 在服务端渲染整页，检查首屏 HTML 的关键状态、ARIA 与文案。
    const html = renderToString(h(Page));
    checkIncludes('SSR 输出包含页面根节点', html, 'id="ssr-page"');
    checkIncludes('SSR 方向为 rtl', html, 'dir="rtl"');
    checkIncludes('SSR 手风琴首项展开', html, 'aria-expanded="true"');
    checkIncludes('SSR 手风琴内容', html, 'Introduction body');
    checkIncludes('SSR 标签页选中明细', html, 'aria-selected="true"');
    checkIncludes('SSR 标签页内容', html, 'Details panel');
    checkIncludes('SSR 复选框选中', html, 'aria-checked="true"');
    checkIncludes('SSR 进度值', html, 'aria-valuenow="42"');
    checkIncludes('SSR 分隔线角色', html, 'role="separator"');
    checkIncludes('SSR 头像 fallback', html, 'AD');
    checkIncludes('SSR 表单标签', html, 'for=');
    checkIncludes('SSR 邮箱输入框', html, 'name="email"');
    checkIncludes('SSR 对话框触发器', html, 'aria-haspopup="dialog"');
    checkIncludes('SSR 菜单触发器', html, 'aria-haspopup="menu"');
    checkIncludes('SSR 选择器触发器', html, 'role="combobox"');
    checkIncludes('SSR 选择器占位文案', html, 'Pick a fruit');
    check('SSR 输出不包含对话框内容（Portal 不参与首屏）', html.includes('id="ssr-dialog-content"'), false);

    // Step 2: 连续两次服务端渲染，检查 useId 生成的标识稳定且非空。
    const htmlAgain = renderToString(h(Page));
    const probe = /<span data-probe=""[^>]*>([^<]+)<\/span>/;
    const firstId = (html.match(/data-probe=""[^>]*>([^<]+)</) || [])[1];
    const secondId = (htmlAgain.match(probe) || [])[1];
    checkTruthy('SSR 生成了 useId 标识', firstId);
    check('两次 SSR 的 useId 一致', secondId, firstId);

    // Step 3: 在客户端水合服务端 HTML，检查首次客户端渲染沿用同一标识。
    const container = document.createElement('div');
    document.body.appendChild(container);
    container.innerHTML = renderToString(h(IdProbe));
    const serverId = container.textContent;
    checkTruthy('水合前服务端标识非空', serverId);
    let root;
    await act(async () => {
      root = hydrateRoot(container, h(IdProbe));
    });
    const clientId = container.textContent;
    check('客户端首次渲染标识与服务端一致', clientId, serverId);
    await act(async () => {
      root.unmount();
    });
    container.remove();
  },
};
