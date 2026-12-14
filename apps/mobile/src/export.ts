import { Platform, Share } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import type { Recap } from '@night/shared';

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character] ?? character));

const paragraph = (value: string) => escapeHtml(value)
  .split(/\n{2,}/u)
  .map((part) => `<p>${part.replace(/\n/gu, '<br>')}</p>`)
  .join('');

function html(recap: Recap) {
  const endingTitle = escapeHtml(recap.ending.title);
  const displayTitle = escapeHtml(recap.displayTitle);
  const actionSections = recap.turns.map((turn, index) => {
    const actions = recap.actions[index] ?? [];
    return `<section class="act">
      <p class="kicker">第 ${turn.turn} 轮行动 · ${escapeHtml(turn.scene)}</p>
      <div class="rule"></div>
      ${paragraph(turn.text)}
      <h3>这一轮的公开行动</h3>
      ${actions.length ? actions.map((action) => `<div class="action">
        <strong>${escapeHtml(action.roleName ?? action.userName)}</strong>
        <span>${escapeHtml(action.action)}</span>
      </div>`).join('') : '<p class="muted">这一轮没有留下行动。</p>'}
    </section>`;
  }).join('');
  const personal = recap.turns.map((turn) => {
    const own = [
      turn.ownAction ? `<p><strong>我的行动</strong><br>${escapeHtml(turn.ownAction)}</p>` : '',
      turn.ownResult?.text || turn.ownFeedback?.text
        ? `<p><strong>行动结果</strong><br>${escapeHtml(turn.ownResult?.text ?? turn.ownFeedback?.text ?? '')}</p>` : '',
      ...turn.ownClues.map((clue) => `<p><strong>${escapeHtml(clue.title)}</strong><br>${escapeHtml(clue.text)}</p>`),
    ].filter(Boolean).join('');
    return own ? `<div class="personal"><p class="kicker">第 ${turn.turn} 轮行动 · ${escapeHtml(turn.scene)}</p>${own}</div>` : '';
  }).filter(Boolean).join('');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 18mm 17mm 20mm; }
    * { box-sizing: border-box; }
    body { color:#25251f; background:#f4efe4; font:12.2px/1.78 "Noto Serif CJK SC","Songti SC","STSong",serif; margin:0; }
    .cover { min-height: 238mm; padding:22mm 18mm; background:linear-gradient(150deg,#152219 0%,#21382b 55%,#101712 100%);
      color:#f4efe4; display:flex; flex-direction:column; justify-content:space-between; page-break-after:always; }
    .brand { color:#d9bd86; letter-spacing:8px; font-size:18px; }
    h1 { font-size:32px; font-weight:600; line-height:1.38; margin:0 0 12px; }
    h2 { font-size:21px; margin:0 0 14px; border-bottom:1px solid #a88d63; padding-bottom:8px; }
    h3 { font-size:15px; margin:18px 0 8px; color:#6f4d2e; }
    p { margin:0 0 10px; white-space:normal; }
    .cover h1 { font-size:42px; max-width:130mm; }
    .cover .meta { color:#c7c0b0; font-size:13px; line-height:2; }
    .stamp { width:28mm; height:28mm; border:2px solid #c46752; color:#d68b77; border-radius:4px;
      display:flex; align-items:center; justify-content:center; font-size:21px; letter-spacing:3px; transform:rotate(-5deg); }
    .body { padding: 2mm 2mm 8mm; }
    .act { page-break-inside:avoid; margin:0 0 18px; }
    .kicker { color:#915338; font-size:11px; letter-spacing:1px; text-transform:uppercase; }
    .rule { width:34mm; height:2px; background:#b98d59; margin:4px 0 13px; }
    .action { border-left:3px solid #b9a27e; padding:5px 0 5px 11px; margin:7px 0; page-break-inside:avoid; }
    .action strong { display:block; color:#223328; margin-bottom:2px; }
    .personal { page-break-inside:avoid; border:1px solid #d4c7b0; background:#faf7ef; padding:11px 13px; margin:10px 0; }
    .truth { page-break-before:always; }
    .truth li { margin:5px 0; }
    .muted { color:#766f62; }
    footer { margin-top:18px; padding-top:8px; border-top:1px solid #c9bda8; color:#766f62; font-size:10px; }
  </style></head><body>
    <section class="cover">
      <div><div class="brand">织 叙</div><p style="margin-top:28mm;color:#d9bd86;letter-spacing:2px">个人对局档案</p>
      <h1>${displayTitle}</h1>
      <p class="meta">${new Date().toLocaleDateString('zh-CN')} · ${recap.turns.length} 轮行动<br>结局：${endingTitle}</p></div>
      <div class="stamp">已阅</div>
    </section>
    <main class="body">
      <h2>结局</h2><h1 style="font-size:25px;color:#2a392f">${endingTitle}</h1>${paragraph(recap.ending.text)}
      <h2 style="margin-top:22px">时间轴与全员行动</h2>${actionSections}
      <section class="truth"><h2>这一局的真相</h2>${paragraph(recap.truth.summary)}
        <h3>事件时间线</h3>
        ${recap.truth.timeline.map((item) => `<p><strong>${escapeHtml(item.time)} · ${escapeHtml(item.title)}</strong><br>${escapeHtml(item.text)}</p>`).join('')}
        <h3>已经确认的事实</h3>
        ${recap.truth.facts.map((item) => `<p><strong>${escapeHtml(item.title)}</strong><br>${escapeHtml(item.text)}</p>`).join('')}
        <h3>人物秘密</h3>
        ${recap.truth.secrets.map((item) => `<p><strong>${escapeHtml(item.person)} · ${escapeHtml(item.title)}</strong><br>${escapeHtml(item.text)}</p>`).join('')}
        <h3>结局为何发生</h3>${paragraph(recap.truth.endingReason)}
        <h3>仍然没有答案的事</h3><ul>${recap.truth.unresolved.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </section>
      <section class="truth"><h2>我的档案与行动</h2>
        ${recap.role ? `<div class="personal"><p class="kicker">我的完整档案</p>
          ${paragraph(recap.role.background)}
          <p><strong>你想守住的事</strong><br>${escapeHtml(recap.role.goal)}</p>
          <p><strong>只有你知道</strong><br>${escapeHtml(recap.role.secret)}</p></div>` : ''}
        ${personal || '<p class="muted">这一局没有可回顾的个人行动。</p>'}
        ${recap.epilogue ? `<h3>个人尾声</h3>${paragraph(recap.epilogue)}` : ''}
      </section>
      <footer>织叙 · 本文件只包含当前玩家的私密内容与全员公开行动摘要。</footer>
    </main>
  </body></html>`;
}

export async function exportRecapPdf(recap: Recap) {
  const document = html(recap);
  if (Platform.OS === 'web') {
    await Print.printAsync({ html: document });
    return null;
  }
  const result = await Print.printToFileAsync({ html: document });
  const safeTitle = recap.displayTitle.replace(/[\\/:*?"<>|]/g, '-').slice(0, 48);
  const target = `${FileSystem.cacheDirectory}织叙-${safeTitle}-${Date.now()}.pdf`;
  await FileSystem.copyAsync({ from: result.uri, to: target });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(target, {
      mimeType: 'application/pdf',
      dialogTitle: '分享对局档案',
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Share.share({ message: `对局档案已保存到：${target}`, url: target });
  }
  return target;
}
