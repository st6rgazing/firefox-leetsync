"use strict";
let attempts = [], history = [], profile, visible = 50;
function bars(target, entries, total, classes = {}) {
  $(target).replaceChildren(...entries.map(([name,count]) => {
    const wrap = el("div"), label = el("div",undefined,"bar-label"), bar = el("div",undefined,`bar ${classes[name] || ""}`), fill = el("span");
    label.append(el("span",name),el("span",count));
    fill.style.width = `${100*count/Math.max(total,1)}%`;
    bar.append(fill); wrap.append(label,bar); return wrap;
  }));
  if (!entries.length) $(target).append(el("p","No submissions yet. Import history to see this breakdown.","empty"));
}
function library() {
  const query = $("search").value.toLowerCase(), filter = $("filter").value;
  const filtered = attempts.filter(a => `${a.title} ${(a.topics || []).join(" ")}`.toLowerCase().includes(query) && (filter === "all" || (filter === "accepted" ? a.statusCode === 10 : a.statusCode !== 10)));
  $("library").replaceChildren(...filtered.slice(0,visible).map(a => {
    const row = el("tr"), name = el("td"), link = el("a",a.title);
    link.href = `https://leetcode.com/problems/${a.slug}/`; link.target = "_blank"; link.rel = "noreferrer";
    name.append(link);
    row.append(name,el("td",LeetSync.statusLabel(a.statusCode),a.statusCode === 10 ? "accepted" : "failed"),el("td",a.difficulty),el("td",a.language),el("td",new Date(a.timestamp*1000).toLocaleString()));
    return row;
  }));
  if (!filtered.length) { const row=el("tr"), cell=el("td","No submissions match this view. Try another search, or import your LeetCode history.","empty"); cell.colSpan=5;row.append(cell);$("library").append(row); }
  $("shown").textContent=`Showing ${Math.min(visible,filtered.length)} of ${filtered.length} submissions`;
  $("more").hidden=visible>=filtered.length;
}
function revisions() {
  const byProblem = new Map();
  for(const a of attempts) {
    if(!byProblem.has(a.slug)) byProblem.set(a.slug,[]);
    byProblem.get(a.slug).push(a);
  }
  const ranked = [...byProblem.values()].map(items=>{
    const accepted=items.filter(a=>a.statusCode===10).sort((a,b)=>b.timestamp-a.timestamp);
    const last=accepted[0];
    if(!last) return null;
    const failures=items.filter(a=>a.statusCode!==10).length;
    const days=Math.max(0,Math.floor((Date.now()/1000-last.timestamp)/86400));
    return {last,failures,days,score:failures*3+Math.min(days,90)};
  }).filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,5);
  $("revisions").replaceChildren(...ranked.map(({last,failures,days})=>{
    const row=el("div",undefined,"recent-row"),info=el("div"),link=el("a",last.title);
    link.href=`https://leetcode.com/problems/${last.slug}/`;link.target="_blank";link.rel="noreferrer";
    info.append(link,el("small",`${failures} unsuccessful ${failures === 1 ? "attempt" : "attempts"} · last accepted ${days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`}`));row.append(info,el("span","Practice ↗","result accepted"));return row;
  }));
  if(!ranked.length) $("revisions").append(el("p","After your first accepted submission, this list will help you choose what to revisit.","empty"));
  const cutoff=new Date();cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-6);
  const week=attempts.filter(a=>a.timestamp*1000>=cutoff.getTime());
  const ws=LeetSync.stats(week);
  $("weekly").textContent=`Last 7 days: ${ws.total} attempts, ${ws.accepted} accepted submissions, ${ws.solved} distinct problems solved, ${ws.acceptance}% acceptance.`;
}
async function render() {
  const state=await browser.storage.local.get(["attempts","history","profile","config","pending","lastError","importState"]);
  attempts=(state.attempts || []).slice().sort((a,b)=>b.timestamp-a.timestamp); history=state.history || []; profile=state.profile;
  const s=LeetSync.stats(attempts), lifetime=profile?.counts.find(c=>c.difficulty==="All");
  $("lifetime").textContent=lifetime?.count ?? s.solved;
  $("profile-age").textContent=profile ? `@${profile.username} · refreshed ${new Date(profile.at).toLocaleString()}` : "From your library · refresh for lifetime totals";
  $("greeting").textContent=profile ? `@${profile.username} · Your attempts, solved problems, and topic coverage.` : "Import your history to see your progress, topic coverage, and practice patterns.";
  $("total").textContent=s.total;$("acceptance").textContent=`${s.acceptance}% acceptance · ${s.accepted} accepted`;
  $("streak").replaceChildren(document.createTextNode(`${s.streak} `),el("em","days"));$("today").textContent=s.today;
  const acceptedToday=attempts.filter(a=>a.statusCode===10 && LeetSync.dayKey(new Date(a.timestamp*1000))===LeetSync.dayKey(new Date())).length;
  $("goal").textContent=s.today ? `${acceptedToday} accepted ${acceptedToday === 1 ? "submission" : "submissions"} today` : "No submissions recorded today";
  const cursor=new Date();cursor.setDate(cursor.getDate()-83);let active=0;const squares=[];
  for(let i=0;i<84;i++) {
    const key=LeetSync.dayKey(cursor),n=s.days[key] || 0,day=el("div",undefined,`day level${Math.min(n,4)}`);
    day.title=`${cursor.toLocaleDateString()}: ${n} submissions`;squares.push(day);if(n)active++;
    cursor.setDate(cursor.getDate()+1);
  }
  $("heatmap").replaceChildren(...squares);$("active-days").textContent=`${active} active days`;
  const difficulty=profile?Object.fromEntries(profile.counts.map(c=>[c.difficulty,c.count])):s.difficulty;
  bars("difficulty",["Easy","Medium","Hard"].map(d=>[d,difficulty[d]||0]),lifetime?.count ?? s.solved,{Medium:"medium",Hard:"hard"});
  $("difficulty-source").textContent=profile?"Lifetime totals from your LeetCode profile.":"From your submission library. Refresh LeetCode totals for lifetime progress.";
  const topics=LeetSync.topicCounts(attempts);
  $("topic-total").textContent=`${topics.length} topics`;
  $("topics").replaceChildren(...topics.map(([name,n])=>{const node=el("span",undefined,"topic");node.append(document.createTextNode(name),el("b",n));return node;}));
  if(!topics.length)$("topics").append(el("p","Import your history to map your topic range.","empty"));
  bars("languages",Object.entries(s.languages).sort((a,b)=>b[1]-a[1]),s.total);
  $("sync-status").textContent=state.config?`${state.config.owner}/${state.config.repo} · ${state.config.branch} · ${state.config.enabled?"Sync on":"Sync paused"} · ${(state.pending||[]).length} queued. Root README updates with every upload.`:"Connect GitHub in settings to publish a collection and your README dashboard.";
  $("last-error").textContent=state.lastError || "";
  $("sync-history").replaceChildren(...history.slice(0,5).map(h=>recentRow(h,true)));
  $("retry").disabled=!(state.pending || []).length;
  const importing=state.importState?.running && Date.now()-state.importState.at < 120000;
  $("import-state").textContent=state.importState?.text || "Uses your signed-in LeetCode tab.";
  $("import").disabled=!!importing;$("stop-import").hidden=!importing;
  library();revisions();
}
$("search").oninput=()=>{visible=50;library();};$("filter").onchange=()=>{visible=50;library();};$("more").onclick=()=>{visible+=50;library();};
$("refresh-profile").onclick=()=>action($("refresh-profile"),async()=>{notice("Reading your lifetime totals…");await leetcode({type:"REFRESH_PROFILE"});notice("Lifetime totals refreshed.");await render();});
$("import").onclick=()=>action($("import"),async()=>{await leetcode({type:"IMPORT_HISTORY",backfill:$("backfill").checked});notice("Import started. Keep your LeetCode tab open; you can continue using this dashboard.");});
$("stop-import").onclick=()=>action($("stop-import"),async()=>{await leetcode({type:"STOP_IMPORT"});notice("Stopping after the current request…");});
$("retry").onclick=()=>action($("retry"),async()=>{notice("Retrying queued uploads…");const r=await send({type:"RETRY"});notice(r.queued?r.error:r.paused?"Resume sync in the extension popup first.":"Upload queue complete.",!!r.queued);await render();});
$("publish").onclick=()=>action($("publish"),async()=>{notice("Updating your GitHub README and progress dashboard…");await send({type:"PUBLISH_PROGRESS"});notice("Your GitHub README is up to date.");});
$("export").onclick=()=>{
  const blob=new Blob([JSON.stringify({version:1,profile,attempts},null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),link=el("a");
  link.href=url;link.download="leetsync-progress.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$("reset").onclick=()=>action($("reset"),async()=>{
  if(!confirm("Reset local attempts, profile, sync history, and queued uploads? Export progress first. Your GitHub files and connection will stay."))return;
  await send({type:"RESET_LIBRARY"});notice("Local library reset. You can now import another LeetCode account.");await render();
});
setInterval(()=>{void render();},15000);
browser.storage.onChanged.addListener(()=>{void render();});
const navigation = [...document.querySelectorAll(".rail nav a")];
const sections = [document.querySelector(".page-heading"), $("topic-map"), $("library-section"), $("github")];
function updateNavigation() {
  let selected = 0;
  sections.forEach((section, index) => { if (section.getBoundingClientRect().top < 160) selected = index; });
  navigation.forEach((link, index) => {
    link.classList.toggle("active", index === selected);
    if (index === selected) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
document.addEventListener("scroll", updateNavigation, { passive: true });
updateNavigation();
void render().catch(e=>notice(e.message,true));
