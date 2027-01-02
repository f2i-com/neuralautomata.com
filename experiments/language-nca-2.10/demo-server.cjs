'use strict';
// Local offline interactive demo server for Language NCA 2.10 (zero network dependencies).
// Run: node demo-server.cjs   -> open http://127.0.0.1:4210/
const http = require('node:http');
const {start210, start29} = require('./chat/runtime210.cjs');

const PORT = Number(process.env.PORT || 4210);

const HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Language NCA 2.10 — Interactive Event vs. Preference Lab</title>
<style>
:root{--bg:#f8f7f4;--card:#fff;--ink:#1b1b18;--muted:#63625c;--line:#e2e0d8;--acc:#1e5f74;--good:#1d6f42;--good-bg:#e8f6ee;--bad:#a62626;--bad-bg:#fdecec;--mono:ui-monospace,SFMono-Regular,Menlo,monospace;--sans:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14.5px/1.5 var(--sans)}
.wrap{max-width:1040px;margin:0 auto;padding:24px 18px 60px}
h1{margin:0 0 6px;font-size:24px}p.sub{margin:0 0 18px;color:var(--muted)}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:820px){.cols{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:16px}
h2{margin:0 0 10px;font-size:16.5px}
label{display:block;font-size:12.5px;color:var(--muted);margin:8px 0 4px}
input,select,textarea{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;font:14px var(--sans);background:var(--bg)}
button{padding:7px 13px;border:1px solid var(--acc);background:var(--acc);color:#fff;border-radius:8px;cursor:pointer;font:13.5px var(--sans)}
button.sec{background:#fff;color:var(--ink);border-color:var(--line)}
.row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center}
.pill{display:inline-block;padding:2px 7px;border-radius:6px;font:12px var(--mono)}
.pill.good{background:var(--good-bg);color:var(--good)}.pill.bad{background:var(--bad-bg);color:var(--bad)}.pill.muted{background:#efeee9;color:var(--muted)}
.box{background:#fbfaf7;border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-top:10px;font:13px/1.5 var(--mono);white-space:pre-wrap}
.lesson{border:1px solid var(--line);border-radius:8px;padding:10px;margin-top:8px;background:#fcfcfa}
</style>
</head>
<body>
<div class="wrap">
  <h1>Language NCA 2.10 — Event Identity vs. Response Preference</h1>
  <p class="sub">100% local CPU demo using frozen 2.9 MiniLM + 723-parameter pair MLP. Compare event identity vs. reusable situation scope, swap personal preferences, and test reversible feedback.</p>

  <div class="card">
    <h2>1. Compare Meaning: Event Identity vs. Reusable Preference</h2>
    <label>Lesson phrase</label>
    <input id="cmp-a" value="I missed my train this evening.">
    <label>New message</label>
    <input id="cmp-b" value="I missed my train last night.">
    <div class="row">
      <button id="btn-cmp">Compare locally</button>
      <button class="sec" onclick="preset('I missed my train this evening.','I missed my train last night.')">Time shift</button>
      <button class="sec" onclick="preset('I missed my train this evening.','I nearly missed it tonight, but I made it.')">Near-miss avoided</button>
      <button class="sec" onclick="preset('I completed the walk twice this week.','This week I did the whole route on two occasions.')">Numerical equiv</button>
      <button class="sec" onclick="preset('I completed the walk twice this week.','I want to do the route a second time this week.')">Intended vs done</button>
      <button class="sec" onclick="preset('Mira thanked Luis for helping.','Luis got a thank-you from Mira for his help.')">Active → Passive</button>
      <button class="sec" onclick="preset('Mira thanked Luis for helping.','Luis thanked Mira for helping.')">Reversed roles</button>
    </div>
    <div class="box" id="cmp-out">Click "Compare locally" to inspect 2.9 vs 2.10 (event scope) vs 2.10 (situation scope).</div>
  </div>

  <div class="cols">
    <div class="card">
      <h2>2. Teach a Local Reversible Lesson</h2>
      <label>Phrase</label>
      <input id="l-phrase" value="Good morning from my desk!">
      <div class="row">
        <div style="flex:1"><label>Preferred action</label>
          <select id="l-act"><option>acknowledge</option><option>celebrate</option><option>empathise</option><option>greet</option><option>close</option></select>
        </div>
        <div style="flex:1"><label>Scope</label>
          <select id="l-scope"><option value="event">event (particular event)</option><option value="situation">situation (reusable preference)</option></select>
        </div>
      </div>
      <div class="row">
        <button id="btn-add">Save lesson</button>
        <button class="sec" id="btn-erase">Reset session</button>
      </div>
      <div id="lessons"></div>
    </div>

    <div class="card">
      <h2>3. Try in Chat (2.9 vs 2.10 Side-by-Side)</h2>
      <label>Message to test</label>
      <input id="msg" value="Hi there! I'm at my desk as the day begins.">
      <div class="row"><button id="btn-ask">Send to 2.9 &amp; 2.10</button></div>
      <div class="box" id="chat-out">Save a lesson and click "Send" to compare frozen 2.9 vs. 2.10.</div>
    </div>
  </div>
</div>
<script>
const api = (url, body) => fetch(url, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)}).then(r => r.json());
window.preset = (a, b) => { document.getElementById('cmp-a').value = a; document.getElementById('cmp-b').value = b; runCompare(); };
async function runCompare() {
  const a = document.getElementById('cmp-a').value, b = document.getElementById('cmp-b').value;
  const r = await api('/api/compare', {a, b});
  document.getElementById('cmp-out').textContent =
    \`Score: \${r.ev.score.toFixed(4)} (cutoff \${r.ev.cutoff}, cosine \${r.ev.cosine.toFixed(3)}, dice \${r.ev.dice.toFixed(3)})\\n\` +
    \`2.9 Guard          : \${r.c29.veto ? 'VETO (' + r.c29.veto + ')' : 'PASS'} -> match=\${!r.c29.veto && r.c29.score >= 0.54}\\n\` +
    \`2.10 Event Scope   : \${r.ev.eventVeto ? 'VETO (' + r.ev.eventVeto + ')' : 'PASS'} -> eventMatch=\${r.ev.eventMatch}\\n\` +
    \`2.10 Situation     : \${r.pr.preferenceVeto ? 'VETO (' + r.pr.preferenceVeto + ')' : 'PASS'} -> preferenceMatch=\${r.pr.preferenceMatch}\`;
}
async function refreshLessons() {
  const st = await api('/api/state', {});
  document.getElementById('lessons').innerHTML = st.lessons.length ? st.lessons.map(l => \`
    <div class="lesson">
      <div><b>"\${l.phrase}"</b> → <span class="pill good">\${l.primary}</span> <span class="pill muted">scope: \${l.scope}</span></div>
      <div class="row">
        <button class="sec" onclick="toggleScope('\${l.id}','\${l.scope==='event'?'situation':'event'}')">Switch to \${l.scope==='event'?'situation':'event'}</button>
        <button class="sec" onclick="forget('\${l.id}')">Forget</button>
      </div>
    </div>\`).join('') : '<p style="color:var(--muted)">No lessons saved yet.</p>';
}
window.toggleScope = async (id, scope) => { await api('/api/scope', {id, scope}); refreshLessons(); };
window.forget = async (id) => { await api('/api/forget', {id}); refreshLessons(); };
document.getElementById('btn-cmp').onclick = runCompare;
document.getElementById('btn-add').onclick = async () => {
  await api('/api/lesson', {phrase: document.getElementById('l-phrase').value, primary: document.getElementById('l-act').value, scope: document.getElementById('l-scope').value});
  refreshLessons();
};
document.getElementById('btn-erase').onclick = async () => { await api('/api/erase', {}); refreshLessons(); document.getElementById('chat-out').textContent = 'Reset complete.'; };
document.getElementById('btn-ask').onclick = async () => {
  const r = await api('/api/ask', {message: document.getElementById('msg').value});
  document.getElementById('chat-out').textContent =
    \`Frozen 2.9:\\n  primary=\${r.r29.primary} | used=\${r.r29.used} | via=\${r.r29.selectedBy} | veto=\${r.r29.veto||'none'}\\n  reply="\${r.r29.text}"\\n\\n\` +
    \`Language NCA 2.10:\\n  primary=\${r.r210.primary} | used=\${r.r210.used} | via=\${r.r210.selectedBy} | veto=\${r.r210.veto||'none'}\\n  reply="\${r.r210.text}"\`;
};
refreshLessons();
</script>
</body>
</html>`;

(async () => {
  const a29 = await start29({memory: new Map()});
  const a210 = await start210({memory: new Map(), scopeMemory: new Map()});

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/') {
        res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
        res.end(HTML);
        return;
      }
      if (req.method === 'POST' && req.url.startsWith('/api/')) {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        let out = {};
        if (req.url === '/api/compare') {
          const ev = await a210.dispatch({type: 'compareMeaning', lesson: body.a, message: body.b, scope: 'event'});
          const pr = await a210.dispatch({type: 'compareMeaning', lesson: body.a, message: body.b, scope: 'situation'});
          const c29 = ChatMeaning.compare(body.a, body.b, ChatContext.encode);
          out = {ev, pr, c29};
        } else if (req.url === '/api/state') {
          out = await a210.dispatch({type: 'load'});
        } else if (req.url === '/api/lesson') {
          await a29.dispatch({type: 'lesson', lesson: {phrase: body.phrase, primary: body.primary}});
          out = await a210.dispatch({type: 'lesson', lesson: {phrase: body.phrase, primary: body.primary, scope: body.scope}});
        } else if (req.url === '/api/scope') {
          out = await a210.dispatch({type: 'setLessonScope', id: body.id, scope: body.scope});
        } else if (req.url === '/api/forget') {
          const st210 = await a210.dispatch({type: 'load'});
          const target = st210.lessons.find(l => l.id === body.id);
          out = await a210.dispatch({type: 'forgetLesson', id: body.id});
          if (target) {
            const st29 = await a29.dispatch({type: 'load'});
            const hit29 = st29.lessons.find(l => l.phrase === target.phrase);
            if (hit29) await a29.dispatch({type: 'forgetLesson', id: hit29.id});
          }
        } else if (req.url === '/api/erase') {
          await a29.dispatch({type: 'erase'});
          out = await a210.dispatch({type: 'erase'});
        } else if (req.url === '/api/ask') {
          await a29.dispatch({type: 'new'});
          await a210.dispatch({type: 'new'});
          const r29 = (await a29.dispatch({type: 'ask', message: body.message, semantic: true})).history.at(-1);
          const r210 = (await a210.dispatch({type: 'ask', message: body.message, semantic: true})).history.at(-1);
          const fmt = r => ({primary: r.primary, text: r.text, used: !!r.plan.adapter?.used, selectedBy: r.plan.selectedBy, veto: r.plan.adapter?.veto || null});
          out = {r29: fmt(r29), r210: fmt(r210)};
        }
        res.writeHead(200, {'content-type': 'application/json'});
        res.end(JSON.stringify(out));
        return;
      }
      res.writeHead(404); res.end('Not found');
    } catch (e) {
      res.writeHead(400, {'content-type': 'application/json'});
      res.end(JSON.stringify({error: e.message}));
    }
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Language NCA 2.10 local demo running at http://127.0.0.1:${PORT}/`);
  });
})();
