const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const core=require('../extension/core.js');
function setup(existing=null,initial={}) {
  const calls=[],state={...initial};
  const LeetSync={...core,githubAccess:async()=>({login:'alice',userId:42,token:'managed'}),oauthReady:()=>true,verify:async c=>({...c,branch:'main'}),github:async(config,path,options={})=>{
    calls.push({config,path,options});
    if(path==='/user/repos' && options.method==='POST')return {name:'leetcode-solutions',private:true};
    return existing;
  }};
  const browser={storage:{local:{get:async keys=>Object.fromEntries(keys.filter(k=>k in state).map(k=>[k,state[k]]))}},tabs:{query:async()=>[],create:async tab=>calls.push(tab)}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../extension/setup.js'),'utf8'),{LeetSync,browser,console});
  return {api:LeetSync,calls,state,browser};
}
test('a new private collection is initialized without asking for a token or branch',async()=>{
  const h=setup();const result=await h.api.prepareCollection({mode:'create'});
  assert.equal(result.config.authMethod,'oauth');assert.equal(result.config.repo,'leetcode-solutions');assert.equal(result.config.githubUserId,42);assert.equal(result.config.token,'');
  const body=JSON.parse(h.calls.find(c=>c.options?.method==='POST').options.body);
  assert.equal(body.private,true);assert.equal(body.auto_init,true);assert.equal(result.config.branch,'main');assert.equal(result.config.private,true);
});
test('creating an existing repository never overwrites or silently reuses it',async()=>{
  const h=setup({name:'leetcode-solutions'});
  await assert.rejects(h.api.prepareCollection({mode:'create'}),/already exists/);
  assert.ok(!h.calls.some(c=>c.options?.method==='POST'));
});
test('selecting a collection validates write access and preserves a pending destination',async()=>{
  const readOnly=setup({permissions:{push:false}});
  await assert.rejects(readOnly.api.prepareCollection({mode:'existing',owner:'alice',repo:'practice'}),/write to/);
  const queued=setup(null,{config:{owner:'alice',repo:'old',directory:'LeetSync'},pending:[{id:'1'}]});
  await assert.rejects(queued.api.prepareCollection({mode:'create'}),/queued uploads/);
  assert.equal(queued.calls.length,0);
});
test('LeetCode connection opens its own sign-in page when no session is available',async()=>{
  const h=setup();const result=await h.api.connectLeetCode();assert.equal(result.waiting,true);
  assert.equal(h.calls[0].url,'https://leetcode.com/accounts/login/?next=/problemset/');
});
test('LeetCode connection reuses a signed-in tab without opening a login page',async()=>{
  const h=setup();h.browser.tabs.query=async()=>[{id:7}];
  h.browser.tabs.sendMessage=async()=>({ok:true});h.browser.tabs.update=async(id)=>h.calls.push({active:id});
  assert.equal((await h.api.connectLeetCode()).connected,true);assert.equal(h.calls[0].active,7);
});
test('automatic setup reuses an existing private collection',async()=>{
  const h=setup({name:'leetcode-solutions',private:true,permissions:{push:true}});
  const result=await h.api.defaultCollection();assert.equal(result.config.repo,'leetcode-solutions');
  assert.ok(!h.calls.some(c=>c.options?.method==='POST'));
});
test('automatic setup never assumes a public repository is private',async()=>{
  const h=setup({name:'leetcode-solutions',private:false,permissions:{push:true}});
  await assert.rejects(h.api.defaultCollection(),/public/);
});
