'use strict';
// Stage 3 device-node（DevNode-OH / 无 DOM 的独立 Node 宿主）验证用例。
// 按 01-scan 能力域结论：headless 文档模型、命令、schema、JSON/text 导出走本宿主；
// HTML 导出、view DOM、链接点击、键位与输入规则等 view 类断言由 harmony-demo-electron 承接。
const path = require('node:path');

const starterKitDir = path.dirname(require.resolve('@ohos-ports-electron/starter-kit'));
const core = require(require.resolve('@tiptap/core', { paths: [starterKitDir] }));
const starterKitModule = require('@ohos-ports-electron/starter-kit');
const StarterKit = starterKitModule.default || starterKitModule.StarterKit;

const paragraphDoc = (text) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
});
const createEditor = (content, options = {}) =>
  new core.Editor({ extensions: [StarterKit.configure(options)], content });
const marksOf = (editor) => (editor.getJSON().content?.[0]?.content?.[0]?.marks ?? []).map((mark) => mark.type);
const topTypes = (editor) => (editor.getJSON().content ?? []).map((node) => node.type);
const extensionNamed = (editor, name) => editor.extensionManager.extensions.find((extension) => extension.name === name);
const same = (actual, expected) => JSON.stringify(actual) === JSON.stringify(expected);

// 断言辅助：eq 值相等；is 布尔/引用相等。始终以布尔作为 ok 传给 ctx.check。
const eq = (ctx, cp, actual, expected) => ctx.check(cp, same(actual, expected), actual, expected);
const is = (ctx, cp, actual, expected) => ctx.check(cp, actual === expected, actual, expected);

const cases = {
  // CASE-01 默认装配 22 个内置扩展与 configure 选项语义（headless 可观测部分）
  'CASE-01': async (ctx) => {
    const editor = createEditor(paragraphDoc('hello'));
    const markNames = Object.keys(editor.schema.marks).sort();
    const nodeNames = Object.keys(editor.schema.nodes).sort();
    const extensionNames = editor.extensionManager.extensions.map((extension) => extension.name);
    eq(ctx, 0, markNames, ['bold', 'code', 'italic', 'link', 'strike', 'underline']);
    eq(ctx, 1, nodeNames, ['blockquote', 'bulletList', 'codeBlock', 'doc', 'hardBreak', 'heading', 'horizontalRule', 'listItem', 'orderedList', 'paragraph', 'text']);
    eq(ctx, 2, ['dropCursor', 'gapCursor', 'undoRedo', 'trailingNode', 'listKeymap'].map((name) => extensionNames.includes(name)), [true, true, true, true, true]);
    is(ctx, 3, StarterKit, starterKitModule.StarterKit);
    editor.destroy();

    const disabled = createEditor(paragraphDoc('x'), { bold: false, heading: false, link: false, dropcursor: false });
    eq(ctx, 4, Object.keys(disabled.schema.marks).sort(), ['code', 'italic', 'strike', 'underline']);
    is(ctx, 5, Object.hasOwn(disabled.schema.nodes, 'heading'), false);
    is(ctx, 6, disabled.extensionManager.extensions.map((extension) => extension.name).includes('dropCursor'), false);
    disabled.destroy();

    const configured = createEditor(paragraphDoc('x'), {
      heading: { levels: [1, 2] },
      codeBlock: { languageClassPrefix: 'lang-' },
      link: { HTMLAttributes: { target: '_self', rel: null } },
    });
    is(ctx, 7, configured.commands.setHeading({ level: 3 }), false);
    is(ctx, 8, configured.commands.setHeading({ level: 2 }), true);
    eq(ctx, 9, configured.getJSON().content[0].type, 'heading');
    eq(ctx, 10, configured.getJSON().content[0].attrs.level, 2);
    eq(ctx, 11, extensionNamed(configured, 'codeBlock').options.languageClassPrefix, 'lang-');
    eq(ctx, 12, extensionNamed(configured, 'link').options.HTMLAttributes, { target: '_self', rel: null, class: null });
    configured.destroy();

    const defaults = createEditor(paragraphDoc('x'), {});
    is(ctx, 13, defaults.commands.setHeading({ level: 1 }), true);
    is(ctx, 14, defaults.commands.setHeading({ level: 6 }), true);
    is(ctx, 15, defaults.commands.setHeading({ level: 7 }), false);
    eq(ctx, 16, StarterKit.name, 'starterKit');
    defaults.destroy();
  },

  // CASE-02 行内标记（加粗/斜体/删除线/下划线/行内代码/链接）的文档模型与命令语义
  'CASE-02': async (ctx) => {
    const editor = createEditor(paragraphDoc('hello'));
    editor.commands.selectAll();
    is(ctx, 0, editor.commands.toggleBold(), true);
    editor.commands.selectAll();
    editor.commands.toggleItalic();
    editor.commands.selectAll();
    editor.commands.toggleStrike();
    editor.commands.selectAll();
    editor.commands.toggleUnderline();
    eq(ctx, 1, marksOf(editor), ['bold', 'italic', 'strike', 'underline']);
    editor.destroy();

    const code = createEditor(paragraphDoc('hello'));
    code.commands.selectAll();
    is(ctx, 2, code.commands.toggleCode(), true);
    eq(ctx, 3, marksOf(code), ['code']);
    code.destroy();

    const link = createEditor(paragraphDoc('hello'));
    link.commands.selectAll();
    is(ctx, 4, link.commands.setLink({ href: 'https://example.com' }), true);
    eq(ctx, 5, marksOf(link), ['link']);
    eq(ctx, 6, link.getJSON().content?.[0]?.content?.[0]?.marks?.[0]?.attrs?.href, 'https://example.com');
    is(ctx, 7, link.commands.unsetLink(), true);
    eq(ctx, 8, marksOf(link), []);
    link.destroy();
  },

  // CASE-03 段落/标题/引用/代码块/分割线/硬换行的块级结构与命令语义
  'CASE-03': async (ctx) => {
    const heading = createEditor(paragraphDoc('text'));
    is(ctx, 0, heading.commands.setHeading({ level: 2 }), true);
    eq(ctx, 1, topTypes(heading), ['heading']);
    eq(ctx, 2, heading.getJSON().content[0].attrs.level, 2);
    is(ctx, 3, heading.commands.setParagraph(), true);
    eq(ctx, 4, topTypes(heading), ['paragraph']);
    heading.destroy();

    const quote = createEditor(paragraphDoc('q'));
    is(ctx, 5, quote.commands.toggleBlockquote(), true);
    eq(ctx, 6, topTypes(quote), ['blockquote']);
    quote.destroy();

    const codeBlock = createEditor(paragraphDoc('code'));
    is(ctx, 7, codeBlock.commands.toggleCodeBlock(), true);
    eq(ctx, 8, topTypes(codeBlock), ['codeBlock']);
    codeBlock.destroy();

    const rule = createEditor(paragraphDoc('hr'));
    is(ctx, 9, rule.commands.setHorizontalRule(), true);
    eq(ctx, 10, topTypes(rule), ['horizontalRule', 'paragraph']);
    rule.destroy();

    const hardBreak = createEditor({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'a' }] }] });
    hardBreak.commands.setTextSelection(2);
    is(ctx, 11, hardBreak.commands.setHardBreak(), true);
    is(ctx, 12, JSON.stringify(hardBreak.getJSON()).includes('"hardBreak"'), true);
    hardBreak.destroy();
  },

  // CASE-04 无序/有序列表结构与命令语义（键盘交互由 Electron 宿主承接）
  'CASE-04': async (ctx) => {
    const bullet = createEditor(paragraphDoc('a'));
    is(ctx, 0, bullet.commands.toggleBulletList(), true);
    eq(ctx, 1, topTypes(bullet), ['bulletList']);
    eq(ctx, 2, bullet.getJSON().content?.[0]?.content?.[0]?.content?.map((node) => node.type), ['paragraph']);
    bullet.destroy();

    const ordered = createEditor(paragraphDoc('a'));
    is(ctx, 3, ordered.commands.toggleOrderedList(), true);
    eq(ctx, 4, topTypes(ordered), ['orderedList']);
    eq(ctx, 5, ordered.getJSON().content[0].attrs.start, 1);
    ordered.destroy();

    const orderedStart = createEditor({
      type: 'doc',
      content: [{ type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] }] }],
    });
    eq(ctx, 6, orderedStart.getJSON().content[0].attrs.start, 3);
    orderedStart.destroy();
  },

  // CASE-05 拖放/间隙光标与撤销重做扩展的装配与选项透传（撤销行为、尾部补块由 Electron 宿主承接）
  'CASE-05': async (ctx) => {
    const editor = createEditor(paragraphDoc('a'));
    eq(ctx, 0, extensionNamed(editor, 'dropCursor').options, { color: 'currentColor', width: 1 });
    is(ctx, 1, Boolean(extensionNamed(editor, 'gapCursor')), true);
    eq(ctx, 2, extensionNamed(editor, 'undoRedo').options, { depth: 100, newGroupDelay: 500 });
    editor.destroy();

    const configured = createEditor(paragraphDoc('a'), { dropcursor: { color: 'red', width: 3, class: 'dc' }, gapcursor: false });
    eq(ctx, 3, extensionNamed(configured, 'dropCursor').options, { color: 'red', width: 3, class: 'dc' });
    is(ctx, 4, Boolean(extensionNamed(configured, 'gapCursor')), false);
    configured.destroy();

    const depthOne = createEditor(paragraphDoc('a'), { undoRedo: { depth: 1 } });
    eq(ctx, 5, extensionNamed(depthOne, 'undoRedo').options, { depth: 1, newGroupDelay: 500 });
    depthOne.destroy();
  },

  // CASE-06 doc 顶层节点与 text 内联节点构成 schema 骨架
  'CASE-06': async (ctx) => {
    const empty = createEditor({ type: 'doc', content: [] });
    eq(ctx, 0, empty.schema.topNodeType.name, 'doc');
    eq(ctx, 1, empty.schema.topNodeType.spec.content, 'block+');
    eq(ctx, 2, empty.getJSON(), { type: 'doc' });
    empty.destroy();

    const escaped = createEditor({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '<x> &' }] }] });
    eq(ctx, 3, escaped.getText(), '<x> &');
    eq(ctx, 4, escaped.getJSON().content?.[0]?.content?.[0]?.text, '<x> &');
    escaped.destroy();

    const throwsWith = (options, pattern) => {
      try {
        createEditor({ type: 'doc', content: [] }, options);
        return false;
      } catch (error) {
        return pattern.test(String(error.message));
      }
    };
    is(ctx, 5, throwsWith({ document: false }, /Schema is missing its top node type/), true);
    is(ctx, 6, throwsWith({ text: false }, /Every schema needs a 'text' type/), true);
  },
};
const fs = require('node:fs');
const nodePath = require('node:path');
// Host regression entry (release.py `host` action): run every case headless against the
// installed scoped candidate and return {status}. Device verification is separate.
async function run(config, resultsPath) {
  const results = [];
  let allPassed = true;
  for (const [id, fn] of Object.entries(cases)) {
    const checks = [];
    const ctx = {
      case: { id },
      inContext: async () => { throw new Error('host regression is headless (no Electron context)'); },
      block(reason, evidence) { throw new Error(reason); },
      check(cp, ok) { checks.push({ cp, ok: ok === true }); },
    };
    let result = 'pass';
    try { await fn(ctx); } catch (error) { result = 'fail'; }
    if (result === 'pass' && (checks.length === 0 || checks.some((c) => !c.ok))) result = 'fail';
    if (result !== 'pass') allPassed = false;
    results.push({ id, name: id, result, checks: checks.length });
  }
  const out = { status: allPassed ? 'passed' : 'failed', phase: 'candidate', targetId: 'host-' + process.version, results };
  if (resultsPath) {
    const target = /\.json$/.test(resultsPath) ? resultsPath : nodePath.join(resultsPath, 'results.json');
    fs.mkdirSync(nodePath.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(out, null, 2) + '\n');
  }
  return out;
}

module.exports = Object.assign({ run }, cases);