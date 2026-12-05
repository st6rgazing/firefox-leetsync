"use strict";
(() => {
  const publicConfig = () => globalThis.LEETSYNC_OAUTH || {};
  let signingIn = null, refreshing = null, generation = 0;
  function settings() {
    const value = publicConfig();
    if(/YOUR[_-]|PLACEHOLDER|REPLACE[_-]/i.test(`${value.clientId} ${value.serviceUrl}`))throw new Error("GitHub sign-in still contains example publisher settings. Finish the one-time app registration first.");
    if (!/^[A-Za-z0-9_]{8,100}$/.test(value.clientId || "")) throw new Error("GitHub sign-in is not enabled in this build yet. The publisher needs to finish the one-time app registration.");
    const service = new URL(value.serviceUrl);
    if (service.protocol !== "https:" || service.username || service.password || service.search || service.hash || service.pathname !== "/") throw new Error("The GitHub sign-in service is not configured correctly.");
    return { clientId: value.clientId, serviceUrl: service.origin };
  }
  function ready() { try { settings(); return true; } catch { return false; } }
  const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  async function proof() {
    const verifier = encode(crypto.getRandomValues(new Uint8Array(64)));
    const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
    const state = encode(crypto.getRandomValues(new Uint8Array(32)));
    return { verifier, challenge, state };
  }
  function callback(result, redirect, state) {
    const received = new URL(result), expected = new URL(redirect);
    if (received.origin !== expected.origin || received.pathname !== expected.pathname || received.hash || received.searchParams.get("state") !== state) throw new Error("GitHub returned an invalid sign-in response. Please reconnect.");
    if (received.searchParams.get("error")) throw new Error("GitHub authorization was declined. You can try connecting again.");
    const code = received.searchParams.get("code");
    if (!code || !/^[A-Za-z0-9_-]{1,512}$/.test(code)) throw new Error("GitHub did not return a valid authorization code.");
    return code;
  }
  async function exchange(path, payload) {
    const { clientId, serviceUrl } = settings();
    const response = await fetch(`${serviceUrl}${path}`, {
      method: "POST", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(25000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, clientId })
    });
    if (!response.ok) {
      const error=new Error(response.status === 400 ? "Your GitHub authorization expired or was revoked. Please reconnect GitHub." : "GitHub sign-in is temporarily unavailable. Please try again shortly.");
      error.reconnect=response.status===400;throw error;
    }
    const data = await response.json();
    if (typeof data.access_token !== "string" || !data.access_token || data.token_type?.toLowerCase() !== "bearer") throw new Error("GitHub did not return a valid sign-in credential. Please reconnect.");
    if (path === "/exchange" && !String(data.scope || "").split(/[ ,]+/).includes("repo")) throw new Error("Repository access was not granted. Please reconnect and approve the GitHub request.");
    return data;
  }
  function credentials(data) {
    return { token: data.access_token, refreshToken: data.refresh_token || null,
      expiresAt: data.expires_in ? Date.now()+Number(data.expires_in)*1000 : null,
      refreshExpiresAt: data.refresh_token_expires_in ? Date.now()+Number(data.refresh_token_expires_in)*1000 : null };
  }
  async function signIn() {
    if (signingIn) return signingIn;
    signingIn = (async () => {
      const startedAt = generation;
      const { clientId } = settings(), redirect = browser.identity.getRedirectURL();
      const { verifier, challenge, state } = await proof();
      const url = new URL("https://github.com/login/oauth/authorize");
      url.search = new URLSearchParams({ client_id:clientId, redirect_uri:redirect, scope:"repo offline_access", state,
        code_challenge:challenge, code_challenge_method:"S256" }).toString();
      let result;
      try { result = await browser.identity.launchWebAuthFlow({ url:url.href, interactive:true }); }
      catch { throw new Error("GitHub sign-in was closed or could not finish. Choose Connect GitHub to try again."); }
      const code = callback(result,redirect,state);
      const data = await exchange("/exchange", {code,codeVerifier:verifier,redirectUri:redirect});
      // Bind every authorization to the account GitHub actually returned.
      const user = await LeetSync.github({token:data.access_token},"/user");
      if (typeof user.login !== "string" || !user.id) throw new Error("GitHub could not confirm your account.");
      const auth = { ...credentials(data), login:user.login, userId:user.id, scope:data.scope, method:"oauth", connectedAt:Date.now() };
      const {config:existing,pending=[]}=await browser.storage.local.get(["config","pending"]);
      if(existing && pending.length && existing.authMethod !== "oauth") throw new Error("Finish queued uploads or disconnect the existing GitHub connection before signing in.");
      if(existing?.authMethod === "oauth" && existing.githubUserId && existing.githubUserId !== auth.userId) throw new Error("Sign back into the GitHub account connected to this collection, or disconnect it first.");
      if(startedAt !== generation) throw new Error("GitHub sign-in was cancelled.");
      await browser.storage.local.set({githubAuth:auth,githubAuthError:false});
      return {login:auth.login};
    })();
    try { return await signingIn; } finally { signingIn = null; }
  }
  async function access() {
    const {githubAuth:auth,githubAuthError}=await browser.storage.local.get(["githubAuth","githubAuthError"]);
    if (!auth) throw new Error("Connect GitHub to start syncing.");
    if(githubAuthError)throw new Error("Reconnect GitHub in Connection settings to resume automatic syncing.");
    if (!auth.expiresAt || auth.expiresAt > Date.now()+60000) return auth;
    if (refreshing) return refreshing;
    refreshing=(async()=>{
      const startedAt=generation;
      if(!auth.refreshToken || (auth.refreshExpiresAt && auth.refreshExpiresAt <= Date.now())) {const error=new Error("Your GitHub connection has expired. Please reconnect.");error.reconnect=true;throw error;}
      const data=await exchange("/refresh",{refreshToken:auth.refreshToken});
      const user=await LeetSync.github({token:data.access_token},"/user");
      if(user.id !== auth.userId) throw new Error("GitHub returned a different account. Please reconnect.");
      const updated={...auth,...credentials(data)};
      if(startedAt !== generation) throw new Error("GitHub was disconnected.");
      await browser.storage.local.set({githubAuth:updated});
      return updated;
    })();
    try {return await refreshing;} catch(error) {if(error.reconnect)await browser.storage.local.set({githubAuthError:true});throw error;} finally {refreshing=null;}
  }
  async function connection(config) {
    if(config?.authMethod !== "oauth") return config;
    const auth=await access();
    if(auth.userId !== config.githubUserId) throw new Error("Reconnect the GitHub account that owns this collection.");
    return {...config,token:auth.token};
  }
  async function forget() {generation++;await browser.storage.local.remove(["githubAuth","githubAuthError"]);}
  async function reconnectRequired(){await browser.storage.local.set({githubAuthError:true});}
  Object.assign(LeetSync,{oauthReady:ready,oauthProof:proof,oauthCallback:callback,githubSignIn:signIn,githubAccess:access,githubConnection:connection,githubForget:forget,githubReconnectRequired:reconnectRequired});
})();
