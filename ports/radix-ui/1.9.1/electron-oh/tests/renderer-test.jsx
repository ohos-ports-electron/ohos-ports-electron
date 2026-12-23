import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Dialog, Accordion, Checkbox, Tabs} from 'library-under-test';
const h=React.createElement;
const assertions=[];
function check(name,actual,expected){assertions.push({name,actual,expected,status:actual===expected?'passed':'failed'});if(actual!==expected)throw Error(name);}
const delay=()=>new Promise(r=>setTimeout(r,80));
async function run(){
 let error;const container=document.getElementById('test');const root=createRoot(container);
 try{
  flushSync(()=>root.render(h(Dialog.Root,null,h(Dialog.Trigger,{id:'open'},'Open'),h(Dialog.Portal,null,h(Dialog.Overlay),h(Dialog.Content,null,h(Dialog.Title,null,'Radix device dialog'),h(Dialog.Description,null,'Real Chromium validation'),h(Dialog.Close,{id:'close'},'Close'))))));
  document.getElementById('open').click();await delay();
  check('Dialog opens in Chromium',document.querySelector('[role=dialog]')?.getAttribute('data-state'),'open');
  check('Dialog accessible title',document.querySelector('[role=dialog]')?.textContent.includes('Radix device dialog'),true);
  document.getElementById('close').click();await delay();check('Dialog closes',document.querySelector('[role=dialog]'),null);
  flushSync(()=>root.render(h(Accordion.Root,{type:'single',collapsible:true},h(Accordion.Item,{value:'one'},h(Accordion.Header,null,h(Accordion.Trigger,{id:'accordion'},'Section')),h(Accordion.Content,null,'Device content')))));
  document.getElementById('accordion').click();await delay();check('Accordion expands',document.getElementById('accordion').getAttribute('aria-expanded'),'true');
  flushSync(()=>root.render(h(Checkbox.Root,{id:'check'},h(Checkbox.Indicator,null,'checked'))));
  document.getElementById('check').click();await delay();check('Checkbox toggles',document.getElementById('check').getAttribute('aria-checked'),'true');
  flushSync(()=>root.render(h(Tabs.Root,{defaultValue:'a'},h(Tabs.List,null,h(Tabs.Trigger,{value:'a'},'A'),h(Tabs.Trigger,{id:'tab-b',value:'b'},'B')),h(Tabs.Content,{value:'a'},'Alpha'),h(Tabs.Content,{value:'b'},'Beta'))));
  document.getElementById('tab-b').dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));await delay();check('Tabs switches',document.getElementById('tab-b').getAttribute('aria-selected'),'true');
  flushSync(()=>root.unmount());check('Root unmounts',container.childElementCount,0);
 }catch(e){error=String(e.stack||e);try{root.unmount();}catch{}}
 window.rendererResult={assertions,...(error?{error}:{})};
}
run();
