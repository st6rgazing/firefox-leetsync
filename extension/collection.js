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
  function summary(attempts, profile, prefix, destination, acceptedOnly = false) {
    const s = LeetSync.stats(attempts), totals = profile?.counts.find(c => c.difficulty === "All");
    const topics = topicCounts(attempts);
    const solved = [...new Map([...attempts].sort((a,b)=>a.timestamp-b.timestamp).filter(a => a.statusCode === 10).map(a => [a.slug,a])).values()];
    const lines = [start, "## My LeetCode journey", "", acceptedOnly ? "> Accepted solutions, collected as you learn." : "> Every attempt counts. Every pattern learned is progress.", "",
      `![LeetCode progress dashboard](${encodePath(prefix)}/assets/progress.svg)`, "",
      acceptedOnly ? "| Lifetime solved | Accepted submissions | Library solved | Accepted-day streak | Topics practiced |" : "| Lifetime solved | Library attempts | Library acceptance | Current streak | Topics practiced |", "| :---: | :---: | :---: | :---: | :---: |",
      `| **${totals?.count ?? s.solved}** | **${s.total}** | **${acceptedOnly ? s.solved : `${s.acceptance}%`}** | **${s.streak} days** | **${topics.length}** |`, "",
      "### Range & depth", "", "| Topic | Solved problems |", "| :--- | ---: |",
      ...topics.slice(0,30).map(([t,n]) => `| ${md(t)} | ${n} |`),
      ...(topics.length ? [] : ["| Topic coverage will appear as submissions are captured or imported. | — |"]), "",
      "### Languages", "", Object.entries(s.languages).sort((a,b)=>b[1]-a[1]).map(([name,n]) => `**${md(name)}** · ${n} attempts`).join(" &nbsp; / &nbsp; ") || "Your language mix will appear here.", "",
      "### Solution index", "", "| Problem | Difficulty | Language | Accepted attempts | Saved code |", "| :--- | :--- | :--- | ---: | :--- |",
      ...solved.sort((a,b)=>a.title.localeCompare(b.title)).map(a => `| [${md(a.title)}](https://leetcode.com/problems/${a.slug}/) | ${md(a.difficulty)} | ${[...new Set(attempts.filter(x=>x.slug===a.slug&&x.statusCode===10).map(x=>x.language))].map(md).join(", ")} | ${attempts.filter(x=>x.slug===a.slug&&x.statusCode===10).length} | ${destination && attempts.some(x=>x.slug===a.slug&&x.statusCode===10&&x.uploadedTo===destination) ? `[Browse](${encodePath(`${prefix}/${a.slug}`)})` : "Not uploaded"} |`), "",
      acceptedOnly ? "*GitHub statistics include accepted submissions only. Unsuccessful attempts remain in the local library.*" : `*Library statistics cover ${s.total} captured or imported submissions. ${profile ? `Lifetime totals: @${md(profile.username)}, refreshed ${new Date(profile.at).toISOString().slice(0,10)}.` : "Connect your LeetCode profile for lifetime totals."} Topic coverage reflects available problem metadata. Streaks use the publisher’s local calendar.*`, "",
      `Full submission metadata: [progress.json](${encodePath(prefix)}/progress.json). Source files are saved from captured submissions and optional historical-code imports.`, "", end];
    return lines.join("\n");
  }
  function mergeReadme(existing, block) {
    const a = existing.indexOf(start), b = existing.indexOf(end);
    if ((a >= 0) !== (b >= 0) || (a >= 0 && b < a)) throw new Error("The README has incomplete LeetSync markers. Repair them before publishing.");
    if (a >= 0) return existing.slice(0,a) + block + existing.slice(b+end.length);
    return existing.trimEnd() + (existing.trim() ? "\n\n" : "") + block + "\n";
  }
  function progressSvg(attempts, profile, now = new Date(), acceptedOnly = false) {
    const s = LeetSync.stats(attempts, now), topics = topicCounts(attempts).slice(0,6);
    const total = profile?.counts.find(c=>c.difficulty==="All")?.count ?? s.solved;
    const difficulty = profile ? Object.fromEntries(profile.counts.map(c=>[c.difficulty,c.count])) : s.difficulty;
    const text = (x,y,value,size=14,fill="#6b756c",family="Arial, sans-serif") => `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" fill="${fill}">${xml(value)}</text>`;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="650" viewBox="0 0 1000 650" role="img" aria-label="LeetCode practice statistics"><rect width="1000" height="650" rx="5" fill="#f5f3ec"/>`;
    svg += text(36,36,"LEETSYNC / PERSONAL PRACTICE RECORD",10) + text(36,83,"Practice, in perspective.",36,"#25382f","Georgia, serif");
    svg += text(36,109,profile ? `@${profile.username} · LeetCode / GitHub` : "LeetCode / GitHub",12);
    const cards = [["PROBLEMS SOLVED",total],[acceptedOnly?"ACCEPTED SUBMISSIONS":"LIBRARY ATTEMPTS",s.total],[acceptedOnly?"LIBRARY SOLVED":"ACCEPTANCE",acceptedOnly?s.solved:`${s.acceptance}%`],[acceptedOnly?"ACCEPTED-DAY STREAK":"DAY STREAK",s.streak]];
    svg += '<path d="M36 132h928M36 242h928" stroke="#d1d8c9"/>';
    cards.forEach(([label,value],i)=>{
      const x=36+i*238;
      if(i) svg += `<path d="M${x-18} 154v66" stroke="#d1d8c9"/>`;
      svg += text(x,158,label,9)+text(x,212,value,39,i?"#25382f":"#285b46","monospace");
    });
    svg += text(36,280,"01 / PRACTICE RHYTHM",10,"#25382f");
    svg += '<rect x="36" y="296" width="357" height="179" rx="2" fill="#e7eadf"/>';
    const cursor = new Date(now); cursor.setDate(cursor.getDate()-83);
    for(let i=0;i<84;i++) {
      const count=s.days[LeetSync.dayKey(cursor)]||0;
      const color=["#d0d9c8","#adc3a2","#81a077","#567e54","#285b46"][Math.min(count,4)];
      svg += `<rect x="${50+Math.floor(i/7)*27}" y="${310+(i%7)*22}" width="21" height="16" rx="1" fill="${color}"><title>${LeetSync.dayKey(cursor)}: ${count} attempts</title></rect>`;
      cursor.setDate(cursor.getDate()+1);
    }
    svg += text(36,494,acceptedOnly ? "Last 12 weeks · accepted submissions only" : "Last 12 weeks · every submitted attempt counts",10);
    svg += text(450,280,"SOLVED BY DIFFICULTY",10,"#25382f");
    ["Easy","Medium","Hard"].forEach((d,i)=>{
      const n=difficulty[d]||0, y=319+i*58;
      svg += text(450,y,d,13)+text(920,y,n,13,"#25382f","monospace")+`<rect x="450" y="${y+13}" width="490" height="4" fill="#dce1d3"/><rect x="450" y="${y+13}" width="${Math.min(490,490*n/Math.max(total,1))}" height="4" fill="${["#285b46","#ad8a48","#ad644c"][i]}"/>`;
    });
    svg += '<path d="M36 520h928" stroke="#d1d8c9"/>' + text(36,548,"02 / TOPIC RANGE",10,"#25382f");
    topics.forEach(([name,n],i)=>{
      const x=36+(i%3)*315,y=575+Math.floor(i/3)*27;
      svg += text(x,y,name.length>30?name.slice(0,27)+"…":name,12,"#3a5040")+text(x+270,y,n,12,"#285b46","monospace");
    });
    if(!topics.length) svg+=text(36,580,"Import or capture your submissions to build a topic map.",13);
    svg += text(36,631,`Updated ${now.toISOString().slice(0,10)} · Lifetime totals from LeetCode; activity from the submission library.`,10);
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
