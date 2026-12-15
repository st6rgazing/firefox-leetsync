"use strict";
const $ = id => document.getElementById(id);
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function notice(text, error = false) {
  $("message").textContent = text;
  $("message").className = `message ${error ? "error" : /…$/.test(text) ? "busy" : "success"}`;
}
async function send(message) {
  const result = await browser.runtime.sendMessage(message);
  if (!result?.ok) throw new Error(result?.error || "The extension could not complete this request.");
  return result;
}
// Firefox MV3 host permissions are optional: without them the content script and API calls are blocked silently.
const HOSTS = { origins: browser.runtime.getManifest().host_permissions };
const hasHosts = () => browser.permissions.contains(HOSTS);
// Call first in a click handler: Firefox only shows the prompt during a user gesture.
async function requestHosts() {
  if (!await browser.permissions.request(HOSTS)) throw new Error("LeetSync needs access to LeetCode and GitHub to sync. Choose Allow access and approve Firefox’s prompt.");
}
async function leetcode(message, current = false) {
  const tabs = await browser.tabs.query(current ? { active: true, currentWindow: true } : { url: "https://leetcode.com/*" });
  const tab = tabs.find(t => t.url?.startsWith("https://leetcode.com/"));
  if (!tab) throw new Error(current ? "Open your LeetCode submission in this tab first." : "Open LeetCode in Firefox and sign in first.");
  let result;
  try { result = await browser.tabs.sendMessage(tab.id, message); }
  catch { throw new Error("Reload your LeetCode tab so LeetSync can connect, then try again."); }
  if (!result?.ok) throw new Error(result?.error || "Could not connect to LeetCode.");
  return result;
}
async function action(button, work) {
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try { await work(); } catch (error) { notice(error.message, true); }
  finally { button.disabled = false; button.removeAttribute("aria-busy"); }
}
function recentRow(item, sync = false) {
  const row = el("div", undefined, "recent-row"), info = el("div");
  const title = el(sync ? "a" : "strong", item.title);
  if (sync) { title.href = item.url; title.target = "_blank"; title.rel = "noreferrer"; }
  info.append(title, el("small", sync ? new Date(item.at).toLocaleString() : `${item.language} · ${new Date(item.timestamp * 1000).toLocaleDateString()}`));
  row.append(info, el("span", sync ? "View ↗" : LeetSync.statusLabel(item.statusCode), `result ${sync || item.statusCode === 10 ? "accepted" : "failed"}`));
  return row;
}
