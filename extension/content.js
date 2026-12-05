"use strict";
(() => {
  const completed = new Set(), inFlight = new Map(), nextAttempt = new Map();
  const currentId = () => location.pathname.match(/\/submissions\/(?:detail\/)?(\d+)(?:\/|$)/)?.[1];
  async function graphql(query, variables = {}) {
    const csrf = document.cookie.split("; ").find(c => c.startsWith("csrftoken="))?.slice(10);
    const response = await fetch("/graphql/", {
      method: "POST", credentials: "same-origin", signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json", ...(csrf ? { "x-csrftoken": csrf } : {}) },
      body: JSON.stringify({ query, variables })
    });
    if (!response.ok) throw new Error("LeetCode could not load your data. Make sure you are signed in, then retry.");
    const payload = await response.json();
    if (payload.errors?.length) throw new Error("LeetCode could not return these details. Open your submission while signed in, then retry.");
    return payload.data;
  }
  async function signedInUser() {
    const user = (await graphql("query { userStatus { username isSignedIn } }"))?.userStatus;
    if (!user?.isSignedIn) {
      await browser.runtime.sendMessage({type:"LEETCODE_SIGNED_OUT"});
      throw new Error("Sign in to LeetCode first.");
    }
    return user.username;
  }
  async function details(id) {
    const data = (await graphql("query LeetSyncSubmission($submissionId: Int!) { submissionDetails(submissionId: $submissionId) { code statusCode timestamp runtimeDisplay memoryDisplay user { username } lang { name } question { title titleSlug difficulty topicTags { name } } } }", { submissionId: Number(id) }))?.submissionDetails;
    if (!data?.code) throw new Error("This submission is still judging or belongs to another account. Try again shortly.");
    const username = await signedInUser();
    if (data.user?.username && data.user.username !== username) throw new Error("Open a submission from your own LeetCode account.");
    return { username, id, statusCode: data.statusCode, code: data.code, language: data.lang.name,
      title: data.question.title, slug: data.question.titleSlug, difficulty: data.question.difficulty,
      topics: data.question.topicTags?.map(t=>t.name) || [], timestamp: Number(data.timestamp), runtime: data.runtimeDisplay, memory: data.memoryDisplay };
  }
  async function capture(id = currentId(), manual = false) {
    if (!id || !/^\d+$/.test(id)) {
      if (manual) throw new Error("Open one of your submission detail pages on LeetCode first.");
      return;
    }
    if (inFlight.has(id)) return inFlight.get(id);
    if (!manual && (completed.has(id) || Date.now() < (nextAttempt.get(id) || 0))) return;
    const job = (async () => {
      const submission = await details(id);
      // Refresh lifetime totals before generating the collection's statistics.
      try { await profile(); } catch { /* Local tracking still works if the profile query fails. */ }
      const result = await browser.runtime.sendMessage({ type: "SYNC_SUBMISSION", submission });
      if (!result.ok) throw new Error(result.error);
      completed.add(id);
      return result;
    })();
    inFlight.set(id, job);
    try { return await job; }
    finally { inFlight.delete(id); nextAttempt.set(id, Date.now() + 10000); }
  }
  async function profile() {
    const username = await signedInUser();
    const data = await graphql("query LeetSyncProfile($username: String!) { matchedUser(username: $username) { submitStatsGlobal { acSubmissionNum { difficulty count submissions } } } }", { username });
    const counts = data?.matchedUser?.submitStatsGlobal?.acSubmissionNum;
    if (!counts) throw new Error("LeetCode could not load your profile.");
    const result = await browser.runtime.sendMessage({ type: "SAVE_PROFILE", profile: { username, counts } });
    if (!result.ok) throw new Error(result.error);
    return result;
  }
  let importing = false, stopImport = false;
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  async function importHistory(backfill = false) {
    importing = true; stopImport = false;
    let offset = 0, lastKey = null, imported = 0;
    const cache = new Map();
    try {
      await profile();
      const username = await signedInUser();
      const old = await browser.storage.local.get("attempts");
      for (const a of old.attempts || []) if (a.difficulty !== "Unknown") cache.set(a.slug,{difficulty:a.difficulty,topics:a.topics || []});
      const status = {"Accepted":10,"Wrong Answer":11,"Memory Limit Exceeded":12,"Output Limit Exceeded":13,"Time Limit Exceeded":14,"Runtime Error":15,"Internal Error":16,"Compile Error":20};
      while (!stopImport) {
        await browser.storage.local.set({importState:{running:true,at:Date.now(),text:`Reading submissions ${offset+1}–${offset+20}… ${imported} added.`}});
        const data = (await graphql("query LeetSyncHistory($offset: Int!, $limit: Int!, $lastKey: String) { submissionList(offset: $offset, limit: $limit, lastKey: $lastKey) { lastKey hasNext submissions { id title titleSlug statusDisplay lang timestamp runtime memory } } }",{offset,limit:20,lastKey}))?.submissionList;
        if (!data || !Array.isArray(data.submissions)) throw new Error("LeetCode could not return your submission history.");
        const batch = [];
        for (const a of data.submissions) {
          if (stopImport) break;
          if (!status[a.statusDisplay]) continue;
          if (!cache.has(a.titleSlug)) {
            await pause(300);
            const q = (await graphql("query LeetSyncTopics($slug: String!) { question(titleSlug: $slug) { difficulty topicTags { name } } }",{slug:a.titleSlug}))?.question;
            cache.set(a.titleSlug,{difficulty:q?.difficulty || "Unknown",topics:q?.topicTags?.map(t=>t.name) || []});
          }
          batch.push({id:String(a.id),title:a.title,slug:a.titleSlug,statusCode:status[a.statusDisplay],language:a.lang,timestamp:Number(a.timestamp),runtime:a.runtime,memory:a.memory,...cache.get(a.titleSlug)});
        }
        const saved = await browser.runtime.sendMessage({type:"IMPORT_BATCH",attempts:batch,username});
        if (!saved.ok) throw new Error(saved.error);
        imported += saved.added;
        if (backfill) {
          const { config } = await browser.storage.local.get("config");
          if (!config) throw new Error("Connect GitHub first to upload historical code. The imported metadata is saved.");
          if (!config.enabled) throw new Error("Resume GitHub sync before importing historical code.");
          for (const item of batch) {
            if (stopImport) break;
            if (item.statusCode !== 10 && !config.syncAttempts) continue;
            await browser.storage.local.set({ importState: { running: true, at: Date.now(), text: `Saving ${item.title} to GitHub… ${imported} history entries added.` } });
            const result = await browser.runtime.sendMessage({ type: "SYNC_SUBMISSION", submission: await details(item.id) });
            if (!result.ok) throw new Error(result.error);
            if (result.queued) throw new Error(result.error + " Queued code is preserved for retry.");
            await pause(300);
          }
        }
        if (!data.hasNext || !data.submissions.length) break;
        const next = data.lastKey;
        if (next && next === lastKey) throw new Error("LeetCode repeated a history page. Restart the import to continue safely.");
        lastKey = next; offset += data.submissions.length;
        await pause(700);
      }
      await browser.storage.local.set({importState:{running:false,at:Date.now(),text:`${stopImport ? "Import stopped" : "History imported"}. ${imported} submissions added. Existing entries were preserved.`}});
    } catch(error) {
      await browser.storage.local.set({importState:{running:false,at:Date.now(),error:true,text:`Import paused: ${error.message} ${imported} submissions saved. Restart to continue without duplicates.`}});
    } finally { importing = false; }
  }
  browser.runtime.onMessage.addListener(message => {
    if(message?.type === "CONNECTION_READY") {
      completed.clear();
      void capture(currentId(),true).catch(()=>{});
      return Promise.resolve({ok:true});
    }
    if (message?.type === "IMPORT_HISTORY") {
      if (!importing) void importHistory(message.backfill === true);
      return Promise.resolve({ok:true,started:true});
    }
    if (message?.type === "STOP_IMPORT") { stopImport = true; return Promise.resolve({ok:true}); }
    let job;
    if (message?.type === "SYNC_CURRENT") job = capture(currentId(), true);
    else if (message?.type === "CAPTURE_SUBMISSION") {
      job = capture(message.id);
      // The first check request may finish before judging is complete.
      setTimeout(() => { void capture(message.id).catch(() => {}); }, 12000);
    } else if (message?.type === "REFRESH_PROFILE") job = profile();
    else return;
    return job.then(result => ({ ok: true, ...result }), error => ({ ok: false, error: error.message }));
  });
  setInterval(() => {
    if (document.visibilityState === "visible") void capture().catch(() => {});
  }, 2000);
  // Detect a normal LeetCode login automatically; no passwords or session-cookie setup.
  let checkingProfile=false;
  async function autoProfile() {
    if(checkingProfile || document.visibilityState!=="visible")return;
    checkingProfile=true;
    try {await profile();} catch { /* Keep the last known profile available offline. */ }
    finally {checkingProfile=false;}
  }
  document.addEventListener("visibilitychange",()=>{void autoProfile();});
  setInterval(()=>{void autoProfile();},45000);
  void autoProfile();
  void capture().catch(() => {});
})();
