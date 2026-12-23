'use strict';

// CASE-06 在表单里勾选复选框、切换单选组与开关、用键盘调整滑块，并通过标签聚焦输入框。
const Checkbox = require('library-under-test').Checkbox;
const RadioGroup = require('library-under-test').RadioGroup;
const Switch = require('library-under-test').Switch;
const Slider = require('library-under-test').Slider;
const Label = require('library-under-test').Label;

module.exports = {
  id: 'CASE-06',
  description:
    '用户在设置表单里勾选“显示隐藏文件”、切换排序单选组和通知开关、用方向键调节音量滑块，并点击标签聚焦姓名输入框。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document } = ctx;
    const observed = { checked: [], radio: [], switched: [], slider: [] };

    function Demo() {
      const [checked, setChecked] = React.useState(false);
      const [radio, setRadio] = React.useState('name');
      const [switched, setSwitched] = React.useState(false);
      const [slider, setSlider] = React.useState([20]);
      return h(
        'div',
        { id: 'app' },
        h(
          Checkbox.Root,
          {
            id: 'cb',
            checked,
            onCheckedChange: (value) => {
              observed.checked.push(value);
              setChecked(value === true);
            },
          },
          h(Checkbox.Indicator, { id: 'cb-indicator' }, 'checked'),
        ),
        h(
          RadioGroup.Root,
          { id: 'rg', value: radio, onValueChange: (value) => { observed.radio.push(value); setRadio(value); } },
          h(RadioGroup.Item, { id: 'rg-name', value: 'name' }, h(RadioGroup.Indicator, { id: 'rg-name-indicator' }, 'dot')),
          h(RadioGroup.Item, { id: 'rg-date', value: 'date' }, h(RadioGroup.Indicator, { id: 'rg-date-indicator' }, 'dot')),
        ),
        h(
          Switch.Root,
          {
            id: 'sw',
            checked: switched,
            onCheckedChange: (value) => {
              observed.switched.push(value);
              setSwitched(value);
            },
          },
          h(Switch.Thumb, { id: 'sw-thumb' }),
        ),
        h(
          Slider.Root,
          {
            id: 'slider',
            value: slider,
            onValueChange: (value) => {
              observed.slider.push(value.join(','));
              setSlider(value);
            },
            max: 100,
            step: 1,
          },
          h(Slider.Track, { id: 'slider-track' }, h(Slider.Range, { id: 'slider-range' })),
          h(Slider.Thumb, { id: 'slider-thumb', 'aria-label': 'Volume' }),
        ),
        h(Label.Root, { id: 'name-label', htmlFor: 'name-input' }, 'Name'),
        h('input', { id: 'name-input', defaultValue: 'Ada' }),
      );
    }

    // Step 1: 点击复选框，检查 aria-checked/data-state 与指示器随受控状态变化。
    await ctx.mount(h(Demo));
    const checkbox = document.getElementById('cb');
    check('复选框初始 aria-checked', checkbox.getAttribute('aria-checked'), 'false');
    check('复选框初始 data-state', checkbox.getAttribute('data-state'), 'unchecked');
    check('复选框指示器初始不存在', document.getElementById('cb-indicator'), null);
    ctx.click(checkbox);
    await wait(20);
    check('复选框点击后 aria-checked', checkbox.getAttribute('aria-checked'), 'true');
    check('复选框点击后 data-state', checkbox.getAttribute('data-state'), 'checked');
    check('复选框 onCheckedChange 收到 true', observed.checked, [true]);
    checkTruthy('复选框指示器已渲染', document.getElementById('cb-indicator'));

    // Step 2: 点击单选组第二项，检查选中状态迁移。
    check('单选组第一项初始 aria-checked', document.getElementById('rg-name').getAttribute('aria-checked'), 'true');
    check('单选组第二项初始 aria-checked', document.getElementById('rg-date').getAttribute('aria-checked'), 'false');
    ctx.click(document.getElementById('rg-date'));
    await wait(20);
    check('单选组第二项点击后 aria-checked', document.getElementById('rg-date').getAttribute('aria-checked'), 'true');
    check('单选组第一项点击后 aria-checked', document.getElementById('rg-name').getAttribute('aria-checked'), 'false');
    check('单选组 onValueChange 收到 date', observed.radio, ['date']);

    // Step 3: 点击开关，检查 aria-checked 与滑块受控回调。
    const switchNode = document.getElementById('sw');
    check('开关初始 aria-checked', switchNode.getAttribute('aria-checked'), 'false');
    ctx.click(switchNode);
    await wait(20);
    check('开关点击后 aria-checked', switchNode.getAttribute('aria-checked'), 'true');
    check('开关 onCheckedChange 收到 true', observed.switched, [true]);

    // Step 4: 聚焦滑块并用方向键/Home/End 调整，检查 aria-valuenow 变化。
    const thumb = document.getElementById('slider-thumb');
    check('滑块初始 aria-valuenow', thumb.getAttribute('aria-valuenow'), '20');
    thumb.focus();
    ctx.key(thumb, 'ArrowRight');
    await wait(20);
    check('ArrowRight 后 aria-valuenow', thumb.getAttribute('aria-valuenow'), '21');
    ctx.key(thumb, 'Home');
    await wait(20);
    check('Home 后 aria-valuenow', thumb.getAttribute('aria-valuenow'), '0');
    ctx.key(thumb, 'End');
    await wait(20);
    check('End 后 aria-valuenow', thumb.getAttribute('aria-valuenow'), '100');
    check('滑块 onValueChange 记录 3 次', observed.slider.length, 3);

    // Step 5: 检查标签通过 for/control/labels 与输入框关联，并确认关联输入框可被聚焦。
    const label = document.getElementById('name-label');
    const input = document.getElementById('name-input');
    check('标签 htmlFor 指向输入框', label.getAttribute('for'), 'name-input');
    check('标签 control 指向输入框', label.control === input, true);
    check('输入框 labels 包含该标签', input.labels.length === 1 && input.labels[0] === label, true);
    ctx.act(() => {
      input.focus();
    });
    check('关联输入框获得焦点', document.activeElement === input, true);
  },
};
