const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../extension/core.js');
require('../extension/collection.js');
const item = (overrides={}) => core.submission({id:'123',statusCode:10,code:'print("hello 🌱")',slug:'two-sum',title:'Two Sum',language:'python3',difficulty:'Easy',timestamp:Math.floor(new Date(2026,11,5,12).getTime()/1000),topics:['Array','Hash Table'],...overrides});
const config = {owner:'alice',repo:'practice',branch:'main',directory:'LeetSync',token:'test-token',enabled:true};
const response = (status,data) => ({status,ok:status>=200&&status<300,json:async()=>data});
test('repository URLs and .git suffixes normalize consistently',()=>{
  assert.deepEqual(core.settings({...config,owner:'',repo:'https://github.com/alice/practice.git/'}),core.settings(config));
  assert.throws(()=>core.settings({...config,repo:'https://github.com/alice/practice/tree/main'}),/extra paths/);
  assert.throws(()=>core.settings({...config,directory:'../secrets'}),/folder path/);
  assert.throws(()=>core.settings({...config,directory:''}),/dedicated/);
});
test('all final verdicts are tracked, judging is rejected',()=>{
  for(const statusCode of [10,11,12,13,14,15,16,20])assert.equal(item({statusCode}).statusCode,statusCode);
  assert.throws(()=>item({statusCode:0}),/final result/);
  assert.throws(()=>item({slug:'../../escape'}),/slug/);
  assert.throws(()=>item({code:''}),/missing/);
  assert.throws(()=>item({timestamp:undefined}),/date is unavailable/);
});
test('source paths preserve attempts and use real language extensions',()=>{
  assert.equal(core.pathFor(config,item()),'LeetSync/two-sum/accepted/123.python3.py');
  assert.equal(core.pathFor(config,item({id:'124',statusCode:11,language:'pandas'})),'LeetSync/two-sum/attempts/124.pandas.py');
});
test('OAuth settings do not require a manually copied token',()=>{
  const oauth=core.settings({...config,token:'',authMethod:'oauth',githubUserId:42});
  assert.equal(oauth.authMethod,'oauth');assert.equal(oauth.githubUserId,42);assert.equal(oauth.token,'');
  assert.throws(()=>core.settings({...config,token:''}),/access token/);
});
test('Unicode source encoding round-trips',()=>{
  const value='// résumé 🌱\n答案';
  assert.equal(Buffer.from(core.base64(value),'base64').toString('utf8'),value);
});
test('solved counts are unique, while acceptance counts every attempt',()=>{
  const stats=core.stats([item(),item({id:'124'}),item({id:'125',statusCode:11})]);
  assert.equal(stats.solved,1);assert.equal(stats.accepted,2);assert.equal(stats.total,3);assert.equal(stats.acceptance,67);
  assert.equal(stats.difficulty.Easy,1);assert.deepEqual(core.topicCounts([item(),item({id:'124'})]),[['Array',1],['Hash Table',1]]);
});
test('streak spans week and month boundaries, and allows yesterday',()=>{
  const now=new Date(2026,11,5,12),records=[];
  for(let i=1;i<=12;i++){const d=new Date(now);d.setDate(d.getDate()-i);records.push(item({id:String(i),timestamp:d.getTime()/1000}));}
  assert.equal(core.stats(records,now).streak,12);
  records.splice(3,1);assert.equal(core.stats(records,now).streak,3);
  assert.equal(core.stats([],now).streak,0);
});
test('README publishing preserves user content and replaces only its own block',()=>{
  const first='Personal notes.\n\n<!-- LEETSYNC:START -->old<!-- LEETSYNC:END -->\nKeep this too.\n';
  const block=core.summary([item()],null,'LeetSync');
  const merged=core.mergeReadme(first,block);
  assert.ok(merged.startsWith('Personal notes.'));assert.ok(merged.endsWith('\nKeep this too.\n'));
  assert.equal(core.mergeReadme(merged,block),merged);
  assert.throws(()=>core.mergeReadme('<!-- LEETSYNC:START -->broken',block),/incomplete/);
  assert.ok(!block.includes(config.token));
});
test('statistics SVG escapes labels and includes 84 calendar cells',()=>{
  const svg=core.progressSvg([item({topics:['Array <script>']})],{username:'<script>',counts:[]},new Date(2026,11,5));
  assert.ok(!svg.includes('<script>'));assert.ok(svg.includes('&lt;script&gt;'));
  assert.equal((svg.match(/<title>/g)||[]).length,84);
});
test('generated README has an empty state and themed graphics without empty tables',()=>{
  const empty=core.summary([],{username:'alice',counts:[{difficulty:'All',count:0}]},'LeetSync',null,true);
  assert.ok(empty.includes('No solutions yet'));assert.ok(!empty.includes('| Problem |'));assert.ok(!empty.includes('### Topics'));
  assert.ok(empty.includes('progress-dark.svg'));assert.ok(empty.includes('alt="Problems solved: 0,'));
  const now=new Date(2026,11,5);
  assert.notEqual(core.progressSvg([item()],null,now,true,'dark'),core.progressSvg([item()],null,now,true));
});
test('solution index links code only when it exists at this destination',()=>{
  const destination='alice/practice/main/LeetSync';
  assert.ok(core.summary([item()],null,'LeetSync',destination).includes('Not uploaded'));
  assert.ok(core.summary([{...item(),uploadedTo:destination}],null,'LeetSync',destination).includes('[Browse](LeetSync/two-sum)'));
});
test('GitHub errors are actionable and auth is never sent as cookies',async()=>{
  await assert.rejects(core.github(config,'/repos/alice/practice',{},async(url,options)=>{
    assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer test-token');return response(403,{});
  }),/Contents: read and write/);
});
test('GitHub publisher commits source, README, metadata and chart atomically',async()=>{
  const original=global.fetch,calls=[];
  global.fetch=async(url,options)=>{
    calls.push({url,options});
    if(url.includes('/git/ref/'))return response(200,{object:{sha:'head'}});
    if(url.includes('/git/commits/head'))return response(200,{tree:{sha:'base'}});
    if(url.includes('/contents/README.md'))return response(200,{type:'file',encoding:'base64',content:core.base64('My own introduction.\n')});
    if(url.endsWith('/git/trees'))return response(201,{sha:'new-tree'});
    if(url.endsWith('/git/commits'))return response(201,{sha:'new-commit'});
    if(url.includes('/git/refs/'))return response(200,{});
    throw new Error('Unexpected request '+url);
  };
  try {
    await core.publish(config,item(),[item()],null);
    const tree=JSON.parse(calls.find(c=>c.url.endsWith('/git/trees')).options.body);
    assert.equal(tree.base_tree,'base');assert.equal(tree.tree.length,6);
    assert.ok(tree.tree.find(f=>f.path==='README.md').content.startsWith('My own introduction.'));
    assert.ok(tree.tree.some(f=>f.path.endsWith('123.python3.py')));
    const commits=calls.filter(c=>c.url.endsWith('/git/commits'));assert.equal(commits.length,1);
    assert.deepEqual(JSON.parse(calls.at(-1).options.body),{sha:'new-commit',force:false});
    assert.ok(!tree.tree.some(f=>f.content.includes(config.token)));
  } finally {global.fetch=original;}
});
function background(initial={},publish=async()=>({path:'LeetSync/two-sum/accepted/123.python3.py'}),extras={}) {
  let state=structuredClone(initial),listener;
  const event=()=>({addListener:()=>{}});
  const browser={runtime:{id:'unit@test',getURL:p=>'moz-extension://unit/'+p,onMessage:{addListener:fn=>listener=fn},onStartup:event(),onInstalled:event()},storage:{local:{get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in state).map(k=>[k,structuredClone(state[k])])),set:async values=>Object.assign(state,structuredClone(values)),remove:async keys=>{keys.forEach(k=>delete state[k]);}}},action:{setBadgeText:async()=>{},setBadgeBackgroundColor:async()=>{}},alarms:{create:async()=>{},clear:async()=>{},onAlarm:event()},tabs:{query:async()=>[],sendMessage:async()=>({ok:true})},webRequest:{onCompleted:event()}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../extension/background.js'),'utf8'),{browser,LeetSync:{...core,publish,...extras},URL,console});
  const sender={id:'unit@test',tab:{id:1},url:'https://leetcode.com/problems/two-sum/'};
  return {state,record:raw=>listener({type:'SYNC_SUBMISSION',submission:{...raw,username:'alice'}},sender),send:(m,senderOverride)=>listener(m,senderOverride||{id:'unit@test',url:'moz-extension://unit/dashboard.html'})};
}
test('local stats persist without GitHub and exact submission IDs deduplicate',async()=>{
  const b=background();assert.equal((await b.record(item())).ok,true);await b.record(item());
  assert.equal(b.state.attempts.length,1);assert.equal(b.state.pending.length,0);assert.equal(b.state.attempts[0].code,undefined);
  await b.record(item({id:'124',statusCode:11}));assert.equal(b.state.attempts.length,2);
});
test('failed uploads preserve multiple submissions and retry drains the queue',async()=>{
  let fail=true;const b=background({config},async()=>{if(fail)throw new Error('Offline');return {path:'source.py'};});
  assert.equal((await b.record(item())).queued,true);await b.record(item({id:'124'}));
  assert.equal(b.state.pending.length,2);assert.equal(b.state.attempts.length,2);
  fail=false;assert.equal((await b.send({type:'RETRY'})).ok,true);assert.equal(b.state.pending.length,0);assert.equal(b.state.history.length,2);assert.equal(b.state.lastError,null);
});
test('imported metadata can later be captured and uploaded without double-counting',async()=>{
  const b=background({config,attempts:[{...item(),code:undefined}]});await b.record(item());
  assert.equal(b.state.attempts.length,1);assert.equal(b.state.history.length,1);await b.record(item());assert.equal(b.state.history.length,1);
});
test('untrusted senders and mixing LeetCode accounts are rejected',async()=>{
  const b=background({trackedUsername:'bob'});assert.equal((await b.record(item())).ok,false);
  const attack=await b.send({type:'DISCONNECT'},{id:'unit@test',tab:{id:1},url:'https://leetcode.com/'});assert.equal(attack.ok,false);
});
test('extension pages opened in a tab (settings, dashboard) are trusted',async()=>{
  const b=background();
  const result=await b.send({type:'DISCONNECT'},{id:'unit@test',tab:{id:7},url:'moz-extension://unit/options.html'});
  assert.equal(result.ok,true,result.error);
});

test('progress refreshes automatically even when unsuccessful source uploads are off',async()=>{
  let publications=0;const b=background({config},async(c,item)=>{assert.equal(item,null);publications++;return {path:'README.md'};});
  await b.record(item({statusCode:11}));assert.equal(b.state.progressDirty,true);assert.equal(b.state.pending.length,0);
  await b.send({type:'RETRY'});assert.equal(publications,1);assert.equal(b.state.progressDirty,false);
});
test('repeated profile checks do not create a constant stream of README commits',async()=>{
  const b=background({config}),sender={id:'unit@test',tab:{id:1},url:'https://leetcode.com/'};
  const profile={username:'alice',counts:[{difficulty:'All',count:12,submissions:20}]};
  await b.send({type:'SAVE_PROFILE',profile},sender);b.state.progressDirty=false;
  await b.send({type:'SAVE_PROFILE',profile},sender);assert.equal(b.state.progressDirty,false);assert.equal(b.state.leetcodeConnection.connected,true);
});
test('two connected accounts finish default setup without a third confirmation button',async()=>{
  let prepared=0;const b=background({githubAuth:{login:'alice',userId:42},leetcodeConnection:{connected:true,checkedAt:Date.now()}},undefined,{
    githubSignIn:async()=>({login:'alice'}),connectLeetCode:async()=>({connected:true}),defaultCollection:async()=>{prepared++;return {config:{...config,authMethod:'oauth'},url:'https://github.com/alice/practice'};}
  });
  assert.equal((await b.send({type:'GITHUB_LOGIN'})).ok,true);assert.equal(prepared,1);assert.equal(b.state.config.repo,'practice');assert.equal(b.state.setupState.ready,true);
});

test('GitHub publication excludes unsuccessful code, records and derived stats unless opted in',async()=>{
  const original=core.github;
  const accepted=item(),failed=item({id:'999',statusCode:11,title:'PRIVATE_FAILED_TITLE',slug:'private-failed-problem',code:'PRIVATE_FAILED_CODE',language:'java'});
  const profile={username:'alice',at:Date.now(),counts:[{difficulty:'All',count:10,submissions:12345}]};
  try {
    for(const syncAttempts of [false,true]) {
      let files;
      core.github=async(c,url,options={})=>{
        if(url.includes('/git/ref/'))return {object:{sha:'head'}};
        if(url.includes('/git/commits/head'))return {tree:{sha:'base'}};
        if(url.includes('/contents/README.md'))return null;
        if(url.endsWith('/git/trees')){files=JSON.parse(options.body).tree;return {sha:'next-tree'};}
        if(url.endsWith('/git/commits'))return {sha:'next-commit'};
        if(url.includes('/git/refs/'))return {};
        throw new Error('Unexpected request');
      };
      await core.publish({...config,syncAttempts},accepted,[accepted,failed],profile);
      const progress=JSON.parse(files.find(f=>f.path.endsWith('progress.json')).content);
      assert.equal(progress.attempts.length,syncAttempts?2:1);
      assert.equal(progress.publication.includeUnsuccessfulAttempts,syncAttempts);
      assert.ok(progress.attempts.every(a=>!('code' in a)));
      assert.ok(!JSON.stringify(files).includes('12345'));
      const readme=files.find(f=>f.path==='README.md').content;
      const svg=files.find(f=>f.path.endsWith('progress.svg')).content;
      if(!syncAttempts){
        assert.ok(!JSON.stringify(files).includes('PRIVATE_FAILED'));
        assert.ok(!JSON.stringify(files).includes('java'));
        assert.ok(readme.includes('Accepted submissions'));
        assert.ok(svg.includes('accepted submissions only'));
        await assert.rejects(core.publish({...config,syncAttempts},failed,[accepted,failed],profile),/turned off/);
      } else {
        assert.ok(readme.includes('50%'));
        assert.ok(svg.includes('50%'));
        await core.publish({...config,syncAttempts},failed,[accepted,failed],profile);
        assert.ok(files.some(f=>f.path.includes('/attempts/999.')));
      }
    }
  } finally {core.github=original;}
});
test('turning off attempt sharing drops queued failures while preserving local history and accepted uploads',async()=>{
  const accepted=item(),failed=item({id:'999',statusCode:11}),published=[];
  const b=background({config:{...config,syncAttempts:true},pending:[failed,accepted],attempts:[failed,accepted]},async(c,a)=>{published.push(a?.id);return {path:'source.py'};});
  assert.equal((await b.send({type:'UPDATE_ATTEMPT_VISIBILITY',includeAttempts:'false'})).ok,false);
  assert.equal((await b.send({type:'UPDATE_ATTEMPT_VISIBILITY',includeAttempts:false})).ok,true);
  assert.equal(b.state.pending.length,1);assert.equal(b.state.attempts.length,2);assert.equal(b.state.config.syncAttempts,false);
  assert.equal(b.state.progressDirty,true);
  await b.send({type:'RETRY'});assert.deepEqual(published,['123']);
  assert.equal((await b.send({type:'UPDATE_ATTEMPT_VISIBILITY',includeAttempts:true})).ok,true);
  assert.equal(b.state.config.syncAttempts,true);
});
test('retry never uploads an old queued unsuccessful submission when sharing is off',async()=>{
  const failed=item({statusCode:11});let publications=0;
  const b=background({config,pending:[failed],attempts:[failed]},async(c,a)=>{assert.equal(a,null);publications++;return {path:'README.md'};});
  await b.send({type:'RETRY'});
  assert.equal(b.state.pending.length,0);assert.equal(b.state.attempts.length,1);assert.equal(publications,1);
});
