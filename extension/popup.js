"use strict";
async function render() {
  const { config, attempts = [], pending = [], profile } = await browser.storage.local.get(["config", "attempts", "pending", "profile"]);
  const stats = LeetSync.stats(attempts);
  $("popup-date").textContent = new Date().toLocaleDateString(undefined,{month:"short",day:"numeric"});
  $("solved").textContent = profile?.counts.find(c => c.difficulty === "All")?.count ?? stats.solved;
  $("streak").textContent = stats.streak;
  $("attempts").textContent = stats.total;
  $("connection").textContent = config ? config.enabled ? `${config.owner}/${config.repo}` : "GitHub sync paused" : "Tracking locally · Connect GitHub in settings";
  $("toggle").hidden = !config;
  const allowed = await hasHosts();
  if (!allowed) $("connection").textContent = "Access to LeetCode is off · Allow it in settings";
  $("connect-accounts").hidden=!!config && allowed;
  $("sync-current").hidden=!config;
  $("toggle").textContent = config?.enabled ? "Pause sync" : "Resume sync";
  $("queue").textContent = pending.length ? `${pending.length} queued` : "";
  $("recent").replaceChildren(...(attempts.length ? attempts.slice(0,3).map(a => recentRow(a)) : [emptyActivity()]));
}
$("settings").onclick = () => browser.runtime.openOptionsPage();
$("connect-accounts").onclick = () => browser.runtime.openOptionsPage();
$("dashboard").onclick = () => browser.tabs.create({ url: browser.runtime.getURL("dashboard.html") });
$("toggle").onclick = () => action($("toggle"), async () => { await send({ type: "TOGGLE" }); await render(); });
$("sync-current").onclick = () => action($("sync-current"), async () => {
  notice("Reading your submission…");
  const result = await leetcode({ type: "SYNC_CURRENT" }, true);
  notice(result.queued ? `Tracked. Upload queued: ${result.error}` : result.duplicate ? "This submission is already in your library." : "Submission added to your library.", !!result.queued);
  await render();
});
browser.storage.onChanged.addListener(() => { void render(); });
void render().catch(e => notice(e.message, true));

function emptyActivity() {
  const wrap = el("div", undefined, "empty-state");
  wrap.append(el("strong", "Your submission history starts here."), el("p", "Import past submissions in the overview, or submit a solution on LeetCode. Accepted and unsuccessful attempts will both appear."));
  return wrap;
}
