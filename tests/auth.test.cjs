const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto,createHash}=require('node:crypto');
function harness(initial={},custom={}) {
  const state=structuredClone(initial),calls=[];
  const LeetSync={github:async()=>({login:'alice',id:42})};
  const redirect='https://extension.example/';
  const browser={storage:{local:{get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in state).map(k=>[k,structuredClone(state[k])])),set:async values=>Object.assign(state,structuredClone(values)),remove:async keys=>(Array.isArray(keys)?keys:[keys]).forEach(k=>delete state[k])}},identity:{getRedirectURL:()=>redirect,launchWebAuthFlow:async({url})=>{
    const params=new URL(url).searchParams;
    calls.push({authorize:params});
    assert.equal(params.get('code_challenge_method'),'S256');
    return `${redirect}?code=issued-code&state=${params.get('state')}`;
  }}};
  const fetch=async(url,options)=>{
    const body=JSON.parse(options.body);calls.push({url,body});
    if(url.endsWith('/exchange')) {
      const challenge=createHash('sha256').update(body.codeVerifier).digest('base64url');
      assert.equal(challenge,calls.find(c=>c.authorize).authorize.get('code_challenge'));
      assert.equal(body.redirectUri,redirect);assert.equal(body.client_secret,undefined);
    }
    return Response.json({access_token:'managed-token',refresh_token:'managed-refresh',token_type:'bearer',scope:'repo,offline_access',expires_in:28800,refresh_token_expires_in:15897600});
  };
  const context={LeetSync,browser,URL,URLSearchParams,crypto:webcrypto,TextEncoder,Uint8Array,btoa,AbortSignal,Date,fetch,LEETSYNC_OAUTH:{clientId:'testclient12345',serviceUrl:'https://auth.example/'},...custom};
  vm.runInNewContext(fs.readFileSync(require.resolve('../extension/auth.js'),'utf8'),context);
  return {api:LeetSync,browser,state,calls,redirect};
}
test('sign-in validates PKCE, binds the returned account, and stores managed credentials',async()=>{
  const h=harness();const result=await h.api.githubSignIn();
  assert.equal(result.login,'alice');assert.equal(h.state.githubAuth.userId,42);assert.equal(h.state.githubAuth.method,'oauth');
  assert.ok(h.state.githubAuth.expiresAt>Date.now());assert.equal(h.state.config,undefined);
});
test('callbacks reject a different state, host, path, or missing authorization code',()=>{
  const {api,redirect}=harness();
  for(const url of ['https://attacker.example/?code=a&state=state',redirect+'?code=a&state=wrong',redirect+'other?code=a&state=state',redirect+'?state=state'])assert.throws(()=>api.oauthCallback(url,redirect,'state'));
  assert.equal(api.oauthCallback(redirect+'?code=good&state=state',redirect,'state'),'good');
});
test('closing sign-in does not save a connection',async()=>{
  const h=harness();h.browser.identity.launchWebAuthFlow=async()=>{throw new Error('window closed');};
  await assert.rejects(h.api.githubSignIn(),/closed/);assert.equal(h.state.githubAuth,undefined);
});
test('refresh is shared across simultaneous API requests',async()=>{
  const h=harness({githubAuth:{token:'expired',userId:42,login:'alice',expiresAt:1,refreshToken:'managed-refresh',refreshExpiresAt:Date.now()+100000}});
  const [a,b]=await Promise.all([h.api.githubAccess(),h.api.githubAccess()]);
  assert.equal(a.token,'managed-token');assert.equal(b.token,'managed-token');assert.equal(h.calls.filter(c=>c.url).length,1);
});
test('a revoked or expired refresh credential asks for reconnect',async()=>{
  const h=harness({githubAuth:{expiresAt:1,refreshExpiresAt:1,refreshToken:'expired'}});
  await assert.rejects(h.api.githubAccess(),/reconnect/);assert.equal(h.state.githubAuthError,true);
});
test('a missing publisher configuration is reported before opening GitHub',async()=>{
  const h=harness({}, {LEETSYNC_OAUTH:{clientId:'',serviceUrl:''}});
  assert.equal(h.api.oauthReady(),false);await assert.rejects(h.api.githubSignIn(),/publisher/);assert.equal(h.calls.length,0);
});
test('copied example publisher values never enable the GitHub button',()=>{
  const h=harness({}, {LEETSYNC_OAUTH:{clientId:'YOUR_PUBLIC_CLIENT_ID',serviceUrl:'https://YOUR-SERVICE.workers.dev/'}});
  assert.equal(h.api.oauthReady(),false);
});
test('signing into a different GitHub account cannot redirect an existing collection',async()=>{
  const h=harness({config:{authMethod:'oauth',githubUserId:99},githubAuth:{userId:99}});
  await assert.rejects(h.api.githubSignIn(),/connected to this collection/);assert.equal(h.state.githubAuth.userId,99);
});
