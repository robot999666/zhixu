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
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:">
  <title>织叙 · 许棠的一夜</title>
  <style>
    :root{color-scheme:dark;--bg:#08151f;--panel:#0d242e;--ink:#f4f0e7;--muted:#9cb2ba;--gold:#efc983;--teal:#84d9cc;--rust:#ed9f79;--line:#8db4bd34;--serif:"STSong","Songti SC","Noto Serif CJK SC",serif}
    *{box-sizing:border-box}html,body{height:100%}body{margin:0;overflow:hidden;background:radial-gradient(ellipse at 78% 16%,#18454f88,transparent 36%),linear-gradient(164deg,#07131b,#0b1d27 58%,#07131b);color:var(--ink);font:15px/1.65 "Microsoft YaHei UI","Microsoft YaHei",sans-serif}
    button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}button:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
    #stage{height:100%;display:grid;grid-template-rows:auto 1fr auto}.bar{height:70px;padding:0 clamp(18px,4vw,62px);display:flex;align-items:center;justify-content:space-between;gap:20px;border-bottom:1px solid var(--line);background:#08151fd9;backdrop-filter:blur(14px)}
    .brand,.tools,#chapters,.transport,.flow{display:flex;align-items:center}.brand{gap:11px;color:var(--gold);font:700 23px/1 var(--serif);letter-spacing:.1em}.brand svg{width:29px}.brand small{padding-left:11px;border-left:1px solid var(--line);color:var(--muted);font:500 11px/1.3 sans-serif;letter-spacing:.06em}
    #chapters{height:100%;gap:clamp(6px,1.3vw,20px);overflow:auto;scrollbar-width:none}#chapters::-webkit-scrollbar{display:none}.chapter{height:100%;white-space:nowrap;color:#a8b9be;position:relative;padding:0 4px}.chapter small{margin-right:5px;color:#6e8b94;font:italic 11px Georgia}.chapter.on{color:var(--gold)}.chapter.on:after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--gold);box-shadow:0 0 12px #efc98366}
    .tools{gap:8px}.tool{min-height:38px;padding:0 10px;display:flex;align-items:center;gap:6px;color:var(--muted);border-radius:8px}.tool:hover{color:var(--gold);background:#ffffff08}.tool svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.7}
    #screen{min-height:0;position:relative;overflow:hidden}.slide{position:absolute;inset:0;display:grid;align-items:center;padding:clamp(25px,4.5vw,68px);overflow:auto}.slide-inner{width:min(100%,1160px);margin:auto}.cover{grid-template-columns:minmax(0,1fr) minmax(330px,.72fr);gap:42px}.cover-inner{width:min(100%,1180px);margin:auto}
    .eyebrow,.kicker{color:var(--gold);font-size:12px;letter-spacing:.14em;display:flex;align-items:center;gap:10px}.eyebrow:before{content:"";width:34px;height:1px;background:currentColor}h1{font:700 clamp(48px,6.4vw,92px)/1.14 var(--serif);margin:14px 0 8px;letter-spacing:.04em}.hero-sub{font:400 clamp(19px,2vw,29px)/1.5 var(--serif);color:#d3dfe1}.cover p{max-width:34em;color:var(--muted);margin:20px 0 0}.metrics{display:flex;gap:28px;margin-top:34px}.metric b{display:block;color:var(--gold);font:700 31px/1 Georgia}.metric span{font-size:11px;color:var(--muted)}.primary{margin-top:28px;padding:12px 21px;border-radius:9px;background:var(--gold);color:#13242b;font-weight:700}
    .portrait{width:min(100%,455px);justify-self:end}.portrait svg{display:block;width:100%}.scene-head{display:flex;justify-content:space-between;align-items:end;gap:20px;padding-bottom:16px;margin-bottom:22px;border-bottom:1px solid var(--line)}.scene-head h2{font:700 clamp(31px,4vw,54px)/1.2 var(--serif);margin:6px 0 0}.time{font:italic 21px Georgia;color:var(--gold)}
    .layout{display:grid;grid-template-columns:minmax(0,1.14fr) minmax(310px,.76fr);gap:20px}.story-col,.system-col{display:grid;gap:15px}.choice{padding:18px 20px;border:1px solid #efc98350;border-radius:14px;background:linear-gradient(115deg,#efc98316,#0b222b)}.choice b,.box b{display:block;color:var(--gold);font:600 17px/1.4 var(--serif);margin-bottom:7px}.choice p{margin:0;font:17px/1.8 var(--serif)}.scene{padding:20px 22px;border:1px solid var(--line);border-radius:14px;background:#0a2029c9}.scene p{margin:0 0 14px;font:16px/1.9 var(--serif);color:#e1e9e8}.scene p:last-child{margin:0}.private{padding:18px 20px;border-left:2px solid var(--teal);background:#84d9cc0b}.private b{display:block;color:var(--teal);font-size:11px;letter-spacing:.1em;margin-bottom:6px}.private p{margin:0;font:16px/1.85 var(--serif)}
    .box{padding:18px;border:1px solid var(--line);border-radius:14px;background:#0a2029c9}.box ul{margin:0;padding-left:1.1em;display:grid;gap:10px;color:#c9d7d9}.box li::marker{color:var(--gold)}.others{color:var(--muted);font-size:12px}.others span{display:block;margin-top:5px}.others strong{color:#bfd0d4}.note{color:var(--muted);font-size:12px;margin-top:12px}
    #transport{min-height:72px;border-top:1px solid var(--line);padding:0 clamp(18px,4vw,62px);justify-content:space-between;color:var(--muted)}.nav-btn{min-height:42px;padding:0 12px;display:flex;align-items:center;gap:8px;border-radius:9px}.nav-btn:hover{color:var(--gold);background:#ffffff08}.nav-btn svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.8}.dots{display:flex;gap:6px}.dot{width:7px;height:7px;border-radius:50%;background:#506a73}.dot.on{background:var(--gold);box-shadow:0 0 10px #efc983}.counter{font:italic 14px Georgia;min-width:75px;text-align:right}
    .ending-title{font:700 clamp(40px,5vw,72px)/1.2 var(--serif);color:var(--gold);margin:12px 0 24px}.ending-text{font:20px/2.05 var(--serif);color:#edf2ef}.ending-text p{margin:0 0 20px}.epilogue{margin-top:30px;padding:24px 28px;border-left:2px solid var(--teal);background:#84d9cc0a;font:17px/1.95 var(--serif)}.engine-note{margin-top:20px;color:var(--muted);font-size:12px}.design-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.agent-card{padding:18px 20px;border:1px solid var(--line);border-radius:14px;background:#0a2029d0}.agent-card h3{font:600 20px/1.4 var(--serif);color:var(--gold);margin:0 0 8px}.agent-card p{margin:0;color:#d1dddd}.agent-card .adv{margin-top:9px;color:var(--teal);font-size:13px}.agent-card .adv b{display:inline;color:var(--teal);font:inherit}.fade{animation:reveal .35s ease-out}@keyframes reveal{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
    @media(max-width:900px){.bar{height:auto;min-height:62px;flex-wrap:wrap;padding:11px 15px}#chapters{order:3;width:100%;height:38px}.brand small,#chapters small{display:none}.cover,.layout,.design-grid{grid-template-columns:1fr}.portrait{display:none}.slide{padding:23px 17px}.scene-head{align-items:start;flex-direction:column}.dots{display:none}#transport{padding:10px 15px}}
    @media(prefers-reduced-motion:reduce){*{animation:none!important}}
  </style>
</head>
<body>
  <div id="stage">
    <header class="bar">
      <button class="brand" data-go="0"><svg viewBox="0 0 40 40"><path d="M5 20c8-18 22 18 30 0M5 20c8 18 22-18 30 0M20 4v32" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>织叙 <small>许棠的一夜</small></button>
      <nav id="chapters" aria-label="章节"></nav>
      <div class="tools"><button class="tool" id="play"><svg viewBox="0 0 24 24"><path id="play-icon" d="M7 4l13 8-13 8z"/></svg><span>播放</span></button><button class="tool" id="fullscreen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg><span>全屏</span></button></div>
    </header>
    <main id="screen"></main>
    <footer id="transport"><button class="nav-btn" id="prev"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg><span>上一幕</span></button><div class="dots" id="dots"></div><button class="nav-btn" id="next"><span>下一幕</span><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button><div class="counter" id="counter"></div></footer>
  </div>
  <script>
  const STORY=${embedded};
  const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const nav=[['封面','00'],['分工','01'],...STORY.acts.map(a=>['第'+a.number+'幕',String(a.number+1).padStart(2,'0')]),['尾声','08']];
  const screen=document.querySelector('#screen'),chapters=document.querySelector('#chapters'),dots=document.querySelector('#dots');
  let index=0,timer=null,playing=false;
  chapters.innerHTML=nav.map((x,i)=>'<button class="chapter" data-go="'+i+'"><small>'+x[1]+'</small>'+x[0]+'</button>').join('');
  dots.innerHTML=nav.map((_,i)=>'<button class="dot" data-go="'+i+'" aria-label="第'+i+'幕"></button>').join('');
  function cover(){return '<section class="slide cover fade"><div class="cover-inner"><div class="cover-inner" style="display:grid;grid-template-columns:inherit;gap:inherit"><div><div class="eyebrow">三人六幕实测</div><h1>许棠的一夜</h1><div class="hero-sub">'+esc(STORY.subtitle)+'</div><p>这一页按许棠的经历讲完一局。每幕先写她做了什么、她看到什么，再写其他人同时做了什么，以及系统怎样处理这些行动。</p><div class="metrics"><div class="metric"><b>6</b><span>幕</span></div><div class="metric"><b>3</b><span>人</span></div><div class="metric"><b>'+STORY.metrics.sideQuestsCompleted+'</b><span>完成支线</span></div></div><button class="primary" data-go="2">从第一幕开始</button></div><div class="portrait">'+portrait()+'</div></div></div></section>'}
  function designSlide(){return '<section class="slide fade"><div class="slide-inner"><div class="scene-head"><div><div class="kicker">先看每个人负责什么</div><h2>六个环节，各自只看自己该看的内容</h2></div></div><div class="design-grid">'+STORY.agents.map(a=>'<article class="agent-card"><h3>'+esc(a.name)+'</h3><p>'+esc(a.job)+'</p><p class="adv"><b>这样分工的好处：</b>'+esc(a.value)+'</p></article>').join('')+'</div></div></section>'}
  function actSlide(a){return '<section class="slide fade"><div class="slide-inner"><div class="scene-head"><div><div class="kicker">第 '+a.number+' 幕</div><h2>'+esc(a.title)+'</h2></div><div class="time">'+esc(a.time)+'</div></div><div class="layout"><div class="story-col"><div class="choice"><b>许棠的选择</b><p>'+esc(a.xuAction)+'</p></div><div class="scene"><b style="color:var(--gold);font:600 17px/1.4 var(--serif)">房间里发生的事</b>'+a.publicText.split(/\\n\\s*\\n/).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div><div class="private"><b>只给许棠的结果</b><p>'+esc(a.xuResult)+'</p></div></div><div class="system-col"><div class="box"><b>系统怎样处理</b><ul>'+a.inside.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div><div class="box others"><b>另外两个人</b>'+a.others.map(x=>'<span><strong>'+esc(x.actor)+'</strong>：'+esc(x.text)+'</span>').join('')+'</div></div></div></div></section>'}
  function endingSlide(){const e=STORY.presentationEnding;return '<section class="slide fade"><article class="slide-inner"><div class="kicker">展示版尾声</div><h2 class="ending-title">'+esc(e.title)+'</h2><div class="ending-text">'+e.ending.split(/\\n\\s*\\n/).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div><div class="epilogue">'+e.epilogue.split(/\\n\\s*\\n/).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div><p class="engine-note">规则引擎留下的原始结果是“未决”。这段标题、当夜结局和尾声由 DeepSeek 根据这局真实行动另写，不回写游戏状态。</p></article></section>'}
  function portrait(){return '<svg viewBox="0 0 480 540" aria-hidden="true"><defs><radialGradient id="lamp"><stop stop-color="#ffdfa2"/><stop offset=".35" stop-color="#c89052"/><stop offset="1" stop-color="#102d38"/></radialGradient><linearGradient id="coat" x2="0" y2="1"><stop stop-color="#265560"/><stop offset="1" stop-color="#0a1d27"/></linearGradient></defs><circle cx="270" cy="220" r="190" fill="url(#lamp)" opacity=".3"/><circle cx="270" cy="220" r="132" fill="none" stroke="#f0c982" stroke-width="1.3" stroke-dasharray="2 9" opacity=".6"/><path d="M126 508c9-98 48-158 132-186 82 26 124 86 136 186Z" fill="url(#coat)" stroke="#70bdb7" stroke-width="2"/><path d="M253 321l-32 93 56 52 50-53-34-92" fill="#122f39" stroke="#efc982" stroke-width="2"/><circle cx="264" cy="212" r="69" fill="#d4b18a"/><path d="M194 207c6-73 40-111 91-109 42 2 69 34 67 93-31-30-73-39-123-17-12 5-23 16-35 33Z" fill="#132831"/><path d="M232 217q14-9 27 0M284 216q12-8 23 1M258 246q7 5 14 0" fill="none" stroke="#3b3027" stroke-width="3" stroke-linecap="round"/><path d="M226 182q-22 60 12 103M310 181q19 58-8 101" fill="none" stroke="#132831" stroke-width="16"/><path d="M180 330c38 33 65 78 79 136M359 331c-39 34-69 79-87 135" fill="none" stroke="#83d9cc" stroke-width="3" opacity=".55"/><path d="M87 94l72-48 102 68-70 54Z" fill="#efc982" opacity=".75"/><path d="M59 433l151-27 47 70-156 24Z" fill="#f0dcc0" opacity=".9"/><path d="M108 437l102-18M119 454l104-18M132 473l91-16" stroke="#846d51" stroke-width="4" opacity=".65"/></svg>'}
  function render(){
    if(index===0)screen.innerHTML=cover(); else if(index===1)screen.innerHTML=designSlide(); else if(index<=7)screen.innerHTML=actSlide(STORY.acts[index-2]); else screen.innerHTML=endingSlide();
    document.querySelectorAll('[data-go]').forEach(el=>el.classList.toggle('on',Number(el.dataset.go)===index));
    document.querySelector('#counter').textContent=String(index).padStart(2,'0')+' / 08';
  }
  function go(n){index=(n+nav.length)%nav.length;render()}
  document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)go(Number(b.dataset.go))});
  document.querySelector('#prev').onclick=()=>go(index-1);document.querySelector('#next').onclick=()=>go(index+1);
  window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')go(index-1);if(e.key==='ArrowRight')go(index+1);if(e.key.toLowerCase()==='f')toggleFull()});
  function toggleFull(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.()}
  document.querySelector('#fullscreen').onclick=toggleFull;
  function stop(){if(timer)clearInterval(timer);timer=null;playing=false;document.querySelector('#play span').textContent='播放';document.querySelector('#play-icon').setAttribute('d','M7 4l13 8-13 8z')}
  function start(){if(playing)return stop();playing=true;document.querySelector('#play span').textContent='暂停';document.querySelector('#play-icon').setAttribute('d','M7 4h4v16H7zm6 0h4v16h-4z');timer=setInterval(()=>go(index+1),6200)}
  document.querySelector('#play').onclick=start;render();
  </script>
</body>
</html>`;

writeFileSync(output, html, 'utf8');
console.log(JSON.stringify({ output, bytes: Buffer.byteLength(html), chapters: 9 }));
