"use strict";
async function load() {
  const { config } = await browser.storage.local.get("config");
  if (config) {
    for (const key of ["owner", "repo", "branch", "directory"]) $(key).value = config[key];
    $("syncAttempts").checked = config.syncAttempts;
    $("token").placeholder = "Token saved · leave blank to keep it";
    $("disconnect").hidden = false;
  }
}
$("connect-form").onsubmit = event => {
  event.preventDefault();
  void action($("save"), async () => {
    notice("Verifying repository and branch…");
    const config = Object.fromEntries(["owner", "repo", "branch", "directory", "token"].map(key => [key, $(key).value]));
    if (!config.directory.trim()) throw new Error("Choose a dedicated collection folder.");
    config.syncAttempts = $("syncAttempts").checked;
    const { config: old } = await browser.storage.local.get("config");
    config.enabled = old?.enabled !== false;
    const result = await send({ type: "SAVE_CONFIG", config });
    $("token").value = "";
    notice(`Connected. New submissions will sync to ${config.owner}/${config.repo} on ${result.branch}.`);
    await load();
  });
};
$("disconnect").onclick = () => action($("disconnect"), async () => {
  if (!confirm("Disconnect GitHub and discard queued code uploads? Your local attempt history and existing GitHub files will stay.")) return;
  await send({ type: "DISCONNECT" });
  $("token").value = ""; $("token").placeholder = "github_pat_…"; $("disconnect").hidden = true;
  notice("GitHub disconnected. Local progress tracking is still active.");
});
void load().catch(e => notice(e.message, true));

$("show-token").onclick = () => {
  const reveal = $("token").type === "password";
  $("token").type = reveal ? "text" : "password";
  $("show-token").textContent = reveal ? "Hide token" : "Show token";
  $("show-token").setAttribute("aria-pressed", String(reveal));
};
