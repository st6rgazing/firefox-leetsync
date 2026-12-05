/* Shared pure helpers. Also loadable by the offline test suite. */
(function (root) {
  "use strict";
  const extensions = {
    python: "py", python3: "py", java: "java", cpp: "cpp", c: "c", csharp: "cs",
    javascript: "js", typescript: "ts", ruby: "rb", swift: "swift", go: "go",
    golang: "go", kotlin: "kt", rust: "rs", scala: "scala", php: "php",
    dart: "dart", racket: "rkt", erlang: "erl", elixir: "ex", mysql: "sql",
    mssql: "sql", oraclesql: "sql", postgresql: "sql", pythondata: "py", pandas: "py", bash: "sh"
  };
  function settings(input) {
    input = {...input};
    if (/^https:\/\/github\.com\//i.test(String(input.repo || ""))) {
      const url = new URL(input.repo);
      const parts = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
      if (url.hostname !== "github.com" || parts.length !== 2 || url.search || url.hash) throw new Error("Paste a GitHub repository URL, without extra paths.");
      input.owner = parts[0]; input.repo = parts[1].replace(/\.git$/, "");
    }
    const value = {
      owner: String(input.owner || "").trim(), repo: String(input.repo || "").trim().replace(/\.git$/, ""),
      branch: String(input.branch || "").trim(), directory: String(input.directory || "").trim().replace(/^\/+|\/+$/g, ""),
      token: String(input.token || "").trim(), enabled: input.enabled !== false, syncAttempts: input.syncAttempts === true
    };
    if(input.authMethod === "oauth") Object.assign(value,{authMethod:"oauth",githubUserId:input.githubUserId});
    if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(value.owner)) throw new Error("Enter a valid GitHub owner or organization.");
    if (!/^[\w.-]{1,100}$/.test(value.repo) || [".", ".."].includes(value.repo)) throw new Error("Enter a repository name, rather than a URL.");
    if ((!value.token && value.authMethod !== "oauth") || /\s/.test(value.token)) throw new Error("Enter your GitHub access token.");
    if (!value.directory) throw new Error("Choose a dedicated collection folder.");
    if (value.directory && value.directory.split("/").some(s => !/^[\w.-]+$/.test(s) || [".", ".."].includes(s))) {
      throw new Error("Use letters, numbers, dashes, or underscores in the folder path.");
    }
    return value;
  }
  function submission(raw) {
    if (!raw || ![10,11,12,13,14,15,16,20].includes(Number(raw.statusCode))) throw new Error("The submission has no final result yet.");
    if (!/^\d{1,20}$/.test(String(raw.id))) throw new Error("Invalid submission ID.");
    if (typeof raw.code !== "string" || !raw.code.trim() || raw.code.length > 1000000) throw new Error("The submission code is missing or too large.");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw.slug)) throw new Error("Invalid problem slug.");
    if (typeof raw.language !== "string" || !/^[a-z0-9]+$/i.test(raw.language)) throw new Error("Invalid language.");
    const timestamp = Number(raw.timestamp);
    if (!Number.isFinite(timestamp) || timestamp <= 0 || timestamp > 8640000000000) throw new Error("The submission date is unavailable. Retry loading its details.");
    return {
      id: String(raw.id), statusCode: Number(raw.statusCode), code: raw.code,
      slug: raw.slug, title: String(raw.title || raw.slug).slice(0, 200), language: raw.language.toLowerCase(),
      topics: Array.isArray(raw.topics) ? [...new Set(raw.topics.filter(t => typeof t === "string").map(t => t.slice(0, 80)))].slice(0, 30) : [],
      difficulty: ["Easy", "Medium", "Hard"].includes(raw.difficulty) ? raw.difficulty : "Unknown",
      timestamp,
      runtime: String(raw.runtime || "—").slice(0, 50), memory: String(raw.memory || "—").slice(0, 50)
    };
  }
  function pathFor(config, item) {
    return [config.directory, item.slug, item.statusCode === 10 ? "accepted" : "attempts", `${item.id}.${item.language}.${extensions[item.language] || "txt"}`].filter(Boolean).join("/");
  }
  function base64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }
  async function github(config, path, options = {}, fetcher = fetch) {
    if(config.authMethod === "oauth") config = await root.LeetSync.githubConnection(config);
    const response = await fetcher(`https://api.github.com${path}`, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json", Authorization: `Bearer ${config.token}`,
        "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json"
      },
      credentials: "omit", redirect: "error", signal: AbortSignal.timeout(25000)
    });
    if (response.status === 404 && options.allowMissing) return null;
    if (!response.ok) {
      if(response.status===401 && config.authMethod === "oauth" && root.LeetSync.githubReconnectRequired)await root.LeetSync.githubReconnectRequired();
      const reasons = {
        401: config.authMethod === "oauth" ? "Your GitHub connection expired or was revoked. Reconnect GitHub in Connection settings." : "GitHub rejected the token. Check that it is valid and has not expired.",
        403: config.authMethod === "oauth" ? "GitHub denied this upload. Check repository access, organization approval, branch rules, or rate limits." : "GitHub denied access. Check Contents: read and write permission, organization approval, or rate limits.",
        404: "Repository or branch not found. Check its name and the token’s repository access.",
        409: "GitHub reported a conflict. Retry the sync.",
        422: "GitHub could not save this file. Check the branch and repository rules."
      };
      throw new Error(reasons[response.status] || `GitHub request failed (${response.status}). Try again later.`);
    }
    return response.status === 204 ? null : response.json();
  }
  const repoPath = c => `/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`;
  async function verify(config, fetcher) {
    const repo = await github(config, repoPath(config), {}, fetcher);
    if (repo.archived) throw new Error("This repository is archived. Choose an active repository.");
    if (repo.permissions?.push === false) throw new Error("Your account does not have write access to this repository.");
    const branch = config.branch || repo.default_branch;
    if (!branch) throw new Error("Create an initial commit in your repository first.");
    await github(config, `${repoPath(config)}/branches/${encodeURIComponent(branch)}`, {}, fetcher);
    return { ...config, branch };
  }
  async function upload(config, raw, fetcher) {
    const item = submission(raw);
    const path = pathFor(config, item);
    const endpoint = `${repoPath(config)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
    const content = base64(item.code.endsWith("\n") ? item.code : `${item.code}\n`);
    for (let attempt = 0; attempt < 2; attempt++) {
      const existing = await github(config, `${endpoint}?ref=${encodeURIComponent(config.branch)}`, { allowMissing: true }, fetcher);
      if (Array.isArray(existing) || (existing && existing.type !== "file")) throw new Error("The destination path is not a file. Choose a different folder.");
      if (existing?.content?.replace(/\s/g, "") === content) return { path, unchanged: true };
      try {
        await github(config, endpoint, {
          method: "PUT", body: JSON.stringify({
            message: `LeetSync: ${item.title} · ${statusLabel(item.statusCode)} (${item.language})`, content, branch: config.branch,
            ...(existing ? { sha: existing.sha } : {})
          })
        }, fetcher);
        return { path, unchanged: false };
      } catch (error) {
        if (attempt || !error.message.includes("conflict")) throw error;
      }
    }
  }
  function statusLabel(code) {
    return ({10: "Accepted", 11: "Wrong answer", 12: "Memory limit", 13: "Output limit", 14: "Time limit", 15: "Runtime error", 16: "Internal error", 20: "Compile error"})[code] || "Pending";
  }
  function dayKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  }
  function stats(attempts, now = new Date()) {
    const solved = new Map(), languages = {}, days = {}, difficulty = { Easy: 0, Medium: 0, Hard: 0, Unknown: 0 };
    let accepted = 0;
    for (const item of attempts) {
      const day = dayKey(new Date(item.timestamp * 1000));
      days[day] = (days[day] || 0) + 1;
      languages[item.language] = (languages[item.language] || 0) + 1;
      if (item.statusCode === 10) { accepted++; solved.set(item.slug, item); }
    }
    for (const item of solved.values()) difficulty[item.difficulty || "Unknown"]++;
    let streak = 0;
    const cursor = new Date(now);
    if (!days[dayKey(cursor)]) cursor.setDate(cursor.getDate()-1);
    while (days[dayKey(cursor)]) { streak++; cursor.setDate(cursor.getDate()-1); }
    return { total: attempts.length, accepted, solved: solved.size, acceptance: attempts.length ? Math.round(100 * accepted / attempts.length) : 0,
      languages, days, difficulty, streak, today: days[dayKey(now)] || 0 };
  }
  const api = { settings, submission, pathFor, base64, github, verify, upload, statusLabel, dayKey, stats };
  root.LeetSync = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
