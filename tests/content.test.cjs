const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function content(signedIn=true) {
  const sent=[],timers=[],listeners={};let handler;
  const browser={runtime:{sendMessage:async message=>{sent.push(message);return {ok:true};},onMessage:{addListener:fn=>handler=fn}}};
  const document={cookie:'csrftoken=test-csrf',visibilityState:'visible',addEventListener:(event,fn)=>listeners[event]=fn};
  const fetch=async(url,options)=>{
    assert.equal(url,'/graphql/');assert.equal(options.credentials,'same-origin');
    const query=JSON.parse(options.body).query;
    if(query.includes('userStatus'))return {ok:true,json:async()=>({data:{userStatus:{username:signedIn?'alice':null,isSignedIn:signedIn}}})};
    return {ok:true,json:async()=>({data:{matchedUser:{submitStatsGlobal:{acSubmissionNum:[{difficulty:'All',count:12,submissions:20}]}}}})};
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../extension/content.js'),'utf8'),{browser,document,fetch,location:{pathname:'/problemset/'},AbortSignal,URL,Date,console,setInterval:(fn,delay)=>timers.push({fn,delay}),setTimeout:()=>{}});
  return {sent,timers,listeners,document,handler};
}
test('a normal signed-in LeetCode tab connects automatically without cookie setup',async()=>{
  const h=content();await flush();await flush();
  const profile=h.sent.find(m=>m.type==='SAVE_PROFILE');assert.equal(profile.profile.username,'alice');assert.equal(profile.profile.counts[0].count,12);
  assert.ok(!JSON.stringify(h.sent).includes('test-csrf'));
});
test('signed-out sessions are reported without discarding local history',async()=>{
  const h=content(false);await flush();await flush();
  assert.equal(h.sent[0].type,'LEETCODE_SIGNED_OUT');assert.ok(!h.sent.some(m=>m.type==='RESET_LIBRARY'));
});
test('account checks pause in hidden tabs and resume on return',async()=>{
  const h=content();await flush();await flush();const initial=h.sent.length;
  h.document.visibilityState='hidden';h.timers.find(t=>t.delay===45000).fn();await flush();assert.equal(h.sent.length,initial);
  h.document.visibilityState='visible';h.listeners.visibilitychange();await flush();await flush();assert.ok(h.sent.length>initial);
});
