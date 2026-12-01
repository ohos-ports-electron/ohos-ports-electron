'use strict';
function checkpointIds(c, stage) {
  if (Number(stage) === 6) return (c.steps || []).map((_, i) => i);
  if (!c.oracle_plan?.length) return null; // Upstream cases may have no numbered oracle.
  const ids = c.oracle_plan.map(item => {
    const match = /^cp:(\d+)$/.exec(item.ref || '');
    if (!match) throw Error('用例 ' + (c.id || c.name) + ' 的 oracle_plan.ref 无效：' + item.ref);
    return Number(match[1]);
  });
  if (new Set(ids).size !== ids.length) throw Error('用例 ' + (c.id || c.name) + ' 的 oracle_plan 检查点重复');
  return ids;
}
function checkpointProblems(c, stage, checks) {
  const expected = checkpointIds(c, stage), observed = checks.map(check => check.cp), problems = [];
  if (new Set(observed).size !== observed.length) problems.push('检查点重复');
  if (checks.some(check => !Number.isInteger(check.cp) || check.cp < 0)) problems.push('检查点编号无效');
  if (!checks.length) problems.push('没有真实检查点');
  if (expected) {
    for (const cp of expected) if (!observed.includes(cp)) problems.push('缺少 cp:' + cp);
    for (const cp of observed) if (!expected.includes(cp)) problems.push('名册未声明 cp:' + cp);
    if (!expected.length) problems.push('名册没有检查点');
  }
  return problems;
}
// 原 OHPTCASE 日志协议；测试未接线、缺检查点或抛错都不能成为 PASS。
async function runSuite(doc, suite, selected, emit = console.log) {
  const actualHost = process.versions.electron ? 'electron-oh' : 'device-node';
  if (doc.host_runtime && doc.host_runtime !== actualHost) throw Error('运行宿主不匹配');
  emit(`OHPTCASE runtime host=${actualHost}`);
  const rows = selected === 'all' ? doc.cases : doc.cases.filter(c => c.id === selected);
  if (!rows.length) throw Error('未知用例：' + selected);
  const results = [];
  const token = value => encodeURIComponent(String(value));
  for (const c of rows) {
    const checks = [];
    const contexts = new Set();
    if(actualHost==='electron-oh'&&(!c.node_library?.process||c.node_library.process==='main')){
      contexts.add('main');emit('OHPTCONTEXT '+JSON.stringify({id:c.id,process:'main'}));
    }
    const inContext = async (mode, entry, input = null) => {
      if(actualHost!=='electron-oh')throw Error('Electron 上下文必须在真实 Electron 宿主运行');
      const {executeContext} = require('./electron-context.cjs');
      return executeContext(mode, entry, input, context => {
        contexts.add(context);
        emit('OHPTCONTEXT ' + JSON.stringify({id: c.id, process: context}));
      });
    };
    let result = 'blocked', detail = '测试尚未接线';
    if (typeof suite[c.id] === 'function') {
      try {
        await suite[c.id]({case: c, inContext, block(reason, evidence) {
          if(typeof reason!=='string'||!reason.trim()||typeof evidence!=='string'||!evidence.trim())throw Error('blocked 须包含原始原因和证据出处');
          const error=new Error(reason+'；证据：'+evidence);error.name='OHPT_CASE_BLOCKED';throw error;
        }, check(cp, ok, actual, expected) {
          const prefix = 'case=' + c.id + ' cp=' + cp + '：';
          if (!Number.isInteger(cp) || cp < 0) throw Error(prefix + '检查点编号须为非负整数');
          if (checks.some(v=>v.cp===cp)) throw Error(prefix + '检查点重复');
          if (typeof ok !== 'boolean') throw Error(prefix + 'ok 须为 boolean，实际为 ' + typeof ok + ' (' + String(ok) + ')');
          checks.push({cp,ok,actual,expected});
          emit(`OHPTCASE check id=${c.id} cp=${cp} ok=${ok?1:0} expect=${token(expected ?? '')} actual=${token(actual)}`);
        }});
        const missing = checkpointProblems(c, doc.stage, checks);
        const complete = missing.length === 0;
        const expectedContext = actualHost === 'electron-oh' ? c.node_library?.process : null;
        const requiredContexts = expectedContext === 'multi-process' ? ['main', 'preload', 'renderer'] : expectedContext ? [expectedContext] : [];
        const contextComplete = requiredContexts.every(context => contexts.has(context));
        result = checks.some(v=>!v.ok) ? 'fail' : complete && contextComplete ? 'pass' : 'blocked';
        detail = !contextComplete ? '声明的 Electron 执行上下文未验证' : missing.join('；');
      } catch (e) { result = e.name==='OHPT_CASE_BLOCKED'&&!checks.some(v=>!v.ok)?'blocked':'fail'; detail = String(e.stack || e); }
    }
    emit(`OHPTCASE result=${result} id=${c.id} detail=${token(detail)}`);
    results.push({id:c.id,name:c.name,result,detail,checks});
  }
  emit(`OHPTCASE summary total=${results.length} pass=${results.filter(r=>r.result==='pass').length} fail=${results.filter(r=>r.result==='fail').length} pending=${results.filter(r=>r.result==='blocked').length}`);
  return results;
}
module.exports = {runSuite, checkpointIds, checkpointProblems};
