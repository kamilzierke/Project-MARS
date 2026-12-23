// Dependency-free logic smoke test: node mission-control/test.cjs
// Minimal DOM double; this does NOT validate rendering, real keyboard focus or CSS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const elements = new Map(), pending = new Map();
let timerId = 0;
class Element {
  constructor() {
    this.attrs = {}; this.dataset = {}; this.style = {}; this.children = [];
    this.events = {}; this.textContent = ''; this.disabled = false;
    this.classList = { toggle: (cls, on) => {
      const set = new Set((this.attrs.class || '').split(' '));
      on ? set.add(cls) : set.delete(cls);
      this.attrs.class = [...set].join(' ');
    }};
  }
  setAttribute(k,v) { this.attrs[k] = String(v); if(k==='id') elements.set(String(v),this); }
  get id() { return this.attrs.id; }
  addEventListener(k,fn) { this.events[k]=fn; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children=children; }
}
for(const match of html.matchAll(/\bid="([^"]+)"/g)) {
  const el=new Element(); el.setAttribute('id',match[1]);
}
const buttons = (key, values) => values.map(value => {
  const el=new Element(); el.dataset[key]=value; return el;
});
const scenario = buttons('scenario',['nominal','link','fault','power','recovery']);
const theme = buttons('themeChoice',['blue','amber']);
const document = {
  documentElement: new Element(),
  getElementById: id => elements.get(id),
  createElement: () => new Element(),
  createElementNS: () => new Element(),
  createTextNode: text => ({textContent:text}),
  querySelectorAll: selector => selector==='[data-scenario]'?scenario:
    selector==='[data-theme-choice]'?theme:
    [...elements.values()].filter(e=>e.id?.startsWith('node-'))
};
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {
  document, Date, setInterval:()=>0,
  setTimeout:(fn,delay)=>{pending.set(++timerId,{fn,delay});return timerId},
  clearTimeout:id=>pending.delete(id)
});
const click = value=>scenario.find(b=>b.dataset.scenario===value).onclick();
const $ = id=>elements.get(id);
const read = id=>$(id).textContent;
const flatten = el=>(el.textContent||'')+(el.children||[]).map(flatten).join('');
function drain(){for(const [id,t] of [...pending].sort((a,b)=>a[1].delay-b[1].delay)){pending.delete(id);t.fn()}}
assert.equal(read('mode'),'NOMINAL');
assert.equal(document.querySelectorAll('.node').length,13);
click('fault');
assert.equal(read('owner'),'ATHENA');
assert.equal(read('state-artemis'),'FAULT');
$('ack').onclick();
assert.equal(read('state-artemis'),'FAULT');
assert.match(read('alarm'),/ACKNOWLEDGED/);
theme[1].onclick();
assert.equal(document.documentElement.dataset.theme,'amber');
$('node-athena').events.keydown({key:'Enter',preventDefault(){}});
assert.equal(read('detailName'),'ATHENA');
$('request').onclick(); drain();
assert.match(flatten($('commands')),/VERIFIED/);
click('link');
assert.equal(read('mode'),'UNKNOWN');
assert.equal(read('state-artemis'),'STALE');
$('request').onclick(); drain();
assert.match(flatten($('commands')),/EXPIRED/);
click('power'); assert.equal(read('state-payload'),'OFF');
click('recovery'); assert.equal(read('owner'),'ATHENA');
assert.match(read('ota'),/TRIAL/);
$('request').onclick(); click('nominal'); drain();
assert.match(flatten($('commands')),/No commands/);
console.log('PASS: logic smoke test — 5 scenarios, 13 nodes, simulated selection, alarm ACK, status TC lifecycle/expiry, theme, scenario reset.');
