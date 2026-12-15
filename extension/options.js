"use strict";
let connection, repositoryPage=1, repositories=[], loadingRepositories=false, repositoriesLoaded=false, loadedPreferences=false;
const mode = () => document.querySelector('input[name="repository-mode"]:checked').value;
function repositoryFields() {
  const creating=mode()==="create";
  $("create-fields").hidden=!creating;$("existing-fields").hidden=creating;
  $("new-repo").required=creating;$("repository").required=!creating;
}
async function loadRepositories(reset=false) {
  if(loadingRepositories)return;
  loadingRepositories=true;
  if(reset){repositoryPage=1;repositories=[];repositoriesLoaded=false;$("repository").replaceChildren(el("option","Choose a repository"));$("repository").firstChild.value="";}
  $("repos-message").textContent="Loading your repositories…";
  try {
    const result=await send({type:"LIST_REPOSITORIES",page:repositoryPage});
    const selected=$("repository").value;
    const known=new Set([...$("repository").options].map(option=>option.value));
    for(const repo of result.repositories){const key=`${repo.owner}/${repo.name}`;if(known.has(key))continue;repositories.push(repo);const option=el("option",`${key}${repo.private?" · private":""}`);option.value=key;$("repository").append(option);known.add(key);}
    if(selected)$("repository").value=selected;
    repositoryPage++;repositoriesLoaded=true;
    $("more-repos").hidden=!result.hasMore;
    $("repos-message").textContent=repositories.length?"Only repositories you can write to are shown.":"No writable repositories found. Create a new collection instead.";
  }catch(error){$("repos-message").textContent=error.message;$("more-repos").hidden=false;}
  finally{loadingRepositories=false;}
}
async function render() {
  $("host-access").hidden=await hasHosts();
  connection=await send({type:"CONNECTION_STATUS"});
  const github=connection.github,leetcode=connection.leetcode;
  if(connection.collection && !loadedPreferences) {
    const c=connection.collection,key=`${c.owner}/${c.repo}`;
    $("directory").value=c.directory || "LeetSync";$("branch").value=c.branch || "";$("syncAttempts").checked=!!c.syncAttempts;
    $("legacy-repo").value=`https://github.com/${key}`;
    document.querySelector('input[name="repository-mode"][value="existing"]').checked=true;
    if(![...$("repository").options].some(option=>option.value===key)){const option=el("option",key);option.value=key;$("repository").append(option);}
    $("repository").value=key;repositoryFields();loadedPreferences=true;
  }
  $("github-state").textContent=github?.needsReconnect?`Reconnect ${github.login} to resume syncing.`:github?`Connected as ${github.login}${github.legacy?" · existing token connection":""}`:"Sign in to save your solutions and progress.";
  $("github-check").hidden=!github || !!github.needsReconnect;$("publisher-note").hidden=connection.oauthReady || !!github;
  $("connect-github").hidden=!!github && !github.legacy && !github.needsReconnect;
  $("connect-github").textContent=github?.needsReconnect?"Reconnect GitHub":github?"Switch to GitHub sign-in":"Connect GitHub";
  $("connect-github").disabled=!connection.oauthReady;
  const signedIn=leetcode?.connected;
  $("leetcode-state").textContent=signedIn?`Connected as ${leetcode.username}`:"Sign in on LeetCode. This page will notice when you’re ready.";
  $("leetcode-check").hidden=!signedIn;$("connect-leetcode").hidden=!!signedIn;
  $("collection-fields").disabled=!github || !!github.legacy;
  $("save").disabled=!github || !!github.legacy || !signedIn;
  $("save-sharing").disabled=!connection.collection;
  $("ready-note").textContent=connection.setup?.working?"Setting up your private collection…":connection.setup?.error?connection.setup.error:connection.collection?`Sync ${connection.collection.enabled?"on":"paused"} · ${connection.collection.owner}/${connection.collection.repo}`:!github?"Connect your accounts. We’ll take care of the collection.":github.legacy?"Your existing connection continues syncing. Switch to GitHub sign-in when available.":!signedIn?"Sign in to LeetCode. Your collection will be set up automatically.":"Your accounts are connected. Your collection is being prepared.";
  $("ready-note").classList.toggle("error",!!connection.setup?.error);
  const collectionName=connection.collection?`${connection.collection.owner} / ${connection.collection.repo}`:`${github?.login || "you"} / leetcode-solutions`;
  $("default-collection").querySelector("strong").textContent=collectionName;
  $("collection-privacy").textContent=!connection.collection || connection.collection.private===true?"Private repository":connection.collection.private===false?"Public repository":"Repository";
  if(connection.collection)$("collection-state").textContent=connection.collection.enabled?"Connected. Your submissions sync automatically.":"Your collection is connected. Resume syncing from the toolbar.";
  $("save").textContent=connection.collection?"Update collection":"Start automatic syncing";
  $("disconnect").hidden=!github;
  $("repository-preview").textContent=`${github?.login || "you"} / ${connection.collection?.repo || "leetcode-solutions"}`;
  if(github && !github.legacy && !repositoriesLoaded && !loadingRepositories)void loadRepositories();
}
$("grant-access").onclick=()=>action($("grant-access"),async()=>{
  await requestHosts();
  notice("Access allowed. Reload any open LeetCode tabs so LeetSync can connect.");await render();
});
$("connect-github").onclick=()=>action($("connect-github"),async()=>{
  await requestHosts();
  notice("Waiting for GitHub authorization…");await send({type:"GITHUB_LOGIN"});
  repositoriesLoaded=false;await render();notice(connection.collection?"Your accounts are connected and automatic syncing is on.":"GitHub connected. Sign in to LeetCode and setup will finish automatically.");
});
$("connect-leetcode").onclick=()=>action($("connect-leetcode"),async()=>{
  await requestHosts();
  const result=await send({type:"CONNECT_LEETCODE"});
  notice(result.connected?"LeetCode connected.":"Finish signing in on LeetCode, then return here. Your account will connect automatically.");await render();
});
$("connect-form").onsubmit=event=>{
  event.preventDefault();
  void action($("save"),async()=>{
    notice("Preparing your collection…");
    const selected=$("repository").value.split("/");
    const collection={mode:mode(),repo:mode()==="create"?$("new-repo").value:selected[1],owner:selected[0],private:$("private-repo").checked,directory:$("directory").value,branch:$("branch").value,syncAttempts:$("syncAttempts").checked};
    await send({type:"START_SYNC",collection});
    notice("You’re connected. New submissions and progress now sync automatically.");
    await render();$("collection-state").textContent="Automatic syncing is on. You can get back to solving.";
    $("save").textContent="Update collection";
  });
};
$("save-sharing").onclick=()=>action($("save-sharing"),async()=>{
  const includeAttempts=$("syncAttempts").checked;
  await send({type:"UPDATE_ATTEMPT_VISIBILITY",includeAttempts});
  notice(includeAttempts?"Unsuccessful attempts will be included in future GitHub updates.":"Future GitHub updates will include accepted submissions only. Previously uploaded files and Git history remain.");
});
$("disconnect").onclick=()=>action($("disconnect"),async()=>{
  if(!confirm("Disconnect GitHub and discard queued code uploads? Your local history and existing GitHub files will stay."))return;
  await send({type:"DISCONNECT"});repositories=[];repositoriesLoaded=false;loadedPreferences=false;
  notice("GitHub disconnected. Local practice history is preserved.");await render();
});
$("legacy-form").onsubmit=event=>{
  event.preventDefault();void action($("legacy-save"),async()=>{
    await send({type:"SAVE_CONFIG",config:{repo:$("legacy-repo").value,token:$("legacy-token").value,directory:$("directory").value,branch:$("branch").value,syncAttempts:$("syncAttempts").checked}});
    $("legacy-token").value="";notice("Advanced connection saved. Automatic syncing is on.");await render();
  });
};
$("more-repos").onclick=()=>action($("more-repos"),()=>loadRepositories());
for(const input of document.querySelectorAll('input[name="repository-mode"]'))input.onchange=repositoryFields;
browser.storage.onChanged.addListener(()=>{void render().catch(error=>notice(error.message,true));});
window.addEventListener("focus",()=>{void send({type:"CHECK_LEETCODE"}).catch(()=>{});void render().catch(()=>{});});
repositoryFields();
void render().catch(error=>notice(error.message,true));
void send({type:"CHECK_LEETCODE"}).catch(()=>{});
