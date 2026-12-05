// OAuth exchange only: no database, account sessions, submission data, or request logging.
const headers = {"Content-Type":"application/json","Cache-Control":"no-store","Pragma":"no-cache",
  "Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type"};
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers});
export default {
  async fetch(request,env) {
    const path=new URL(request.url).pathname;
    if(path==="/health" && request.method==="GET") return json({ok:!!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.EXTENSION_REDIRECT_URI)});
    if(!["/exchange","/refresh"].includes(path)) return json({error:"not_found"},404);
    if(request.method==="OPTIONS") return new Response(null,{status:204,headers});
    if(request.method!=="POST") return json({error:"method_not_allowed"},405);
    if(!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.EXTENSION_REDIRECT_URI) return json({error:"not_configured"},503);
    if(!request.headers.get("Content-Type")?.startsWith("application/json")) return json({error:"invalid_request"},400);
    // Bound body consumption even when Content-Length is absent or misleading.
    let body;
    try {
      const reader=request.body?.getReader();
      if(!reader) return json({error:"invalid_request"},400);
      const chunks=[];let length=0;
      while(true) {const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>8192){await reader.cancel();return json({error:"request_too_large"},413);}chunks.push(value);}
      const bytes=new Uint8Array(length);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
      body=JSON.parse(new TextDecoder().decode(bytes));
    } catch {return json({error:"invalid_request"},400);}
    if(!body || typeof body!=="object" || Array.isArray(body) || body.clientId!==env.GITHUB_CLIENT_ID) return json({error:"invalid_client"},400);
    const params={client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET};
    if(path==="/exchange") {
      if(body.redirectUri!==env.EXTENSION_REDIRECT_URI || !/^[A-Za-z0-9_-]{1,512}$/.test(body.code || "") || !/^[A-Za-z0-9._~-]{43,128}$/.test(body.codeVerifier || "")) return json({error:"invalid_request"},400);
      Object.assign(params,{code:body.code,code_verifier:body.codeVerifier,redirect_uri:env.EXTENSION_REDIRECT_URI});
    } else {
      if(typeof body.refreshToken!=="string" || !/^[A-Za-z0-9_]{10,1024}$/.test(body.refreshToken)) return json({error:"invalid_request"},400);
      Object.assign(params,{grant_type:"refresh_token",refresh_token:body.refreshToken});
    }
    try {
      const response=await fetch("https://github.com/login/oauth/access_token",{
        method:"POST",headers:{Accept:"application/json","Content-Type":"application/x-www-form-urlencoded","User-Agent":"LeetSync-Firefox/0.2.0"},body:new URLSearchParams(params).toString(),redirect:"manual",signal:AbortSignal.timeout(20000)
      });
      if(!response.ok)return json({error:"provider_unavailable"},502);
      const data=await response.json();
      if(data.error || typeof data.access_token!=="string")return json({error:"authorization_failed"},400);
      // Return only credentials needed by the client; never echo upstream errors or app secrets.
      const result={};
      for(const key of ["access_token","token_type","scope","expires_in","refresh_token","refresh_token_expires_in"])if(data[key]!==undefined)result[key]=data[key];
      return json(result);
    } catch {return json({error:"provider_unavailable"},502);}
  }
};
