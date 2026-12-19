import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] || join(root, 'docs/stories/midnight-sidequest.json');
const output = process.argv[3] || join(root, 'docs/midnight-sidequest-showcase.html');
const data = JSON.parse(readFileSync(source, 'utf8'));
const embedded = JSON.stringify(data).replaceAll('<', '\\u003c');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:">
  <title>织叙 · 午夜档案室｜动态支线展示局</title>
  <style>
    :root{color-scheme:dark;--bg:#08151d;--bg2:#0d202a;--panel:#102934;--line:#8fb2bd34;--ink:#f4f0e6;--muted:#a7bac0;--gold:#f1cb8a;--teal:#8bddd0;--rust:#f0a47e;--serif:"STSong","Songti SC","Noto Serif CJK SC","SimSun",serif}
    *{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:radial-gradient(circle at 78% 12%,#17424c8c,transparent 34%),linear-gradient(155deg,#07131b,#0b1d27 52%,#07131b);color:var(--ink);font:15px/1.7 "Microsoft YaHei UI","Microsoft YaHei","PingFang SC",sans-serif}
    button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}button:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
    .top{position:sticky;top:0;z-index:10;display:flex;align-items:center;justify-content:space-between;gap:24px;min-height:68px;padding:0 clamp(18px,4vw,64px);background:#08151deb;border-bottom:1px solid var(--line);backdrop-filter:blur(14px)}
    .brand{display:flex;align-items:center;gap:11px;font:700 24px/1 var(--serif);color:var(--gold);letter-spacing:.12em}.brand svg{width:28px;height:28px}.brand small{font:500 11px/1.2 sans-serif;color:var(--muted);letter-spacing:.08em;padding-left:11px;border-left:1px solid var(--line)}
    nav{display:flex;gap:8px;overflow:auto;scrollbar-width:none}nav::-webkit-scrollbar{display:none}.nav-btn{white-space:nowrap;padding:9px 12px;border-radius:999px;color:var(--muted)}.nav-btn:hover{color:var(--gold)}.nav-btn.on{background:#f1cb8a18;color:var(--gold)}
    main{min-height:calc(100vh - 68px)}.hero{min-height:calc(100vh - 68px);display:grid;grid-template-columns:minmax(0,1.12fr) minmax(300px,.88fr);align-items:center;gap:42px;padding:clamp(44px,7vw,110px) clamp(24px,7vw,120px);position:relative;overflow:hidden}
    .hero:after{content:"";position:absolute;right:-9vw;top:8%;width:55vw;height:55vw;border:1px solid #8bddd032;border-radius:50%;box-shadow:0 0 0 80px #8bddd008,0 0 0 160px #8bddd006;pointer-events:none}
    .eyebrow{display:flex;align-items:center;gap:13px;color:var(--gold);letter-spacing:.15em;font-size:13px}.eyebrow:before{content:"";width:38px;height:1px;background:currentColor}.hero h1{font:700 clamp(52px,6.2vw,108px)/1.12 var(--serif);margin:18px 0 12px;letter-spacing:.04em}.hero .sub{font:400 clamp(20px,2vw,34px)/1.5 var(--serif);color:#d6e1e3;max-width:13em}.hero p{color:var(--muted);max-width:40em;margin:22px 0 0;font-size:16px}.hero-actions{display:flex;gap:14px;margin-top:34px}.primary,.ghost{padding:13px 21px;border-radius:9px}.primary{background:var(--gold);color:#14232b;font-weight:700}.ghost{border:1px solid var(--line);color:#d3dfe1}.ghost:hover,.primary:hover{filter:brightness(1.08)}
    .metrics{display:grid;grid-template-columns:repeat(2,1fr);gap:15px}.metric{background:#0c242ebc;border:1px solid var(--line);border-radius:16px;padding:22px}.metric b{display:block;color:var(--gold);font:700 38px/1 Georgia,serif}.metric span{display:block;color:var(--muted);margin-top:8px}.metric.wide{grid-column:1/-1}.metric.wide b{font-size:27px;color:var(--teal)}
    .story{display:grid;grid-template-columns:230px minmax(0,1fr);gap:0;min-height:calc(100vh - 68px)}aside{position:sticky;top:68px;align-self:start;height:calc(100vh - 68px);padding:30px 20px;border-right:1px solid var(--line);overflow:auto}aside h2{font:500 12px/1 sans-serif;color:var(--muted);letter-spacing:.16em;margin:0 10px 16px}.chapter{display:block;width:100%;text-align:left;padding:12px 13px;border-radius:10px;margin:4px 0;color:#bccace}.chapter small{display:block;color:#6f919c;font-size:11px;margin-bottom:2px}.chapter.active{background:#f1cb8a14;color:var(--gold)}.chapter:hover{background:#ffffff0a}
    .stage{padding:clamp(30px,5vw,72px);max-width:1220px;width:100%}.stage-head{display:flex;justify-content:space-between;align-items:end;gap:24px;border-bottom:1px solid var(--line);padding-bottom:22px;margin-bottom:30px}.stage-head h2{font:700 clamp(34px,4vw,62px)/1.2 var(--serif);margin:6px 0 0}.kicker{color:var(--teal);letter-spacing:.13em;font-size:12px}.time{font:italic 20px Georgia,serif;color:var(--gold)}
    .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(270px,.38fr);gap:24px}.card{border:1px solid var(--line);background:#0b222bd0;border-radius:15px;padding:22px}.card h3{margin:0 0 15px;color:var(--gold);font:600 20px/1.3 var(--serif)}.actions{display:grid;gap:12px}.action{padding:15px 17px;border-left:2px solid var(--teal);background:#8bddd00b;border-radius:0 10px 10px 0}.action b{display:block;color:var(--teal);font-size:12px;letter-spacing:.08em;margin-bottom:5px}.narrative{font:18px/2 var(--serif);color:#e5eceb}.narrative p{margin:0 0 18px}.narrative p:last-child{margin:0}
    .chips{display:flex;flex-wrap:wrap;gap:7px;margin-top:16px}.chip{font-size:11px;padding:5px 9px;border:1px solid var(--line);border-radius:999px;color:var(--muted)}.chip.good{color:var(--teal);border-color:#8bddd066}.chip.warn{color:var(--rust);border-color:#f0a47e66}
    .quest{position:relative;margin:18px 0;padding:20px 20px 20px 26px;border:1px solid #f1cb8a48;border-radius:14px;background:linear-gradient(110deg,#f1cb8a12,transparent 70%)}.quest:before{content:"";position:absolute;left:-5px;top:22px;width:9px;height:9px;border-radius:50%;background:var(--gold);box-shadow:0 0 18px var(--gold)}.quest h3{font:600 21px/1.4 var(--serif);margin:0 0 7px}.quest p{margin:6px 0;color:#d4dfe1}.quest .clue{color:var(--teal);font-size:14px}.quest .follow{color:var(--gold);font-size:14px}
    .review{padding:26px;border-radius:16px;border:1px solid #f0a47e66;background:linear-gradient(120deg,#f0a47e13,#0b222b)}.flow{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:14px}.flow span{padding:8px 12px;border-radius:999px;background:#ffffff08;border:1px solid var(--line)}.reject{color:var(--rust);font-weight:700}
    .ending{max-width:900px;margin:0 auto}.ending-title{font:700 clamp(42px,5vw,78px)/1.2 var(--serif);color:var(--gold);margin:12px 0 26px}.ending-text{font:21px/2.08 var(--serif);color:#edf2ef}.ending-text p{margin:0 0 24px}.epilogue{margin-top:38px;padding:27px 30px;border-left:2px solid var(--teal);background:#8bddd00a;font:18px/2 var(--serif);color:#d0dcde}.label{display:inline-flex;align-items:center;gap:9px;color:var(--rust);letter-spacing:.1em;font-size:12px}.label:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
    .engine{padding:26px;border:1px solid var(--line);border-radius:16px}.engine h3{font:700 34px/1.3 var(--serif);color:var(--rust);margin:8px 0}.engine p{font:17px/1.9 var(--serif);white-space:pre-line}.note{color:var(--muted);font-size:13px;margin-top:20px}.footer{padding:26px clamp(24px,6vw,90px);border-top:1px solid var(--line);color:#78919a;font-size:12px;display:flex;justify-content:space-between;gap:20px}
    .fade{animation:reveal .42s ease-out}@keyframes reveal{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
    @media(max-width:900px){.top{position:relative;align-items:flex-start;flex-direction:column;padding:18px}.hero{grid-template-columns:1fr;min-height:auto}.metrics{grid-template-columns:repeat(2,1fr)}.story{display:block}aside{position:static;height:auto;border-right:0;border-bottom:1px solid var(--line);display:flex;gap:6px;overflow:auto;padding:14px}aside h2{display:none}.chapter{min-width:130px}.grid{grid-template-columns:1fr}.stage-head{align-items:start;flex-direction:column}.footer{flex-direction:column}}
    @media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;animation:none!important}}
  </style>
</head>
<body>
  <header class="top">
    <button class="brand" data-view="hero" aria-label="返回封面">
      <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 20c8-18 22 18 30 0M5 20c8 18 22-18 30 0M20 4v32" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
      织叙 <small>WeaveTale · 实战展示</small>
    </button>
    <nav id="topnav" aria-label="章节导航"></nav>
  </header>
  <main id="app"></main>
  <footer class="footer">
    <span>织叙 · 午夜档案室动态支线展示局</span>
    <span>规则状态与文学化展示结局分开保存 · 无外部资源 · 可离线打开</span>
  </footer>
  <script>
  const data=${embedded};
  const esc=(s)=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const nav=[
    ['hero','封面'],...data.acts.map((a)=>['act-'+a.number,'第'+a.number+'幕']),
    ['quests','动态支线'],['review','审校修订'],['ending','展示版结局'],['engine','原始结果']
  ];
  const app=document.querySelector('#app');
  const topnav=document.querySelector('#topnav');
  let current='hero';
  topnav.innerHTML=nav.map(([id,label])=>'<button class="nav-btn" data-view="'+id+'">'+label+'</button>').join('');
  function select(id){
    current=id;
    document.querySelectorAll('[data-view]').forEach((el)=>el.classList.toggle('on',el.dataset.view===id));
    if(id==='hero') renderHero(); else if(id.startsWith('act-')) renderAct(Number(id.slice(4))); else if(id==='quests') renderQuests(); else if(id==='review') renderReview(); else if(id==='ending') renderEnding(); else renderEngine();
    window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  document.addEventListener('click',(e)=>{const b=e.target.closest('[data-view]');if(b)select(b.dataset.view)});
  window.addEventListener('keydown',(e)=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const i=nav.findIndex(x=>x[0]===current);select(nav[(i+(e.key==='ArrowRight'?1:nav.length-1))%nav.length][0])}});
  function renderHero(){
    const m=data.metrics;
    app.innerHTML='<section class="hero fade"><div><div class="eyebrow">MIDNIGHT ARCHIVE · DEEPSEEK LIVE RUN</div><h1>午夜档案室</h1><div class="sub">一局带动态支线的三人实测</div><p>三名角色从封条、纸痕与配电记录出发，在午夜窗口关闭前追查被换下的原件。DeepSeek 负责裁决、审校与旁白；规则引擎保留真实结果，文学化结局独立生成。</p><div class="hero-actions"><button class="primary" data-view="act-1">开始逐幕阅读</button><button class="ghost" data-view="quests">直接看动态支线</button></div></div><div class="metrics"><div class="metric"><b>'+m.acts+'</b><span>完整幕次</span></div><div class="metric"><b>'+m.players+'</b><span>协作角色</span></div><div class="metric"><b>'+m.referee+'</b><span>裁决 / 审校 / 导演请求</span></div><div class="metric"><b>'+m.narration+'</b><span>旁白请求</span></div><div class="metric"><b>'+m.sideQuestCompleted+'</b><span>完成的多支线</span></div><div class="metric"><b>'+m.revisions+'</b><span>主裁决审校修订</span></div><div class="metric wide"><b>'+m.inputTokens.toLocaleString()+' / '+m.outputTokens.toLocaleString()+'</b><span>输入 / 输出 Token</span></div></div></section>';
  }
  function renderAct(n){
    const a=data.acts.find(x=>x.number===n), qs=a.events||[];
    app.innerHTML='<div class="story fade"><aside><h2>六幕叙事</h2>'+nav.slice(1,7).map(([id,label])=>{const x=data.acts.find(z=>'act-'+z.number===id);return '<button class="chapter '+(id===current?'active':'')+'" data-view="'+id+'"><small>'+x.time+'</small>'+label+' · '+esc(x.title)+'</button>'}).join('')+'<h2 style="margin-top:24px">机制观察</h2><button class="chapter '+(current==='quests'?'active':'')+'" data-view="quests"><small>DYNAMIC</small>动态支线</button><button class="chapter '+(current==='review'?'active':'')+'" data-view="review"><small>CRITIC</small>审校修订</button><button class="chapter '+(current==='ending'?'active':'')+'" data-view="ending"><small>ENDING</small>展示版结局</button></aside><article class="stage"><div class="stage-head"><div><div class="kicker">第 '+a.number+' 幕</div><h2>'+esc(a.title)+'</h2></div><div class="time">'+a.time+'</div></div><div class="grid"><div><div class="card"><h3>本轮行动</h3><div class="actions">'+a.actions.map(x=>'<div class="action"><b>'+esc(x.actor)+'</b>'+esc(x.text)+'</div>').join('')+'</div><div class="chips">'+a.trace.stages.map(s=>'<span class="chip">'+esc(s)+'</span>').join('')+(a.trace.revisions?'<span class="chip warn">修订 '+a.trace.revisions+' 次</span>':'')+'</div></div><div class="card" style="margin-top:20px"><h3>公开场景</h3><div class="narrative">'+a.publicText.split(/\\n\\s*\\n/).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div></div></div><div>'+qs.map(q=>'<div class="quest"><h3>'+esc(q.title)+'</h3><p>调查者：'+esc(q.participants.join('、'))+'</p><p>状态：<b>'+esc(q.status)+'</b></p>'+(q.clues||[]).map(c=>'<p class="clue">辅助线索 · '+esc(c)+'</p>').join('')+(q.followUp?'<p class="follow">后续方向 · '+esc(q.followUp)+'</p>':'')+'</div>').join('')+'<div class="card"><h3>规则轨迹</h3><p>裁决阶段 '+a.trace.requests.referee+' 次</p><p>旁白阶段 '+a.trace.requests.narration+' 次</p><p>主审校修订 '+a.trace.revisions+' 次</p></div></div></div></article></div>';
  }
  function renderQuests(){
    app.innerHTML='<section class="stage fade" style="margin:auto"><div class="stage-head"><div><div class="kicker">CONSTRAINED DYNAMIC NARRATIVE</div><h2>动态支线</h2></div></div>'+data.sidequests.map(q=>'<div class="quest"><h3>'+esc(q.title)+'</h3><p>第 '+q.turn+' 幕提出 · 参与者：'+esc(q.participants.join('、'))+' · 状态：<b>'+esc(q.status)+'</b></p>'+(q.clues||[]).map(c=>'<p class="clue">辅助线索 · '+esc(c)+'</p>').join('')+(q.followUp?'<p class="follow">后续方向 · '+esc(q.followUp)+'</p>':'<p>这条线索在终局窗口关闭时结束，没有强制完成。</p>')+'</div>').join('')+'<div class="card"><h3>设计要点</h3><p>支线由剧情导演根据未被主剧本覆盖的自然行动提出；Schema、世界规则和 Critic 先审查，再由参与者在后续回合推进。它只产生辅助线索和后续方向，不改写核心证据与固定真相。</p></div></section>';
  }
  function renderReview(){
    const r=data.review;
    app.innerHTML='<section class="stage fade" style="margin:auto"><div class="stage-head"><div><div class="kicker">GENERATE · CRITIQUE · REVISE</div><h2>审校修订</h2></div></div><div class="review"><span class="label">第 '+r.turn+' 幕发生真实驳回</span><p>Critic 在首轮裁决中指出 '+r.rejected.flat().length+' 处隐私边界问题。诊断没有暴露到公开叙事，而是回传给裁决者重新生成；第二次审查通过后才进入结算。</p><div class="flow">'+r.stages.map((s,i)=>'<span'+(i===1?' class="reject"':'')+'>'+esc(s)+'</span>').join('')+'</div></div><div class="card" style="margin-top:20px"><h3>结构化诊断</h3><p>'+r.rejected.flat().map(esc).join(' · ')+'</p></div></section>';
  }
  function renderEnding(){
    const e=data.presentationEnding;
    app.innerHTML='<article class="stage ending fade"><span class="label">LLM 展示版结局 · 引擎原始结果另存</span><h2 class="ending-title">'+esc(e.title)+'</h2><div class="ending-text">'+e.ending.split(/\\n\\s*\\n/).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div><div class="epilogue">'+e.epilogue.split(/\\n\\s*\\n/).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div><p class="note">由 DeepSeek 根据六幕真实行动、公开场景、动态线索和规则结果生成。它不新增规则证据，也不回写 SQLite 对局状态。</p></article>';
  }
  function renderEngine(){
    const o=data.engineOutcome,e=data.presentationEnding;
    app.innerHTML='<section class="stage fade" style="margin:auto"><div class="stage-head"><div><div class="kicker">SOURCE OF TRUTH</div><h2>原始规则结果</h2></div></div><div class="engine"><span class="label">未经过展示层改写</span><h3>'+esc(o.title)+'</h3><p>'+esc(o.text)+'</p></div><div class="card" style="margin-top:20px"><h3>展示版生成记录</h3><p>标题：'+esc(e.title)+'</p><p>额外调用输入 '+e.usage.inputTokens.toLocaleString()+' Token，输出 '+e.usage.outputTokens.toLocaleString()+' Token。</p><p class="note">展示层结局只用于阅读与课程展示；数据库、复盘和规则轨迹仍保留原始“未决”结果，可独立复核。</p></div></section>';
  }
  renderHero();
  </script>
</body>
</html>`;

writeFileSync(output, html, 'utf8');
console.log(JSON.stringify({ output, bytes: Buffer.byteLength(html), acts: data.acts.length }));
