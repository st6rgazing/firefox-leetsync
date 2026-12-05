// Development-only adapter. This file is never included in the Firefox package.
(() => {
  const empty = new URLSearchParams(location.search).has("empty"), failure = new URLSearchParams(location.search).has("error");
  const problems = [
    ["Two Sum","two-sum","Easy",["Array","Hash Table"]],
    ["Longest Substring Without Repeating Characters","longest-substring-without-repeating-characters","Medium",["Hash Table","String","Sliding Window"]],
    ["Merge Intervals","merge-intervals","Medium",["Array","Sorting"]],
    ["Binary Tree Level Order Traversal","binary-tree-level-order-traversal","Medium",["Tree","Breadth-First Search"]],
    ["Climbing Stairs","climbing-stairs","Easy",["Math","Dynamic Programming"]],
    ["Trapping Rain Water","trapping-rain-water","Hard",["Array","Two Pointers","Dynamic Programming"]],
    ["Search in Rotated Sorted Array","search-in-rotated-sorted-array","Medium",["Array","Binary Search"]],
    ["Valid Parentheses","valid-parentheses","Easy",["String","Stack"]],
    ["Number of Islands","number-of-islands","Medium",["Array","Depth-First Search","Breadth-First Search"]],
    ["LRU Cache","lru-cache","Medium",["Hash Table","Linked List","Design"]]
  ];
  const attempts=[];
  for(let i=0;i<134;i++) {
    const [title,slug,difficulty,topics]=problems[i%problems.length],date=new Date();
    date.setDate(date.getDate()-Math.floor(i/2.4));date.setHours(17-i%9,23,0,0);
    if(i>14 && i%6===0)continue;
    attempts.push({id:String(900000+i),title,slug,difficulty,topics,timestamp:Math.floor(date.getTime()/1000),statusCode:i%4===1?11:i%9===0?14:10,language:["python3","python3","typescript","cpp"][i%4],runtime:"43 ms",memory:"18.2 MB"});
  }
  let state = empty ? {} : { attempts, profile: {username:"alexchen",at:Date.now(),counts:[{difficulty:"All",count:184},{difficulty:"Easy",count:68},{difficulty:"Medium",count:95},{difficulty:"Hard",count:21}]}, config:{owner:"alexchen",repo:"leetcode-notebook",branch:"main",directory:"LeetSync",enabled:true,syncAttempts:true}, history:[{id:"900000",title:"Two Sum",at:Date.now()-120000,path:"LeetSync/two-sum/accepted/900000.python3.py",url:"https://github.com/"}],pending:failure?[attempts[0]]:[],lastError:failure?"GitHub denied access. Check Contents: read and write permission or repository rules.":null };
  if(!empty){state.githubAuth={login:"alexchen"};state.leetcodeConnection={connected:true,username:"alexchen",checkedAt:Date.now()};state.config.private=true;}
  function autoSetup(){if(state.githubAuth && state.leetcodeConnection?.connected && !state.config){state.config={owner:"alexchen",repo:"leetcode-solutions",branch:"main",directory:"LeetSync",enabled:true,private:true};state.setupState={ready:true};}}
  const listeners=[];
  const notify=()=>listeners.forEach(fn=>fn({},"local"));
  const local={get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in state).map(k=>[k,structuredClone(state[k])])),set:async values=>{Object.assign(state,structuredClone(values));notify();},remove:async keys=>{for(const k of keys)delete state[k];notify();}};
  window.browser={storage:{local,onChanged:{addListener:fn=>listeners.push(fn)}},runtime:{getURL:path=>new URL(path,location.href).href,openOptionsPage:async()=>{location.href="options.html";},sendMessage:async m=>{
    if(m.type==="CONNECTION_STATUS")return {ok:true,oauthReady:!new URLSearchParams(location.search).has("unconfigured"),github:state.githubAuth || (state.config?{login:state.config.owner,legacy:true}:null),leetcode:state.leetcodeConnection || null,collection:state.config || null,setup:state.setupState || null};
    if(m.type==="GITHUB_LOGIN"){await new Promise(r=>setTimeout(r,700));state.githubAuth={login:"alexchen"};autoSetup();notify();return {ok:true,login:"alexchen"};}
    if(m.type==="CONNECT_LEETCODE"){await new Promise(r=>setTimeout(r,500));state.leetcodeConnection={connected:true,username:"alexchen",checkedAt:Date.now()};autoSetup();notify();return {ok:true,connected:true};}
    if(m.type==="CHECK_LEETCODE")return {ok:true,connected:!!state.leetcodeConnection?.connected};
    if(m.type==="LIST_REPOSITORIES")return {ok:true,repositories:[{owner:"alexchen",name:"leetcode-solutions",private:true},{owner:"alexchen",name:"interview-prep",private:false}],hasMore:false};
    if(m.type==="START_SYNC"){const c=m.collection;state.config={owner:c.owner || "alexchen",repo:c.repo || "leetcode-solutions",branch:c.branch || "main",directory:c.directory || "LeetSync",syncAttempts:c.syncAttempts,enabled:true,private:c.private};notify();return {ok:true,url:"https://github.com/"};}
    if(m.type==="SAVE_CONFIG"){if(!m.config.token&&!state.config)return {ok:false,error:"Enter your GitHub access token."};state.config={...m.config,branch:m.config.branch||"main"};notify();return {ok:true,branch:state.config.branch};}
    if(m.type==="UPDATE_ATTEMPT_VISIBILITY"){if(!state.config)return {ok:false,error:"Connect GitHub first."};state.config.syncAttempts=m.includeAttempts;notify();return {ok:true};}
    if(m.type==="DISCONNECT"){delete state.config;delete state.githubAuth;state.pending=[];notify();return {ok:true};}
    if(m.type==="TOGGLE"){state.config.enabled=!state.config.enabled;notify();return {ok:true};}
    if(m.type==="RETRY"){if(failure)return {ok:true,queued:true,error:state.lastError};state.pending=[];notify();return {ok:true};}
    if(m.type==="RESET_LIBRARY"){state={};notify();return {ok:true};}
    if(m.type==="PUBLISH_PROGRESS"&&!state.config)return {ok:false,error:"Connect GitHub in settings first."};
    await new Promise(resolve=>setTimeout(resolve,700));return {ok:true};
  }},tabs:{query:async()=>[{id:1,url:"https://leetcode.com/"}],sendMessage:async(id,m)=>{await new Promise(resolve=>setTimeout(resolve,800));if(m.type==="IMPORT_HISTORY")await local.set({importState:{running:false,at:Date.now(),text:"Preview complete. No live LeetCode or GitHub requests were made."}});return {ok:true};},create:async({url})=>{location.href=url;}}};
  document.addEventListener("DOMContentLoaded",()=>{const label=document.createElement("div");label.className="preview-notice";label.textContent="DESIGN PREVIEW · "+(empty?"EMPTY STATE":"SAMPLE DATA")+" · NO LIVE ACCOUNT CONNECTION";document.body.prepend(label);});
})();
