'use strict';

// CASE-07 提交表单时看到缺失/格式错误提示，修正后提交成功；用 OTP 输入验证码并切换密码可见性。
const Form = require('library-under-test').Form;
const OTP = require('library-under-test').unstable_OneTimePasswordField;
const PasswordToggle = require('library-under-test').unstable_PasswordToggleField;

module.exports = {
  id: 'CASE-07',
  description:
    '用户在注册表单提交邮箱，先看到必填与格式错误提示，改成合法邮箱后提交成功；随后输入四位验证码并切换密码显示。',
  async run(ctx) {
    const { h, React, check, checkTruthy, wait, document } = ctx;
    const observed = { submitted: 0, otp: [], password: '' };

    function Demo() {
      return h(
        'div',
        { id: 'app' },
        h(
          Form.Root,
          {
            id: 'signup-form',
            onSubmit: () => {
              observed.submitted += 1;
            },
          },
          h(
            Form.Field,
            { name: 'email', id: 'email-field' },
            h(Form.Label, { id: 'email-label' }, 'Email'),
            h(Form.Control, { asChild: true }, h('input', { id: 'email-input', type: 'email', required: true })),
            h(Form.Message, { match: 'valueMissing', id: 'email-required' }, 'Email is required'),
            h(Form.Message, { match: 'typeMismatch', id: 'email-format' }, 'Enter a valid email'),
          ),
          h(Form.Submit, { id: 'signup-submit' }, 'Create account'),
        ),
        h(
          OTP.Root,
          {
            id: 'otp',
            length: 4,
            onValueChange: (value) => {
              observed.otp.push(value);
            },
          },
          h(OTP.Input, { index: 0 }),
          h(OTP.Input, { index: 1 }),
          h(OTP.Input, { index: 2 }),
          h(OTP.Input, { index: 3 }),
          h(OTP.HiddenInput, { id: 'otp-hidden' }),
        ),
        h(
          PasswordToggle.Root,
          null,
          h(PasswordToggle.Input, { id: 'password-input', defaultValue: 's3cret' }),
          h(PasswordToggle.Toggle, { id: 'password-toggle' }, 'Show'),
        ),
      );
    }

    // Step 1: 空表单提交，检查必填错误提示、字段无效状态且未触发提交。
    await ctx.mount(h(Demo));
    ctx.click(document.getElementById('signup-submit'));
    await wait(60);
    check('空表单提交未触发 onSubmit', observed.submitted, 0);
    check('必填错误提示已渲染', document.getElementById('email-required')?.textContent, 'Email is required');
    check('字段 data-invalid 为 true', document.getElementById('email-field').getAttribute('data-invalid'), 'true');

    // Step 2: 填入格式错误的邮箱并提交，检查格式错误提示替换必填提示。
    const email = document.getElementById('email-input');
    ctx.input(email, 'not-an-email');
    ctx.click(document.getElementById('signup-submit'));
    await wait(60);
    check('格式错误时仍未提交', observed.submitted, 0);
    check('格式错误提示已渲染', document.getElementById('email-format')?.textContent, 'Enter a valid email');
    check('必填提示已消失', document.getElementById('email-required'), null);

    // Step 3: 填入合法邮箱并提交，检查 onSubmit 执行且错误提示消失。
    ctx.input(email, 'ada@example.com');
    ctx.click(document.getElementById('signup-submit'));
    await wait(80);
    check('合法邮箱提交触发 onSubmit', observed.submitted, 1);
    check('合法邮箱时 data-invalid 属性移除', document.getElementById('email-field').getAttribute('data-invalid'), null);
    check('合法邮箱时格式提示消失', document.getElementById('email-format'), null);

    // Step 4: 逐位输入四位验证码，检查焦点推进、onValueChange 与隐藏输入值。
    const otpInputs = [...document.querySelectorAll('[data-radix-otp-input]')];
    check('OTP 渲染 4 个输入框', otpInputs.length, 4);
    checkTruthy('OTP 隐藏输入已渲染', document.getElementById('otp-hidden'));
    otpInputs[0].focus();
    ctx.input(otpInputs[0], '1');
    await wait(20);
    check('输入第一位后焦点移到第二位', document.activeElement.getAttribute('data-radix-index'), '1');
    ctx.input(document.activeElement, '2');
    await wait(20);
    ctx.input(document.activeElement, '3');
    await wait(20);
    ctx.input(document.activeElement, '4');
    await wait(30);
    check('OTP onValueChange 最终值', observed.otp[observed.otp.length - 1], '1234');
    check('OTP 隐藏输入值', document.getElementById('otp-hidden').value, '1234');
    check('OTP 四个输入框值', otpInputs.map((node) => node.value).join(''), '1234');

    // Step 5: 切换密码可见性，检查 input type 在 password/text 之间往返且值保留。
    const passwordInput = document.getElementById('password-input');
    const toggle = document.getElementById('password-toggle');
    check('密码初始 type 为 password', passwordInput.type, 'password');
    check('密码初始值', passwordInput.value, 's3cret');
    check('切换按钮 aria-controls 指向输入框', toggle.getAttribute('aria-controls'), 'password-input');
    ctx.click(toggle);
    await wait(40);
    check('点击后 type 变为 text', passwordInput.type, 'text');
    check('切换后密码值保留', passwordInput.value, 's3cret');
    ctx.click(toggle);
    await wait(40);
    check('再次点击后 type 恢复 password', passwordInput.type, 'password');
  },
};
