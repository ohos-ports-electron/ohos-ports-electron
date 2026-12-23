'use strict';

// CASE-09 在资料卡与仪表盘里展示头像、宽高比容器、分隔线、进度和可自定义滚动区域。
const Avatar = require('library-under-test').Avatar;
const AspectRatio = require('library-under-test').AspectRatio;
const Separator = require('library-under-test').Separator;
const Progress = require('library-under-test').Progress;
const ScrollArea = require('library-under-test').ScrollArea;

module.exports = {
  id: 'CASE-09',
  description:
    '用户在团队资料卡里查看成员头像与缺省头像、按 16:9 展示封面、用分隔线分区、显示上传进度，并在自定义滚动区域浏览长内容。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document } = ctx;

    function Demo() {
      return h(
        'div',
        { id: 'app' },
        h(
          Avatar.Root,
          { id: 'avatar-ok' },
          h(Avatar.Image, { id: 'avatar-ok-image', src: 'avatar.png', alt: 'Ada' }),
          h(Avatar.Fallback, { id: 'avatar-ok-fallback' }, 'AD'),
        ),
        h(
          Avatar.Root,
          { id: 'avatar-error' },
          h(Avatar.Image, { id: 'avatar-error-image', src: 'broken-error.png', alt: 'Missing' }),
          h(Avatar.Fallback, { id: 'avatar-error-fallback' }, 'MI'),
        ),
        h(
          AspectRatio.Root,
          { ratio: 16 / 9, id: 'aspect' },
          h('div', { id: 'aspect-child' }, 'cover'),
        ),
        h(Separator.Root, { orientation: 'vertical', id: 'separator-vertical' }),
        h(Separator.Root, { id: 'separator-horizontal' }),
        h(Progress.Root, { value: 42, max: 100, id: 'progress-partial' }, h(Progress.Indicator, { id: 'progress-partial-indicator' })),
        h(Progress.Root, { value: 100, max: 100, id: 'progress-complete' }, h(Progress.Indicator)),
        h(
          ScrollArea.Root,
          { id: 'scroll-area', type: 'always', style: { width: 120, height: 80 } },
          h(ScrollArea.Viewport, { id: 'scroll-viewport' }, h(ScrollArea.Content, null, 'Long content '.repeat(20))),
          h(ScrollArea.Scrollbar, { orientation: 'vertical', id: 'scrollbar-vertical' }, h(ScrollArea.Thumb, { id: 'thumb-vertical' })),
          h(ScrollArea.Scrollbar, { orientation: 'horizontal', id: 'scrollbar-horizontal' }, h(ScrollArea.Thumb)),
          h(ScrollArea.Corner, { id: 'scroll-corner' }),
        ),
      );
    }

    // Step 1: 检查正常头像渲染图片和 alt，缺省头像在加载失败时显示 fallback。
    await ctx.mount(h(Demo));
    await wait(30);
    const okImage = document.getElementById('avatar-ok-image');
    checkTruthy('正常头像图片已渲染', okImage);
    check('正常头像 alt', okImage.getAttribute('alt'), 'Ada');
    check('正常头像不显示 fallback', document.getElementById('avatar-ok-fallback'), null);
    const errorImage = document.getElementById('avatar-error-image');
    check('加载失败时不渲染图片', errorImage, null);
    check('加载失败时显示 fallback 文案', document.getElementById('avatar-error-fallback')?.textContent, 'MI');

    // Step 2: 检查 16:9 宽高比容器的 padding-bottom 比例与子内容。
    const wrapper = document.querySelector('[data-radix-aspect-ratio-wrapper]');
    checkTruthy('宽高比包装容器已渲染', wrapper);
    check('16:9 的 padding-bottom', wrapper.style.paddingBottom, '56.25%');
    check('宽高比子内容', document.getElementById('aspect-child')?.textContent, 'cover');

    // Step 3: 检查分隔线的角色、方向与进度指示的 ARIA 值。
    check('垂直分隔线角色', document.getElementById('separator-vertical').getAttribute('role'), 'separator');
    check('垂直分隔线 aria-orientation', document.getElementById('separator-vertical').getAttribute('aria-orientation'), 'vertical');
    check('默认分隔线方向', document.getElementById('separator-horizontal').getAttribute('data-orientation'), 'horizontal');
    check('部分进度 aria-valuenow', document.getElementById('progress-partial').getAttribute('aria-valuenow'), '42');
    check('部分进度 aria-valuemax', document.getElementById('progress-partial').getAttribute('aria-valuemax'), '100');
    check('部分进度 data-state', document.getElementById('progress-partial').getAttribute('data-state'), 'loading');
    check('完成进度 aria-valuenow', document.getElementById('progress-complete').getAttribute('aria-valuenow'), '100');
    check('完成进度 data-state', document.getElementById('progress-complete').getAttribute('data-state'), 'complete');

    // Step 4: 检查滚动区域视口、双向滚动条与角落。
    checkTruthy('滚动区域视口已渲染', document.getElementById('scroll-viewport'));
    check('垂直滚动条方向', document.getElementById('scrollbar-vertical').getAttribute('data-orientation'), 'vertical');
    check('水平滚动条方向', document.getElementById('scrollbar-horizontal').getAttribute('data-orientation'), 'horizontal');
    check('滚动区域视口包含内容', document.getElementById('scroll-viewport').textContent.startsWith('Long content'), true);
    checkTruthy('水平滚动条已渲染', document.getElementById('scrollbar-horizontal'));
  },
};
