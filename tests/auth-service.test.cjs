const test=require('node:test');
const assert=require('node:assert/strict');
const worker=import('../auth-service/worker.mjs').then(m=>m.default);
const env={GITHUB_CLIENT_ID:'test-client',GITHUB_CLIENT_SECRET:'server-only-secret',EXTENSION_REDIRECT_URI:'https://extension.example/'};
const payload={clientId:env.GITHUB_CLIENT_ID,code:'valid-code',codeVerifier:'a'.repeat(64),redirectUri:env.EXTENSION_REDIRECT_URI};
const request=(path,body=payload,method='POST')=>new Request('https://auth.example'+path,{method,headers:{'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
test('exchange rejects mismatched callbacks, invalid clients, and missing PKCE',async()=>{
  const service=await worker;
  for(const body of [null,[],{...payload,clientId:'another-app'},{...payload,redirectUri:'https://attacker.example/'},{...payload,codeVerifier:''}]) {
    const result=await service.fetch(request('/exchange',body),env);
    assert.equal(result.status,400);assert.ok(!(await result.text()).includes(env.GITHUB_CLIENT_SECRET));
  }
});
test('exchange sends the app secret only to GitHub and returns limited fields',async()=>{
  const original=global.fetch;let forwarded;
  global.fetch=async(url,options)=>{
    assert.equal(url,'https://github.com/login/oauth/access_token');assert.equal(options.redirect,'manual');
    assert.equal(options.headers['User-Agent'],'LeetSync-Firefox/0.2.0');
    forwarded=Object.fromEntries(new URLSearchParams(options.body));
    return Response.json({access_token:'managed-token',token_type:'bearer',scope:'repo',unexpected:'discard this'});
  };
  try {
    const result=await (await worker).fetch(request('/exchange'),env),data=await result.json();
    assert.equal(forwarded.client_secret,env.GITHUB_CLIENT_SECRET);assert.equal(forwarded.code_verifier,payload.codeVerifier);
    assert.deepEqual(data,{access_token:'managed-token',token_type:'bearer',scope:'repo'});
    assert.equal(result.headers.get('Cache-Control'),'no-store');
  } finally {global.fetch=original;}
});
test('refresh credentials use the refresh grant without exposing upstream errors',async()=>{
  const original=global.fetch;
  global.fetch=async(url,options)=>{
    assert.equal(new URLSearchParams(options.body).get('grant_type'),'refresh_token');
    return Response.json({error:'bad_refresh_token',error_description:env.GITHUB_CLIENT_SECRET});
  };
  try {
    const result=await (await worker).fetch(request('/refresh',{clientId:env.GITHUB_CLIENT_ID,refreshToken:'ghr_example_refresh_token'}),env);
    assert.equal(result.status,400);assert.deepEqual(await result.json(),{error:'authorization_failed'});
  }finally{global.fetch=original;}
});
test('service handles preflight, unknown routes, missing configuration, and oversized bodies',async()=>{
  const service=await worker;
  assert.equal((await service.fetch(request('/exchange',null,'OPTIONS'),env)).status,204);
  assert.equal((await service.fetch(request('/unknown',null,'GET'),env)).status,404);
  assert.equal((await service.fetch(request('/exchange'),{})).status,503);
  assert.equal((await service.fetch(request('/exchange',{padding:'x'.repeat(9000)}),env)).status,413);
});
test('provider redirects are rejected without following them',async()=>{
  const original=global.fetch;let calls=0;
  global.fetch=async(url,options)=>{calls++;assert.equal(options.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://untrusted.example/'}});};
  try {
    const result=await (await worker).fetch(request('/exchange'),env);
    assert.equal(result.status,502);assert.equal(calls,1);
  }finally{global.fetch=original;}
});
