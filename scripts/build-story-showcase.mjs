import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] || join(root, 'docs/stories/midnight-sidequest.json');
const output = process.argv[3] || join(root, 'docs/midnight-sidequest-showcase.html');
const file = JSON.parse(readFileSync(source, 'utf8'));
const scene = file.selectedScene;
const data = { scene, roles: { archivist: '许棠', reporter: '罗舟', technician: '陆岑' } };
const embedded = JSON.stringify(data).replaceAll('<', '\\u003c');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:">
  <title>织叙 · 一幕看懂多智能体</title>
  <style>
    :root{color-scheme:dark;--bg:#08151f;--panel:#0d242e;--panel2:#102d38;--ink:#f5f1e8;--muted:#9eb4bc;--gold:#f0c982;--teal:#83d9cc;--rust:#ee9f79;--line:#8db3bd35;--serif:"STSong","Songti SC","Noto Serif CJK SC",serif}
    *{box-sizing:border-box}html,body{height:100%}body{margin:0;background:radial-gradient(ellipse at 75% 20%,#18444e88,transparent 35%),linear-gradient(165deg,#07131b,#0b1d27 60%,#07131b);color:var(--ink);font:15px/1.6 "Microsoft YaHei UI","Microsoft YaHei",sans-serif;overflow:hidden}
    button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}button:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
    #stage{height:100%;display:grid;grid-template-rows:auto 1fr auto}.bar{height:70px;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:0 clamp(18px,4vw,64px);border-bottom:1px solid var(--line);background:#08151fd9;backdrop-filter:blur(14px)}
    .brand,.tools,#chapters,.transport,.dots,.flow{display:flex;align-items:center}.brand{gap:10px;color:var(--gold);font:700 23px/1 var(--serif);letter-spacing:.1em}.brand svg{width:29px}.brand small{color:var(--muted);font:500 11px/1.3 sans-serif;letter-spacing:.08em;padding-left:11px;border-left:1px solid var(--line)}
    #chapters{gap:clamp(8px,1.6vw,24px);height:100%;overflow:auto;scrollbar-width:none}#chapters::-webkit-scrollbar{display:none}.chapter{height:100%;padding:0 4px;color:#a8bac0;position:relative;white-space:nowrap}.chapter small{font:italic 11px Georgia;margin-right:5px;color:#6f8d96}.chapter.on{color:var(--gold)}.chapter.on:after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--gold);box-shadow:0 0 12px #f0c98266}
    .tools{gap:10px}.tool{min-height:38px;padding:0 10px;display:flex;align-items:center;gap:6px;color:var(--muted);border-radius:8px}.tool:hover{color:var(--gold);background:#ffffff08}.tool svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.7}
    #screen{min-height:0;position:relative;overflow:hidden}.slide{position:absolute;inset:0;padding:clamp(28px,5vw,72px);overflow:auto;display:grid;align-items:center}.slide.cover{grid-template-columns:minmax(0,1.04fr) minmax(320px,.76fr);gap:40px}.slide-inner{width:min(100%,1180px);margin:auto}.eyebrow,.kicker{color:var(--gold);letter-spacing:.15em;font-size:12px;display:flex;align-items:center;gap:11px}.eyebrow:before{content:"";width:34px;height:1px;background:currentColor}
    h1,.hero-title{font:700 clamp(44px,6vw,88px)/1.18 var(--serif);margin:14px 0 8px;letter-spacing:.04em}.hero-sub{font:400 clamp(18px,2vw,28px)/1.5 var(--serif);color:#d4e0e2}.hero-copy p{max-width:36em;color:var(--muted);margin:20px 0 0}.metrics{display:flex;gap:30px;margin-top:34px}.metric b{display:block;color:var(--gold);font:700 32px/1 Georgia}.metric span{font-size:11px;color:var(--muted)}.primary{background:var(--gold);color:#12232b;padding:12px 21px;border-radius:9px;font-weight:700;margin-top:28px}
    .poster{width:min(100%,520px);justify-self:end;opacity:.9;filter:drop-shadow(0 18px 50px #0008)}.poster svg{display:block;width:100%;height:auto}
    .scene-head{display:flex;justify-content:space-between;align-items:end;gap:20px;border-bottom:1px solid var(--line);padding-bottom:17px;margin-bottom:24px}.scene-head h2{font:700 clamp(30px,4vw,52px)/1.2 var(--serif);margin:6px 0 0}.step-no{font:italic 21px Georgia;color:var(--gold)}
    .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,.44fr);gap:18px}.panel{padding:20px;border:1px solid var(--line);border-radius:14px;background:#0a2029d9}.panel h3{font:600 19px/1.3 var(--serif);margin:0 0 12px;color:var(--teal)}.panel.gold h3{color:var(--gold)}.output{margin:0;padding:14px;border-radius:9px;background:#061118;border:1px solid #ffffff12;color:#c9dedd;font:12px/1.65 Consolas,"SFMono-Regular",monospace;white-space:pre-wrap;overflow:auto}.prose{font:16px/1.9 var(--serif);color:#e0e9e8}.quote{padding-left:15px;border-left:2px solid var(--teal);font:17px/1.9 var(--serif)}
    .input-list{display:grid;gap:10px}.input{padding:14px 16px;border:1px solid var(--line);border-radius:11px;background:#0b232c}.input.side{border-color:#f0c98255}.input b{display:block;color:var(--teal);font-size:11px;letter-spacing:.1em;margin-bottom:4px}.input.side b{color:var(--gold)}
    .flow{gap:9px;flex-wrap:wrap;margin-top:12px}.node{padding:8px 12px;border-radius:999px;border:1px solid var(--line);background:#ffffff06}.node.on{background:#83d9cc18;border-color:#83d9cc66;color:var(--teal)}.node.gold{background:#f0c98214;color:var(--gold);border-color:#f0c98266}.arrow{color:#58747d}
    .before-after{display:grid;grid-template-columns:1fr 1fr;gap:12px}.state{padding:16px;border-radius:12px;border:1px solid var(--line);background:#091b23}.state b{display:block;color:var(--rust);font-size:11px;letter-spacing:.1em}.state.after b{color:var(--teal)}.state p{margin:8px 0 0}.tags{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.tag{padding:4px 9px;border-radius:999px;background:#83d9cc17;color:var(--teal);font-size:11px}.tag.gold{background:#f0c98218;color:var(--gold)}
    .necessity{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:18px}.need{padding:17px;border:1px solid var(--line);border-radius:13px;background:#0a2029}.need b{display:block;color:var(--gold);font:600 17px/1.4 var(--serif);margin-bottom:5px}.need span{color:var(--muted);font-size:12px}
    #transport{min-height:74px;border-top:1px solid var(--line);padding:0 clamp(20px,4vw,64px);justify-content:space-between;color:var(--muted)}.nav-control{min-height:42px;padding:0 12px;display:flex;align-items:center;gap:8px;border-radius:9px}.nav-control:hover{color:var(--gold);background:#ffffff08}.nav-control svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.8}.dots{gap:6px}.dot{width:7px;height:7px;border-radius:50%;background:#506a73}.dot.on{background:var(--gold);box-shadow:0 0 10px #f0c982}.counter{font:italic 14px Georgia;min-width:80px;text-align:right}
    [hidden]{display:none!important}.fade{animation:reveal .38s ease-out}@keyframes reveal{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
    @media(max-width:900px){#stage{grid-template-rows:auto 1fr auto}.bar{height:auto;min-height:62px;flex-wrap:wrap;padding:12px 16px}#chapters{order:3;width:100%;height:38px}.brand small,#chapters small{display:none}.slide.cover{grid-template-columns:1fr}.poster{display:none}.two{grid-template-columns:1fr}.necessity{grid-template-columns:1fr}.metrics{gap:18px}.slide{padding:24px 18px}.scene-head{align-items:start;flex-direction:column}#transport{padding:10px 16px}.dots{display:none}}
    @media(prefers-reduced-motion:reduce){*{animation:none!important}}
  </style>
</head>
<body>
  <div id="stage">
    <header class="bar">
      <button class="brand" data-go="0" aria-label="回到封面">
        <svg viewBox="0 0 40 40"><path d="M5 20c8-18 22 18 30 0M5 20c8 18 22-18 30 0M20 4v32" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
        织叙 <small>一幕看懂多智能体</small>
      </button>
      <nav id="chapters" aria-label="内部步骤"></nav>
      <div class="tools">
        <button class="tool" id="play" aria-label="自动播放"><svg viewBox="0 0 24 24"><path id="play-icon" d="M7 4l13 8-13 8z"/></svg><span>播放</span></button>
        <button class="tool" id="fullscreen" aria-label="全屏"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg><span>全屏</span></button>
      </div>
    </header>
    <main id="screen"></main>
    <footer id="transport">
      <button class="nav-control" id="prev"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg><span>上一步</span></button>
      <div class="dots" id="dots"></div>
      <button class="nav-control" id="next"><span>下一步</span><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
      <div class="counter" id="counter"></div>
    </footer>
  </div>
  <script>
  const DATA=${embedded};
  const scene=DATA.scene, agent=scene.internal, roles=DATA.roles;
  const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const pretty=o=>esc(JSON.stringify(o,null,2));
  const nav=[['封面','00'],['玩家输入','01'],['总控','02'],['裁判','03'],['审查','04'],['进度 Agent','05'],['规则写入','06'],['旁白','07'],['设计必要性','08']];
  const screen=document.querySelector('#screen'), chapters=document.querySelector('#chapters'), dots=document.querySelector('#dots');
  let index=0,timer=null,playing=false;
  chapters.innerHTML=nav.map((x,i)=>'<button class="chapter" data-go="'+i+'"><small>'+x[1]+'</small>'+x[0]+'</button>').join('');
  dots.innerHTML=nav.map((_,i)=>'<button class="dot" data-go="'+i+'" aria-label="第'+i+'步"></button>').join('');
  function head(no,title,kicker){return '<div class="scene-head"><div><div class="kicker">'+kicker+'</div><h2>'+title+'</h2></div><div class="step-no">'+no+' / 08</div></div>'}
  const slides=[
    ()=>'<section class="slide cover fade"><div class="hero-copy"><div class="eyebrow">MIDNIGHT ARCHIVE · AGENT TRACE</div><h1>借阅台压痕</h1><div class="hero-sub">一次行动，六层内部工作</div><p>只展示实测第二幕：三名玩家提交行动，总控拆分任务，不同 Agent 分别理解、审查、判断进度，规则再写入世界，旁白只读取公开结果。</p><div class="metrics"><div class="metric"><b>3</b><span>玩家输入</span></div><div class="metric"><b>6</b><span>内部步骤</span></div><div class="metric"><b>1</b><span>支线完成</span></div></div><button class="primary" data-go="1">开始播放 Trace</button></div><div class="poster">'+poster()+'</div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('01','玩家输入','INPUT')+'<div class="input-list">'+scene.actions.map(a=>'<div class="input '+((a.text.includes('支线'))?'side':'')+'"><b>'+esc(a.actor)+((a.text.includes('支线'))?' · 支线':'')+'</b>'+esc(a.text)+'</div>').join('')+'</div><div class="flow"><span class="node on">许棠：加入</span><span class="arrow">→</span><span class="node gold">罗舟：续查</span><span class="arrow">→</span><span class="node">陆岑：主行动</span></div></div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('02','总控拆成两条路线','SUPERVISOR')+'<div class="two"><div class="panel gold"><h3>结构化输出</h3><pre class="output">'+pretty(agent.supervisor)+'</pre></div><div class="panel"><h3>为什么需要总控</h3><p class="prose">三条输入不是三次同样的模型调用：许棠是在加入支线，罗舟是在推进支线，陆岑才是主线行动。</p><div class="flow"><span class="node">主线裁判</span><span class="arrow">→</span><span class="node gold">陆岑</span><span class="node on">支线导演</span><span class="arrow">→</span><span class="node gold">许棠 + 罗舟</span></div></div></div></div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('03','裁判只处理主线行动','ADJUDICATOR')+'<div class="two"><div class="panel"><h3>私下输出 · 陆岑</h3><pre class="output">'+pretty(agent.adjudicator)+'</pre></div><div class="panel gold"><h3>这段输出只给陆岑</h3><p class="quote">'+esc(agent.adjudicator.text)+'</p></div></div></div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('04','Critic 检查候选能否生效','CRITIC')+'<div class="two"><div class="panel"><h3>审查输出</h3><pre class="output">'+pretty(agent.critic)+'</pre></div><div class="panel gold"><h3>闸门</h3><p class="prose">裁判给出候选结论，Critic 检查越权与泄密。本次没有违规，候选才进入规则结算。</p><div class="flow"><span class="node">候选</span><span class="arrow">→</span><span class="node on">审查通过</span><span class="arrow">→</span><span class="node gold">允许写入</span></div></div></div></div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('05','另一个 Agent 判断支线进度','PROGRESS AGENT')+'<div class="two"><div class="panel gold"><h3>支线进度输出</h3><pre class="output">'+pretty(agent.director)+'</pre></div><div class="panel"><h3>不能由主线裁判顺手决定</h3><p class="prose">罗舟在续查“借阅台压痕”。进度 Agent 单独判断动作是否满足支线完成条件，再提交一个结构化命令。</p><div class="flow"><span class="node gold">续查文本</span><span class="arrow">→</span><span class="node">进度 Agent</span><span class="arrow">→</span><span class="node on">complete</span></div></div></div></div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('06','规则 Agent 写入真实状态','WORLD RULES')+'<div class="before-after"><div class="state"><b>写入前</b><p>支线：借阅台压痕</p><div class="tags"><span class="tag gold">active</span><span class="tag">罗舟</span><span class="tag">0 条线索</span></div></div><div class="state after"><b>写入后</b><p>支线：借阅台压痕</p><div class="tags"><span class="tag">completed</span><span class="tag">罗舟</span><span class="tag">许棠</span><span class="tag">1 条线索</span></div></div></div><div class="two" style="margin-top:16px"><div class="panel"><h3>规则命令</h3><pre class="output">'+pretty(agent.rules.commands)+'</pre></div><div class="panel gold"><h3>可公开线索与后续</h3><p class="prose">'+esc(agent.rules.event.clues[0])+'</p><p class="quote">'+esc(agent.rules.event.followUp)+'</p></div></div></div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('07','旁白只读取公开结果','NARRATOR')+'<div class="two"><div class="panel"><h3>公开叙事输出</h3><p class="quote">'+esc(agent.narrator.text)+'</p></div><div class="panel gold"><h3>隔离规则</h3><p class="prose">陆岑的详细私下回执没有进入这里。旁白只能拿已通过审查的公开结果，因此可以写得自然，却不会把私密信息说漏。</p><div class="flow"><span class="node on">公开结果</span><span class="arrow">→</span><span class="node">旁白</span><span class="arrow">→</span><span class="node gold">房间可见</span></div></div></div></div></section>',
    ()=>'<section class="slide fade"><div class="slide-inner">'+head('08','为什么不是一次提示词','AGENT DESIGN')+'<div class="necessity"><div class="need"><b>理解与进度分离</b><span>裁判处理陆岑的主行动；进度 Agent 单独判断罗舟是否完成未预设调查。</span></div><div class="need"><b>模型与权限分离</b><span>模型只能提出候选，Critic 和规则决定能否写入，不能口头宣称支线完成。</span></div><div class="need"><b>私密与公开分离</b><span>陆岑得到私有回执；旁白只拿公开结果，避免秘密通过叙事泄漏。</span></div></div><div class="panel" style="margin-top:18px"><h3>真实调用链</h3><div class="flow"><span class="node">裁判</span><span class="arrow">→</span><span class="node">Critic</span><span class="arrow">→</span><span class="node">规则结算</span><span class="arrow">→</span><span class="node gold">进度 Agent</span><span class="arrow">→</span><span class="node">规则写入</span><span class="arrow">→</span><span class="node on">旁白</span></div></div></div></section>'
  ];
  function poster(){return '<svg viewBox="0 0 520 560" aria-hidden="true"><defs><radialGradient id="glow"><stop stop-color="#f5d697"/><stop offset=".35" stop-color="#c28d4e"/><stop offset="1" stop-color="#122e39"/></radialGradient><linearGradient id="cab" x2=".2" y2="1"><stop stop-color="#1b4b57"/><stop offset="1" stop-color="#071a23"/></linearGradient><linearGradient id="paper" x2="0" y2="1"><stop stop-color="#f4e6c5"/><stop offset="1" stop-color="#b99a69"/></linearGradient></defs><circle cx="310" cy="210" r="190" fill="url(#glow)" opacity=".38"/><circle cx="310" cy="210" r="143" fill="none" stroke="#f0ca87" stroke-width="2" opacity=".58"/><circle cx="310" cy="210" r="126" fill="none" stroke="#f0ca87" stroke-width="1" stroke-dasharray="2 9" opacity=".65"/><path d="M70 190L350 115L465 205L174 292Z" fill="url(#cab)" stroke="#79c8bf" stroke-opacity=".5" stroke-width="2"/><path d="M70 190V470L174 530V292Z" fill="#0c2631" stroke="#5c9b9c" stroke-opacity=".45" stroke-width="2"/><path d="M174 292L465 205V440L174 530Z" fill="#102f3a" stroke="#78b9b4" stroke-opacity=".45" stroke-width="2"/><path d="M202 307L434 240V426L202 498Z" fill="#081a22"/><g transform="rotate(-8 320 360)"><rect x="248" y="244" width="170" height="240" rx="5" fill="url(#paper)" stroke="#fff1cf" stroke-opacity=".6"/><path d="M278 288H389M278 316H379M278 344H397M278 372H365M278 400H392M278 428H372" stroke="#806b4d" stroke-opacity=".58" stroke-width="3"/><path d="M292 458Q325 430 350 462" fill="none" stroke="#8d3d2e" stroke-width="5" opacity=".75"/><circle cx="387" cy="267" r="20" fill="none" stroke="#a84335" stroke-width="4" opacity=".75"/></g><path d="M65 469L173 531L467 441" fill="none" stroke="#edc781" stroke-width="2" opacity=".7"/><path d="M107 90L155 43L251 86L209 139Z" fill="#f0c982" opacity=".84"/><path d="M176 152C254 84 311 255 401 145" fill="none" stroke="#83d9cc" stroke-width="3"/><circle cx="176" cy="152" r="7" fill="#83d9cc"/><circle cx="401" cy="145" r="7" fill="#f0c982"/></svg>'}
  function render(){
    screen.innerHTML=slides[index]();
    document.querySelectorAll('[data-go]').forEach(el=>el.classList.toggle('on',Number(el.dataset.go)===index));
    document.querySelector('#counter').textContent=String(index).padStart(2,'0')+' / '+String(nav.length-1).padStart(2,'0');
  }
  function go(next){index=(next+nav.length)%nav.length;render()}
  document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)go(Number(b.dataset.go))});
  document.querySelector('#prev').onclick=()=>go(index-1); document.querySelector('#next').onclick=()=>go(index+1);
  window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')go(index-1);if(e.key==='ArrowRight')go(index+1);if(e.key.toLowerCase()==='f')toggleFull()});
  function toggleFull(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.()}
  document.querySelector('#fullscreen').onclick=toggleFull;
  function stop(){if(timer)clearInterval(timer);timer=null;playing=false;document.querySelector('#play span').textContent='播放';document.querySelector('#play-icon').setAttribute('d','M7 4l13 8-13 8z')}
  function start(){if(playing)return stop();playing=true;document.querySelector('#play span').textContent='暂停';document.querySelector('#play-icon').setAttribute('d','M7 4h4v16H7zm6 0h4v16h-4z');timer=setInterval(()=>go(index+1),4800)}
  document.querySelector('#play').onclick=start;render();
  </script>
</body>
</html>`;

writeFileSync(output, html, 'utf8');
console.log(JSON.stringify({ output, bytes: Buffer.byteLength(html), steps: 9 }));
