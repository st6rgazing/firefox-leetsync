"use strict";
(() => {
  async function repositories(page = 1) {
    if(!Number.isInteger(page) || page<1 || page>100)throw new Error("Invalid repository page.");
    const auth=await LeetSync.githubAccess();
    const rows=await LeetSync.github({token:auth.token},`/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`);
    return {repositories:rows.filter(r=>!r.archived && r.permissions?.push).map(r=>({owner:r.owner.login,name:r.name,private:r.private})),hasMore:rows.length===100};
  }
  async function prepareCollection(input) {
    const auth=await LeetSync.githubAccess();
    const mode=input.mode;
    if(!["create","existing"].includes(mode))throw new Error("Choose where your solutions should be saved.");
    const config=LeetSync.settings({owner:mode==="create"?auth.login:input.owner,repo:input.repo || "leetcode-solutions",directory:input.directory || "LeetSync",
      branch:input.branch || "",enabled:true,syncAttempts:input.syncAttempts===true,authMethod:"oauth",githubUserId:auth.userId});
    const {config:old,pending=[]}=await browser.storage.local.get(["config","pending"]);
    if(old && pending.length && ["owner","repo","directory"].some(k=>old[k]!==config[k]))throw new Error("Let queued uploads finish before changing your collection.");
    const endpoint=`/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
    let repo=await LeetSync.github(config,endpoint,{allowMissing:true});
    if(mode==="create") {
      if(repo)throw new Error("That repository already exists. Choose it under Use an existing repository.");
      repo=await LeetSync.github(config,"/user/repos",{method:"POST",body:JSON.stringify({name:config.repo,private:input.private!==false,auto_init:true,description:"My LeetCode solutions, practice history, and progress."})});
    } else if(!repo)throw new Error("This repository is unavailable to your GitHub account.");
    if(repo.archived || repo.permissions?.push===false)throw new Error("Choose an active repository you can write to.");
    const verified=await LeetSync.verify(config);
    if(old && pending.length && old.branch!==verified.branch)throw new Error("Let queued uploads finish before changing the collection branch.");
    return {config:{...verified,private:repo.private===true},url:`https://github.com/${verified.owner}/${verified.repo}`};
  }
  async function connectLeetCode(interactive = true) {
    const tabs=await browser.tabs.query({url:"https://leetcode.com/*"});
    for(const tab of tabs) {
      try {
        const result=await browser.tabs.sendMessage(tab.id,{type:"REFRESH_PROFILE"});
        if(result?.ok) {if(interactive)await browser.tabs.update(tab.id,{active:true});return {connected:true};}
      } catch { /* A tab loaded before installation may not have a content script yet. */ }
    }
    if(interactive) {
      // Opening the regular sign-in page keeps passwords entirely on LeetCode.
      const url="https://leetcode.com/accounts/login/?next=/problemset/";
      const tab=tabs.find(t=>t.url?.includes("/accounts/login"));
      if(tab)await browser.tabs.update(tab.id,{active:true});
      else await browser.tabs.create({url});
    }
    return {waiting:true};
  }
  async function status() {
    const {githubAuth,githubAuthError,config,leetcodeConnection,setupState}=await browser.storage.local.get(["githubAuth","githubAuthError","config","leetcodeConnection","setupState"]);
    return {oauthReady:LeetSync.oauthReady(),github:githubAuth?{login:githubAuth.login,needsReconnect:!!githubAuthError}:config?{login:config.owner,legacy:true}:null,
      leetcode:leetcodeConnection || null,setup:setupState || null,collection:config?{owner:config.owner,repo:config.repo,enabled:config.enabled,private:config.private,directory:config.directory,branch:config.branch,syncAttempts:config.syncAttempts}:null};
  }
  async function defaultCollection() {
    const auth=await LeetSync.githubAccess();
    const existing=await LeetSync.github({token:auth.token},`/repos/${encodeURIComponent(auth.login)}/leetcode-solutions`,{allowMissing:true});
    if(existing && !existing.private)throw new Error("Your existing leetcode-solutions repository is public. Choose it explicitly or use a different name in Collection preferences.");
    return prepareCollection({mode:existing?"existing":"create",owner:auth.login,repo:"leetcode-solutions",private:true});
  }
  Object.assign(LeetSync,{listRepositories:repositories,prepareCollection,defaultCollection,connectLeetCode,connectionStatus:status});
})();
