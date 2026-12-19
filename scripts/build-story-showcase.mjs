import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] || join(root, 'docs/stories/midnight-sidequest.json');
const output = process.argv[3] || join(root, 'docs/midnight-sidequest-showcase.html');
const data = JSON.parse(readFileSync(source, 'utf8'));
const scene = data.selectedScene;
const internal = scene.internal;
const roleNames = { archivist: '许棠', reporter: '罗舟', technician: '陆岑' };
const esc = value => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const json = (value, pretty = true) => esc(JSON.stringify(value, null, pretty ? 2 : 0));

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
  <title>织叙 · 一幕看懂内部 Agent</title>
  <style>
    :root{color-scheme:dark;--bg:#08161e;--panel:#0d242e;--panel2:#102c37;--line:#8bddd035;--ink:#f3efe4;--muted:#9fb5bb;--gold:#efc987;--teal:#83d9cd;--red:#eda27e;--serif:"STSong","Songti SC","Noto Serif CJK SC",serif}
    *{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 78% 5%,#17465088,transparent 30%),linear-gradient(160deg,#07131b,#0a1c25 55%,#07131b);color:var(--ink);font:14px/1.7 "Microsoft YaHei UI","Microsoft YaHei",sans-serif}
    .shell{width:min(1120px,calc(100% - 36px));margin:auto}.top{height:68px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);color:var(--muted)}.brand{display:flex;align-items:center;gap:11px;color:var(--gold);font:700 23px/1 var(--serif);letter-spacing:.12em}.brand svg{width:28px}.tag{font-size:12px;letter-spacing:.1em}
    header{padding:64px 0 42px;display:grid;grid-template-columns:1fr auto;gap:30px;align-items:end}.eyebrow{color:var(--teal);font-size:12px;letter-spacing:.16em;text-transform:uppercase}h1{font:700 clamp(42px,6vw,76px)/1.16 var(--serif);margin:10px 0 8px;letter-spacing:.03em}.sub{color:#c9d7d9;font:20px/1.5 var(--serif)}.stats{display:flex;gap:22px}.stat b{display:block;color:var(--gold);font:700 30px/1 Georgia}.stat span{font-size:11px;color:var(--muted)}
    h2{font:600 24px/1.4 var(--serif);margin:0 0 16px}.section{padding:28px 0}.inputs{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.input{background:#0c222bd9;border:1px solid var(--line);border-radius:13px;padding:16px}.input b{display:block;color:var(--teal);font-size:12px;margin-bottom:6px}.input.side{border-color:#efc98755}.input.side b{color:var(--gold)}
    .trace{position:relative;display:grid;gap:14px}.trace:before{content:"";position:absolute;left:22px;top:22px;bottom:22px;width:1px;background:linear-gradient(var(--teal),var(--gold),#83d9cd88)}.step{position:relative;margin-left:48px;background:#0b222bd9;border:1px solid var(--line);border-radius:14px;padding:18px 20px}.step:before{content:attr(data-no);position:absolute;left:-48px;top:15px;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#102c37;border:1px solid var(--teal);color:var(--teal);font:700 12px Georgia}.step.rule:before{border-color:var(--gold);color:var(--gold)}.step-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}.agent{color:var(--teal);font-size:12px;letter-spacing:.1em;font-weight:700}.agent.gold{color:var(--gold)}.status{font-size:11px;padding:3px 9px;border-radius:999px;background:#83d9cd15;color:var(--teal);border:1px solid #83d9cd38}.meta{color:var(--muted);font-size:12px;margin-bottom:10px}.output{font:13px/1.65 Consolas,"SFMono-Regular",monospace;background:#061118;border:1px solid #ffffff12;border-radius:9px;padding:13px;white-space:pre-wrap;color:#cce0df;overflow:auto}.private{font:15px/1.85 var(--serif);color:#e6ece9}.quote{font:16px/1.9 var(--serif);color:#d9e3e3;padding-left:14px;border-left:2px solid var(--teal)}
    .result{display:flex;flex-wrap:wrap;gap:9px;margin-top:12px}.pill{padding:5px 10px;border-radius:999px;background:var(--gold);color:#14232a;font-size:12px;font-weight:700}.pill.soft{background:#83d9cd18;color:var(--teal);border:1px solid #83d9cd48}.why{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.why .card{padding:18px;border-radius:13px;background:#0b222b99;border:1px solid var(--line)}.why b{display:block;color:var(--gold);font:600 16px/1.4 var(--serif);margin-bottom:5px}.why span{color:var(--muted);font-size:12px}.foot{padding:25px 0 42px;color:#6f8a93;font-size:11px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:18px}
    @media(max-width:760px){header{grid-template-columns:1fr;padding-top:42px}.inputs,.why{grid-template-columns:1fr}.stats{justify-content:flex-start}.top{height:60px}.foot{flex-direction:column}.step{margin-left:38px}.trace:before{left:15px}.step:before{left:-39px;width:28px;height:28px}}
  </style>
</head>
<body>
  <div class="shell">
    <div class="top">
      <div class="brand"><svg viewBox="0 0 40 40"><path d="M5 20c8-18 22 18 30 0M5 20c8 18 22-18 30 0M20 4v32" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>织叙</div>
      <span class="tag">ONE SCENE · INTERNAL AGENTS</span>
    </div>
    <header>
      <div><div class="eyebrow">第 ${scene.number} 幕 · 内部工作流</div><h1>${esc(scene.title)}</h1><div class="sub">${esc(scene.subtitle)}</div></div>
      <div class="stats"><div class="stat"><b>3</b><span>玩家行动</span></div><div class="stat"><b>4</b><span>专业角色</span></div><div class="stat"><b>1</b><span>支线完成</span></div></div>
    </header>
    <section class="section"><h2>玩家输入</h2><div class="inputs">
      ${scene.actions.map(action => `<div class="input ${action.text.includes('支线') ? 'side' : ''}"><b>${esc(action.actor)}</b>${esc(action.text)}</div>`).join('')}
    </div></section>
    <section class="section"><h2>内部发生了什么</h2><div class="trace">
      <article class="step" data-no="01">
        <div class="step-head"><span class="agent">总控 / SUPERVISOR</span><span class="status">拆分与路由</span></div>
        <div class="output">${json(internal.supervisor)}</div>
      </article>
      <article class="step" data-no="02">
        <div class="step-head"><span class="agent">裁判 / ADJUDICATOR</span><span class="status">${esc(internal.adjudicator.kind)}</span></div>
        <div class="meta">只处理主行动：${esc(internal.adjudicator.actor)}</div>
        <div class="private">${esc(internal.adjudicator.text)}</div>
      </article>
      <article class="step" data-no="03">
        <div class="step-head"><span class="agent">审查 / CRITIC</span><span class="status">通过</span></div>
        <div class="output">${json(internal.critic)}</div>
      </article>
      <article class="step" data-no="04">
        <div class="step-head"><span class="agent gold">导演 / PROGRESS AGENT</span><span class="status">${esc(internal.director.status)}</span></div>
        <div class="meta">只有这名 Agent 判断这次续查是否满足支线完成条件。</div>
        <div class="output">${json(internal.director)}</div>
      </article>
      <article class="step rule" data-no="05">
        <div class="step-head"><span class="agent gold">规则 / WORLD RULES</span><span class="status">写入成功</span></div>
        <div class="output">${json(internal.rules.commands)}</div>
        <div class="result">
          <span class="pill">调查完成</span>
          ${internal.rules.event.participants.map(id => `<span class="pill soft">${esc(roleNames[id] || id)}</span>`).join('')}
        </div>
        <p class="quote">${esc(internal.rules.event.clues[0])}</p>
        <p class="meta">后续方向：${esc(internal.rules.event.followUp)}</p>
      </article>
      <article class="step" data-no="06">
        <div class="step-head"><span class="agent">旁白 / NARRATOR</span><span class="status">只读公开结果</span></div>
        <div class="quote">${esc(internal.narrator.text)}</div>
      </article>
    </div></section>
    <section class="section"><h2>为什么需要这些 Agent</h2><div class="why">
      <div class="card"><b>一个负责理解，一个负责追问</b><span>裁判理解陆岑想做什么；进度 Agent 单独判断罗舟是否真的完成了未预设调查。</span></div>
      <div class="card"><b>模型不能直接改世界</b><span>模型只提交结构化候选，规则检查后才能完成支线、写入辅助线索和后续方向。</span></div>
      <div class="card"><b>私密回执与公开叙事分离</b><span>陆岑得到具体技术发现；旁白只拿已经公开的结果，不会泄露私人线索。</span></div>
    </div></section>
    <div class="foot"><span>午夜档案室 · DeepSeek 实战局第二幕</span><span>内部输出已截取关键字段；原始状态与完整流程保留在项目报告中</span></div>
  </div>
</body>
</html>`;

writeFileSync(output, html, 'utf8');
console.log(JSON.stringify({ output, bytes: Buffer.byteLength(html), scene: scene.title }));
