"use strict";
let chain = Promise.resolve();
function serial(task) {
  const job = chain.then(task);
  chain = job.catch(() => {});
  return job;
}
async function badge(text, color = "#285b48") {
  await browser.action.setBadgeText({ text });
  await browser.action.setBadgeBackgroundColor({ color });
}
async function drain() {
  const { config, pending: storedPending = [], history = [], progressDirty: storedDirty } = await browser.storage.local.get(["config", "pending", "history", "progressDirty"]);
  if (!config?.enabled) return { paused: true };
  const pending = storedPending.filter(a => a.statusCode === 10 || config.syncAttempts === true);
  const progressDirty = storedDirty || pending.length !== storedPending.length;
  if (pending.length !== storedPending.length) await browser.storage.local.set({pending,progressDirty:true});
  if(!pending.length && progressDirty) {
    try {
      const {attempts=[],profile}=await browser.storage.local.get(["attempts","profile"]);
      await LeetSync.publish(config,null,attempts,profile);
      await browser.storage.local.set({progressDirty:false,lastError:null});
      await browser.alarms.clear("retry");await badge("");
      return {updated:true};
    } catch(error) {
      await browser.storage.local.set({lastError:error.message});
      await browser.alarms.create("retry",{delayInMinutes:2});
      await badge("!","#a44b35");return {queued:true,error:error.message};
    }
  }
  if(!pending.length)return {count:0};
  await badge("…");
  const queue = [...pending];
  let count = 0;
  while (queue.length) {
    const item = queue[0];
    try {
      const { attempts = [], profile } = await browser.storage.local.get(["attempts", "profile"]);
      const tracked = attempts.find(a => a.id === item.id);
      if (tracked) tracked.uploadedTo = destination(config);
      const result = await LeetSync.publish(config, item, attempts, profile);
      await browser.storage.local.set({ attempts });
      history.unshift({ id: item.id, title: item.title, at: Date.now(), path: result.path, unchanged: result.unchanged,
        url: `https://github.com/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/blob/${encodeURIComponent(config.branch)}/${result.path.split("/").map(encodeURIComponent).join("/")}` });
      queue.shift(); count++;
      await browser.storage.local.set({ pending: queue, history: history.slice(0, 200), lastError: null, progressDirty:false });
    } catch (error) {
      await browser.storage.local.set({ lastError: error.message });
      await browser.alarms.create("retry", { delayInMinutes: 2 });
      await badge("!", "#a44b35");
      return { queued: true, error: error.message, count };
    }
  }
  await browser.alarms.clear("retry");
  await badge("✓");
  return { count };
}
const destination = config => `${config.owner}/${config.repo}/${config.branch}/${config.directory}`;
async function automaticSetup() {
  const {config,setupIntent,githubAuth,leetcodeConnection}=await browser.storage.local.get(["config","setupIntent","githubAuth","leetcodeConnection"]);
  if(config || !setupIntent || !githubAuth || !leetcodeConnection?.connected || Date.now()-leetcodeConnection.checkedAt>120000)return;
  await browser.storage.local.set({setupState:{working:true}});
  try {
    const result=await LeetSync.defaultCollection();
    await browser.storage.local.set({config:result.config,progressDirty:true,lastError:null,setupIntent:false,setupState:{ready:true}});
    await browser.alarms.create("retry",{delayInMinutes:1});
    const tabs=await browser.tabs.query({url:"https://leetcode.com/*"});
    for(const tab of tabs)void browser.tabs.sendMessage(tab.id,{type:"CONNECTION_READY"}).catch(()=>{});
  } catch(error) {
    await browser.storage.local.set({setupIntent:false,setupState:{error:error.message}});
  }
}
async function checkAccount(username) {
  if (typeof username !== "string" || !username.trim()) throw new Error("Sign in to LeetCode first.");
  const { trackedUsername } = await browser.storage.local.get("trackedUsername");
  if (trackedUsername && trackedUsername !== username) throw new Error(`This library belongs to ${trackedUsername}. Switch back to that LeetCode account, or export and reset your local library in the dashboard.`);
  await browser.storage.local.set({ trackedUsername: username });
}
async function record(raw) {
  const item = LeetSync.submission(raw);
  await checkAccount(raw.username);
  const { config, attempts = [], pending = [] } = await browser.storage.local.get(["config", "attempts", "pending"]);
  const existing = attempts.find(a => a.id === item.id);
  if (existing && (!config || existing.uploadedTo === destination(config) || pending.some(a => a.id === item.id))) return { duplicate: true };
  const { code, ...metadata } = item;
  if (existing) Object.assign(existing, metadata);
  else attempts.unshift(metadata);
  const shouldSync = !!config && (item.statusCode === 10 || config.syncAttempts);
  if (shouldSync) pending.push(item);
  await browser.storage.local.set({ attempts, pending, progressDirty:true });
  await browser.alarms.create("retry", { delayInMinutes: 1 });
  if (shouldSync) {
    return drain();
  }
  return { tracked: true };
}
async function handle(message, sender) {
  // Settings and dashboard open in tabs, so trust is the extension's own origin, not the absence of a tab.
  const internal = sender.id === browser.runtime.id && sender.url?.startsWith(browser.runtime.getURL(""));
  const leetcode = sender.tab && sender.id === browser.runtime.id && sender.url?.startsWith("https://leetcode.com/");
  if (message?.type === "SYNC_SUBMISSION") {
    if (!leetcode) throw new Error("Untrusted submission source.");
    return serial(() => record(message.submission));
  }
  if (message?.type === "SAVE_PROFILE") {
    if (!leetcode) throw new Error("Untrusted profile source.");
    const p = message.profile;
    if (!p || typeof p.username !== "string" || !Array.isArray(p.counts)) throw new Error("Invalid profile.");
    return serial(async()=>{
    await checkAccount(p.username);
    const {profile:old,progressDirty}=await browser.storage.local.get(["profile","progressDirty"]);
    const changed=!old || old.username!==p.username || JSON.stringify(old.counts)!==JSON.stringify(p.counts);
    await browser.storage.local.set({progressDirty:!!progressDirty || changed, leetcodeConnection:{username:p.username,connected:true,checkedAt:Date.now()}, profile: { username: p.username.slice(0, 50),
      counts: p.counts.filter(c => ["All", "Easy", "Medium", "Hard"].includes(c.difficulty)).map(c => ({ difficulty: c.difficulty, count: Number(c.count) || 0, submissions: Number(c.submissions) || 0 })), at: Date.now() } });
    if(changed)await browser.alarms.create("retry",{delayInMinutes:1});
    void serial(automaticSetup).catch(()=>{});
    return { saved: true };
    });
  }
  if(message?.type === "LEETCODE_SIGNED_OUT") {
    if(!leetcode)throw new Error("Untrusted request.");
    await browser.storage.local.set({leetcodeConnection:{connected:false,checkedAt:Date.now()}});
    return {signedOut:true};
  }
  if (message?.type === "IMPORT_BATCH") {
    if (!leetcode || !Array.isArray(message.attempts) || message.attempts.length > 50) throw new Error("Invalid import batch.");
    return serial(async () => {
      await checkAccount(message.username);
      const { attempts = [] } = await browser.storage.local.get("attempts");
      const ids = new Set(attempts.map(a=>a.id));
      let added = 0;
      for (const raw of message.attempts) {
        const {code,...item} = LeetSync.submission({...raw,code:"metadata import"});
        if (!ids.has(item.id)) { attempts.push(item); ids.add(item.id); added++; }
      }
      attempts.sort((a,b)=>b.timestamp-a.timestamp);
      await browser.storage.local.set({attempts,...(added?{progressDirty:true}:{})});
      if(added)await browser.alarms.create("retry",{delayInMinutes:1});
      return {added};
    });
  }
  if (!internal) throw new Error("Untrusted request.");
  if(message.type === "CONNECTION_STATUS")return LeetSync.connectionStatus();
  if(message.type === "GITHUB_LOGIN") {
    const result=await LeetSync.githubSignIn();
    const {config}=await browser.storage.local.get("config");
    if(!config)await browser.storage.local.set({setupIntent:true,setupState:null});
    await LeetSync.connectLeetCode(false);
    await serial(automaticSetup);
    return result;
  }
  if(message.type === "LIST_REPOSITORIES")return LeetSync.listRepositories(message.page || 1);
  if(message.type === "CONNECT_LEETCODE") {
    const {config,githubAuth}=await browser.storage.local.get(["config","githubAuth"]);
    if(!config && githubAuth)await browser.storage.local.set({setupIntent:true,setupState:null});
    return LeetSync.connectLeetCode();
  }
  if(message.type === "CHECK_LEETCODE")return LeetSync.connectLeetCode(false);
  if(message.type === "START_SYNC")return serial(async()=>{
    const result=await LeetSync.prepareCollection(message.collection || {});
    await browser.storage.local.set({config:result.config,lastError:null,progressDirty:true,setupIntent:false,setupState:{ready:true}});
    await browser.alarms.create("retry",{delayInMinutes:1});
    await badge("");
    const tabs=await browser.tabs.query({url:"https://leetcode.com/*"});
    for(const tab of tabs)void browser.tabs.sendMessage(tab.id,{type:"CONNECTION_READY"}).catch(()=>{});
    return {started:true,url:result.url};
  });
  if (message.type === "UPDATE_ATTEMPT_VISIBILITY") return serial(async () => {
    if (typeof message.includeAttempts !== "boolean") throw new Error("Choose whether to share unsuccessful attempts.");
    const {config,pending=[]}=await browser.storage.local.get(["config","pending"]);
    if (!config) throw new Error("Connect GitHub before changing sharing preferences.");
    config.syncAttempts=message.includeAttempts;
    await browser.storage.local.set({config,pending:pending.filter(a=>a.statusCode===10 || message.includeAttempts),progressDirty:true});
    await browser.alarms.create("retry",{delayInMinutes:1});
    return {saved:true};
  });
  if (message.type === "RESET_LIBRARY") return serial(async () => {
    const { importState } = await browser.storage.local.get("importState");
    if (importState?.running && Date.now() - importState.at < 120000) throw new Error("Stop the history import before resetting your library.");
    await browser.storage.local.remove(["attempts", "profile", "trackedUsername", "leetcodeConnection", "importState", "pending", "lastError", "history", "progressDirty"]);
    await browser.alarms.clear("retry");
    return { reset: true };
  });
  if (message.type === "PUBLISH_PROGRESS") return serial(async () => {
    const {config,attempts = [],profile} = await browser.storage.local.get(["config","attempts","profile"]);
    if (!config) throw new Error("Connect GitHub in settings first.");
    if (!config.enabled) throw new Error("Resume GitHub sync before publishing.");
    await LeetSync.publish(config,null,attempts,profile);
    return {published:true};
  });
  if (message.type === "SAVE_CONFIG") return serial(async () => {
    const { config: old, pending = [] } = await browser.storage.local.get(["config", "pending"]);
    const config = await LeetSync.verify(LeetSync.settings({ ...message.config, token: message.config.token || old?.token }));
    if (old && pending.length && ["owner", "repo", "branch", "directory"].some(k => old[k] !== config[k])) {
      throw new Error("Wait for queued uploads to finish, or disconnect before changing the destination.");
    }
    await browser.storage.local.set({ config, lastError: null, progressDirty:true });
    if (pending.length || config.enabled) await browser.alarms.create("retry", { delayInMinutes: 1 });
    await badge("");
    return { connected: true, branch: config.branch };
  });
  if (message.type === "TOGGLE") return serial(async () => {
    const { config } = await browser.storage.local.get("config");
    if (!config) throw new Error("Connect a repository first.");
    config.enabled = !config.enabled;
    await browser.storage.local.set({ config });
    if (config.enabled) await browser.alarms.create("retry", { delayInMinutes: 1 });
    await badge(config.enabled ? "" : "Ⅱ");
    return { enabled: config.enabled };
  });
  if (message.type === "RETRY") return serial(drain);
  if (message.type === "DISCONNECT") return serial(async () => {
    if(LeetSync.githubForget)await LeetSync.githubForget();
    await browser.storage.local.remove(["config", "pending", "lastError", "setupIntent", "setupState"]);
    await browser.alarms.clear("retry");
    await badge("");
    return { disconnected: true };
  });
  throw new Error("Unknown request.");
}
browser.runtime.onMessage.addListener((message, sender) => handle(message, sender).then(
  result => ({ ok: true, ...result }), error => ({ ok: false, error: error.message })
));
browser.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === "retry") void serial(drain).catch(() => {});
});
// Observe submission-check URLs without reading or modifying response bodies.
browser.webRequest.onCompleted.addListener(details => {
  if (details.tabId < 0) return;
  const id = new URL(details.url).pathname.match(/\/submissions\/(?:detail\/)?(\d+)\/(?:v2\/)?check\/?$/)?.[1];
  if (id) void browser.tabs.sendMessage(details.tabId, { type: "CAPTURE_SUBMISSION", id }).catch(() => {});
}, { urls: ["https://leetcode.com/submissions/*/check/*", "https://leetcode.com/submissions/*/check/"] });
browser.runtime.onStartup.addListener(() => { void browser.alarms.create("retry", { delayInMinutes: 1 }); });
browser.runtime.onInstalled.addListener(details=>{
  if(details.reason === "install")void browser.runtime.openOptionsPage();
});
