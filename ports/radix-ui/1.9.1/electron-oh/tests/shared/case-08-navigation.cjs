'use strict';

// CASE-08 用下拉选择器选值、切换标签页、打开导航菜单，并用工具栏、切换按钮和切换按钮组操作。
const Select = require('library-under-test').Select;
const Tabs = require('library-under-test').Tabs;
const NavigationMenu = require('library-under-test').NavigationMenu;
const Toolbar = require('library-under-test').Toolbar;
const Toggle = require('library-under-test').Toggle;
const ToggleGroup = require('library-under-test').ToggleGroup;

module.exports = {
  id: 'CASE-08',
  description:
    '用户在报表页选择排序方式、切换概览/明细标签页、打开产品导航菜单，并用工具栏按钮和切换按钮组调整视图。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document } = ctx;
    const observed = { sort: [], tab: [], toolbar: [], toggle: [], group: [] };

    function Demo() {
      const [sort, setSort] = React.useState('apple');
      const [tab, setTab] = React.useState('overview');
      const [pressed, setPressed] = React.useState(false);
      const [group, setGroup] = React.useState('grid');
      return h(
        'div',
        { id: 'app' },
        h(
          Select.Root,
          {
            value: sort,
            onValueChange: (value) => {
              observed.sort.push(value);
              setSort(value);
            },
          },
          h(
            Select.Trigger,
            { id: 'select-trigger', 'aria-label': 'Fruit' },
            h(Select.Value, { placeholder: 'Pick a fruit' }),
            h(Select.Icon, null, 'v'),
          ),
          h(
            Select.Portal,
            null,
            h(
              Select.Content,
              { id: 'select-content' },
              h(
                Select.Viewport,
                null,
                h(Select.Item, { id: 'select-banana', value: 'banana' }, h(Select.ItemText, null, 'Banana'), h(Select.ItemIndicator, null, '*')),
                h(Select.Item, { id: 'select-cherry', value: 'cherry' }, h(Select.ItemText, null, 'Cherry')),
                h(Select.Separator),
              ),
            ),
          ),
        ),
        h(
          Tabs.Root,
          {
            id: 'tabs',
            value: tab,
            onValueChange: (value) => {
              observed.tab.push(value);
              setTab(value);
            },
          },
          h(
            Tabs.List,
            { id: 'tabs-list' },
            h(Tabs.Trigger, { id: 'tab-overview', value: 'overview' }, 'Overview'),
            h(Tabs.Trigger, { id: 'tab-details', value: 'details' }, 'Details'),
          ),
          h(Tabs.Content, { id: 'tab-content-overview', value: 'overview' }, 'Overview panel'),
          h(Tabs.Content, { id: 'tab-content-details', value: 'details' }, 'Details panel'),
        ),
        h(
          NavigationMenu.Root,
          null,
          h(
            NavigationMenu.List,
            null,
            h(
              NavigationMenu.Item,
              null,
              h(NavigationMenu.Trigger, { id: 'nav-trigger' }, 'Products'),
              h(NavigationMenu.Content, { id: 'nav-content' }, 'Product list'),
            ),
            h(NavigationMenu.Item, null, h(NavigationMenu.Link, { href: '#docs' }, 'Docs')),
          ),
          h(NavigationMenu.Viewport, { id: 'nav-viewport' }),
        ),
        h(
          Toolbar.Root,
          { id: 'toolbar' },
          h(Toolbar.Button, { id: 'toolbar-one' }, 'One'),
          h(Toolbar.Button, { id: 'toolbar-two' }, 'Two'),
          h(Toolbar.Separator),
        ),
        h(Toggle.Root, {
          id: 'toggle',
          pressed,
          onPressedChange: (value) => {
            observed.toggle.push(value);
            setPressed(value);
          },
        }, 'Bold'),
        h(
          ToggleGroup.Root,
          {
            id: 'toggle-group',
            type: 'single',
            value: group,
            onValueChange: (value) => {
              if (value) {
                observed.group.push(value);
                setGroup(value);
              }
            },
          },
          h(ToggleGroup.Item, { id: 'group-grid', value: 'grid' }, 'Grid'),
          h(ToggleGroup.Item, { id: 'group-list', value: 'list' }, 'List'),
        ),
      );
    }

    // Step 1: 打开下拉选择器并选择 Banana，检查列表选项、受控值与触发器显示。
    await ctx.mount(h(Demo));
    const selectTrigger = document.getElementById('select-trigger');
    selectTrigger.focus();
    ctx.pointer(selectTrigger, 'pointerdown');
    ctx.click(selectTrigger);
    await wait(60);
    checkTruthy('Select 列表已打开', document.querySelector('[role="listbox"]'));
    check('Select 选项数量', document.querySelectorAll('[role="option"]').length, 2);
    ctx.click(document.getElementById('select-banana'));
    await wait(80);
    check('Select 受控值变为 banana', observed.sort, ['banana']);
    check('Select 关闭后 aria-expanded', selectTrigger.getAttribute('aria-expanded'), 'false');
    check('Select 触发器显示 Banana', selectTrigger.textContent.includes('Banana'), true);

    // Step 2: 切换标签页，检查 aria-selected 与内容面板。
    const detailsTab = document.getElementById('tab-details');
    check('概览标签初始 aria-selected', document.getElementById('tab-overview').getAttribute('aria-selected'), 'true');
    ctx.mouse(detailsTab, 'mousedown');
    await wait(40);
    check('明细标签点击后 aria-selected', detailsTab.getAttribute('aria-selected'), 'true');
    check('标签回调收到 details（去重）', [...new Set(observed.tab)], ['details']);
    checkTruthy('明细面板已渲染', document.getElementById('tab-content-details'));
    check('明细面板文案', document.getElementById('tab-content-details').textContent, 'Details panel');
    check('概览面板隐藏', document.getElementById('tab-content-overview').hidden, true);
    check('概览面板清空', document.getElementById('tab-content-overview').textContent, '');

    // Step 3: 打开导航菜单，检查内容出现在视口并保持打开状态。
    const navTrigger = document.getElementById('nav-trigger');
    ctx.click(navTrigger);
    await wait(60);
    check('导航菜单触发器 data-state', navTrigger.getAttribute('data-state'), 'open');
    checkTruthy('导航菜单内容已渲染', document.getElementById('nav-content'));
    check('导航菜单内容文案', document.getElementById('nav-content').textContent, 'Product list');
    check('导航菜单视口存在', document.getElementById('nav-viewport') !== null, true);

    // Step 4: 聚焦工具栏第一个按钮并用 ArrowRight 移动，检查漫游焦点。
    const toolbarOne = document.getElementById('toolbar-one');
    toolbarOne.focus();
    ctx.key(toolbarOne, 'ArrowRight');
    await wait(20);
    check('工具栏 ArrowRight 后焦点移到第二项', document.activeElement.id, 'toolbar-two');

    // Step 5: 点击切换按钮与切换按钮组，检查按下状态迁移。
    const toggle = document.getElementById('toggle');
    check('切换按钮初始 aria-pressed', toggle.getAttribute('aria-pressed'), 'false');
    ctx.click(toggle);
    await wait(20);
    check('切换按钮点击后 aria-pressed', toggle.getAttribute('aria-pressed'), 'true');
    check('切换按钮回调收到 true', observed.toggle, [true]);
    check('切换按钮组初始选中 Grid', document.getElementById('group-grid').getAttribute('data-state'), 'on');
    ctx.click(document.getElementById('group-list'));
    await wait(20);
    check('切换按钮组 List 选中', document.getElementById('group-list').getAttribute('data-state'), 'on');
    check('切换按钮组 Grid 取消选中', document.getElementById('group-grid').getAttribute('data-state'), 'off');
    check('切换按钮组回调收到 list', observed.group, ['list']);
  },
};
