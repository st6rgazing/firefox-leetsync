"use strict";
(() => {
  const md = value => String(value).replace(/[\\`*_{}\[\]<>|]/g, "\\$&").replace(/[\r\n]/g, " ");
  const xml = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
  const encodePath = path => path.split("/").map(encodeURIComponent).join("/");
  const start = "<!-- LEETSYNC:START -->", end = "<!-- LEETSYNC:END -->";
  function topicCounts(attempts) {
    const topics = {}, solved = new Map();
    for (const a of [...attempts].sort((a,b) => a.timestamp-b.timestamp)) if (a.statusCode === 10) solved.set(a.slug, a);
    for (const a of solved.values()) for (const t of new Set(a.topics || [])) topics[t] = (topics[t] || 0) + 1;
    return Object.entries(topics).sort((a,b) => b[1]-a[1]);
  }
  const marks = { Easy: "🟢 Easy", Medium: "🟡 Medium", Hard: "🔴 Hard" };
  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  function headline(attempts, profile, acceptedOnly, now = new Date()) {
    const s = LeetSync.stats(attempts, now);
    return [["Problems solved", profile?.counts.find(c => c.difficulty === "All")?.count ?? s.solved],
      [acceptedOnly ? "Accepted submissions" : "Submissions", s.total],
      acceptedOnly ? ["Topics practiced", topicCounts(attempts).length] : ["Acceptance rate", `${s.acceptance}%`],
      ["Day streak", s.streak]];
  }
  function summary(attempts, profile, prefix, destination, acceptedOnly = false) {
    const s = LeetSync.stats(attempts), topics = topicCounts(attempts), assets = `${encodePath(prefix)}/assets`;
    const solved = new Map();
    for (const a of [...attempts].sort((a,b) => b.timestamp-a.timestamp)) if (a.statusCode === 10) solved.set(a.slug, [...(solved.get(a.slug) || []), a]);
    const alt = headline(attempts, profile, acceptedOnly).map(([label,value]) => `${label}: ${value}`).join(", ");
    const chips = entries => entries.map(([name,n]) => `**${md(name)}** ${n}`).join(" · ");
    const row = ([slug, accepted]) => {
      const a = accepted[0], saved = destination && accepted.some(x => x.uploadedTo === destination);
      return `| [${md(a.title)}](https://leetcode.com/problems/${slug}/) | ${marks[a.difficulty] || "—"} | ${[...new Set(accepted.map(x => x.language))].map(md).join(", ")} | ${LeetSync.dayKey(new Date(a.timestamp*1000))} | ${saved ? `[Browse](${encodePath(`${prefix}/${slug}`)})` : "Not uploaded"} |`;
    };
    return [start, "## LeetCode progress", "",
      "<picture>", `  <source media="(prefers-color-scheme: dark)" srcset="${assets}/progress-dark.svg">`,
      `  <img src="${assets}/progress.svg" width="100%" alt="${xml(alt)}">`, "</picture>", "",
      "### Solutions", "",
      ...(solved.size ? ["| Problem | Difficulty | Language | Last solved | Code |", "| :--- | :--- | :--- | :--- | :--- |", ...[...solved].map(row)]
        : ["No solutions yet. Solve a problem on LeetCode and it will appear here."]), "",
      ...(topics.length ? ["### Topics", "", chips(topics.slice(0,30)), ""] : []),
      ...(s.total ? ["### Languages", "", `${chips(Object.entries(s.languages).sort((a,b) => b[1]-a[1]))} (${acceptedOnly ? "accepted submissions" : "submissions"})`, ""] : []),
      `<sub>${acceptedOnly ? "Accepted submissions only." : `Based on ${count(s.total, "recorded submission")}.`} Updated by <a href="https://github.com/st6rgazing/firefox-leetsync">LeetSync</a> · <a href="${encodePath(prefix)}/progress.json">raw data</a></sub>`, "", end].join("\n");
  }
  function mergeReadme(existing, block) {
    const a = existing.indexOf(start), b = existing.indexOf(end);
    if ((a >= 0) !== (b >= 0) || (a >= 0 && b < a)) throw new Error("The README has incomplete LeetSync markers. Repair them before publishing.");
    if (a >= 0) return existing.slice(0,a) + block + existing.slice(b+end.length);
    return existing.trimEnd() + (existing.trim() ? "\n\n" : "") + block + "\n";
  }
  const themes = {
    light: { bg:"#f6f5ef", line:"#d5dbcd", ink:"#22352b", muted:"#5d695f", track:"#e0e5d8", levels:["#e0e5d8","#b4caaa","#82a67a","#527d55","#285b46"], difficulty:["#34795a","#a87a24","#b2543c"] },
    dark: { bg:"#151d19", line:"#2d3a33", ink:"#e8eee6", muted:"#9eaea2", track:"#27332c", levels:["#27332c","#2f5642","#3f7d5c","#5ea67c","#93d3a7"], difficulty:["#67b889","#d9ab55","#e0816a"] }
  };
  function progressSvg(attempts, profile, now = new Date(), acceptedOnly = false, theme = "light") {
    const c = themes[theme], s = LeetSync.stats(attempts, now), topics = topicCounts(attempts).slice(0,6);
    const difficulty = profile ? Object.fromEntries(profile.counts.map(x => [x.difficulty,x.count])) : s.difficulty;
    const cards = headline(attempts, profile, acceptedOnly, now), height = topics.length ? 640 : 520;
    const text = (x,y,value,size=15,fill=c.muted,extra="") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${xml(value)}</text>`;
    const right = 'text-anchor="end"', bold = 'font-weight="600"', rule = y => `<path d="M40 ${y}h920" stroke="${c.line}"/>`;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}" viewBox="0 0 1000 ${height}" role="img" aria-label="LeetCode practice statistics" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"><rect width="1000" height="${height}" rx="12" fill="${c.bg}"/>`;
    svg += text(40,56,profile ? `@${profile.username}` : "LeetCode practice",24,c.ink,bold) + text(960,56,`Updated ${LeetSync.dayKey(now)}`,15,c.muted,right) + rule(82);
    cards.forEach(([label,value],i) => { svg += text(40+i*236,146,value,44,i ? c.ink : c.difficulty[0],bold) + text(40+i*236,174,label,16); });
    svg += rule(204) + text(40,242,"Last 12 weeks",17,c.ink,bold) + text(162,242,acceptedOnly ? "accepted submissions only" : "all submissions",15);
    const cursor = new Date(now); cursor.setDate(cursor.getDate()-83);
    for (let i=0;i<84;i++) {
      const n = s.days[LeetSync.dayKey(cursor)] || 0;
      svg += `<rect x="${40+Math.floor(i/7)*31}" y="${262+(i%7)*31}" width="26" height="26" rx="5" fill="${c.levels[Math.min(n,4)]}"><title>${LeetSync.dayKey(cursor)}: ${count(n, acceptedOnly ? "accepted submission" : "submission")}</title></rect>`;
      cursor.setDate(cursor.getDate()+1);
    }
    svg += text(490,242,"Solved by difficulty",17,c.ink,bold);
    const most = Math.max(1, ...["Easy","Medium","Hard"].map(d => difficulty[d] || 0));
    ["Easy","Medium","Hard"].forEach((d,i) => {
      const n = difficulty[d] || 0, y = 288+i*68;
      svg += text(490,y,d,17) + text(960,y,n,20,c.ink,`${right} ${bold}`) + `<rect x="490" y="${y+14}" width="470" height="10" rx="5" fill="${c.track}"/>`;
      if (n) svg += `<rect x="490" y="${y+14}" width="${Math.max(10,470*n/most)}" height="10" rx="5" fill="${c.difficulty[i]}"/>`;
    });
    if (topics.length) {
      svg += rule(508) + text(40,546,"Top topics",17,c.ink,bold);
      topics.forEach(([name,n],i) => {
        const x = 40+(i%3)*320, y = 580+Math.floor(i/3)*30;
        svg += text(x,y,name.length>26 ? name.slice(0,25)+"…" : name,16) + text(x+280,y,n,16,c.ink,`${right} ${bold}`);
      });
    }
    return svg+"</svg>";
  }
  async function publish(config, item, attempts, profile) {
    const acceptedOnly = config.syncAttempts !== true;
    if (acceptedOnly && item && item.statusCode !== 10) throw new Error("Sharing unsuccessful attempts is turned off.");
    attempts = attempts.filter(a => !acceptedOnly || a.statusCode === 10);
    // Lifetime solved counts are safe to publish; profile submission totals may reveal failed attempts.
    profile = profile ? {username:profile.username,at:profile.at,counts:profile.counts.map(({difficulty,count})=>({difficulty,count}))} : null;
    const repo = `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
    const ref = `heads/${config.branch.split("/").map(encodeURIComponent).join("/")}`;
    const prefix = config.directory;
    const request = (path, options) => LeetSync.github(config, repo+path, options);
    for(let attempt=0;attempt<2;attempt++) {
      const head = await request(`/git/ref/${ref}`);
      const commit = await request(`/git/commits/${head.object.sha}`);
      const old = await request(`/contents/README.md?ref=${head.object.sha}`, { allowMissing: true });
      if (old && (old.type !== "file" || old.encoding !== "base64" || typeof old.content !== "string")) throw new Error("The root README cannot be edited safely. Use a repository with a regular README.md file under 1 MB.");
      const existing = old ? new TextDecoder().decode(Uint8Array.from(atob(old.content.replace(/\s/g,"")),c=>c.charCodeAt(0))) : "";
      const readme = mergeReadme(existing, summary(attempts,profile,prefix,`${config.owner}/${config.repo}/${config.branch}/${config.directory}`,acceptedOnly));
      const files = [
        { path: "README.md", content: readme },
        { path: `${prefix}/assets/progress.svg`, content: progressSvg(attempts,profile,new Date(),acceptedOnly) },
        { path: `${prefix}/assets/progress-dark.svg`, content: progressSvg(attempts,profile,new Date(),acceptedOnly,"dark") },
        { path: `${prefix}/progress.json`, content: JSON.stringify({ version:1, publication:{includeUnsuccessfulAttempts:!acceptedOnly}, profile, attempts:attempts.map(({code,...metadata})=>metadata) },null,2)+"\n" }
      ];
      if(item) {
        const related=attempts.filter(a=>a.slug===item.slug).sort((a,b)=>b.timestamp-a.timestamp);
        files.push({path:LeetSync.pathFor(config,item),content:item.code.endsWith("\n")?item.code:item.code+"\n"});
        files.push({path:`${prefix}/${item.slug}/README.md`,content:[`# ${md(item.title)}`,"",`[Open on LeetCode](https://leetcode.com/problems/${item.slug}/) · **${md(item.difficulty)}**`,"",`Topics: ${(item.topics||[]).map(md).join(" · ") || "Not available"}`,"","## Submission history","","| Submitted | Result | Language | Runtime | Memory | Code |","| :--- | :--- | :--- | :--- | :--- | :--- |",...related.map(a=>`| ${new Date(a.timestamp*1000).toISOString().slice(0,16).replace("T"," ")} UTC | ${LeetSync.statusLabel(a.statusCode)} | ${md(a.language)} | ${md(a.runtime)} | ${md(a.memory)} | [LeetCode ↗](https://leetcode.com/submissions/detail/${a.id}/) |`),"","Source files are preserved by submission ID in `accepted/` and (if enabled) `attempts/`.",""].join("\n")});
      }
      const tree = await request("/git/trees",{method:"POST",body:JSON.stringify({base_tree:commit.tree.sha,tree:files.map(f=>({...f,mode:"100644",type:"blob"}))})});
      if(tree.sha===commit.tree.sha) return {unchanged:true,path:item?LeetSync.pathFor(config,item):"README.md"};
      const next = await request("/git/commits",{method:"POST",body:JSON.stringify({message:item?`LeetSync: ${item.title} · ${LeetSync.statusLabel(item.statusCode)}`:"LeetSync: refresh progress dashboard",tree:tree.sha,parents:[head.object.sha]})});
      try {
        await request(`/git/refs/${ref}`,{method:"PATCH",body:JSON.stringify({sha:next.sha,force:false})});
        return {path:item?LeetSync.pathFor(config,item):"README.md"};
      } catch(error) {
        if(attempt || !/conflict|could not save/.test(error.message)) throw error;
      }
    }
  }
  Object.assign(LeetSync,{topicCounts,summary,mergeReadme,progressSvg,publish});
})();
