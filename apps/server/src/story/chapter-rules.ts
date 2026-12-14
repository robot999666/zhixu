import { act, editions, last, link, parts, personName, scene, step, train, type Chapter } from './editions.js';
import type { EngineInput, StoryResolution } from './rules.js';

const endings = {
  A: [
    '下一站，江心路',
    '08:30。表针走过那道刻痕，站在门前的人一起跨上站台。鞋上的咖啡还热，手机里积压的消息一齐响起。',
  ],
  B: ['再借十分钟', '两端的拉手同时落下。多数人选择留下。孩子终于画完了圆，没人再报站。'],
  C: ['单程票', '检票声只响了一次。一个人走进八点三十一分，其他人隔着玻璃，看见那杯咖啡又一次倒下。'],
  D: ['早安，又见面了', '无人完成出口条件。08:29:59，隧道里短暂地亮了一下。“下一站，江心路。”'],
  E: ['隔着一扇门', '旧表重新走动，只有门边的人跨了出去。隔着玻璃，他们看见另一侧的自己还坐在原位。'],
  E1: ['迟到的道歉', '录音播到最后，终于有人接着那句“我愿意听”开了口。第二天，陈默发来一张早餐摊的定位。'],
  E2: ['半真半假', '合照背面多了几行小字，仍有空白。有人把纸箱搬回家，说下次再接着聊。'],
  E3: ['真相与谎言', '五件事一件不差，肯道歉的人却太少。服务员收走了空椅前那副没拆的筷子。'],
  E4: ['新的替罪羊', '大家记住了拿袋子和调闹钟的人。谁起的头，谁又看着一切发生，没人再问。'],
  E5: ['那又怎样', '陈默说出了他的选择，却没等来足够的回应。录音结束后，剩下的只是空调声。'],
  E6: ['罗生门', '能确认的往事不足三件。走出包厢，每个人都带走了自己那一版故事。'],
  E7: ['空出的座位', '一个人提前离席，最后那句话没有说完。有人把没送出去的道歉写在了餐巾纸上。'],
  E8: ['不欢而散', '至少半桌人已经走了。聚会群里最后一条消息，是一张平摊账单。'],
};
type End = keyof typeof endings;
export function reunionEnd(s: Chapter): End {
  const f = s.open,
    n = f.length,
    a = s.apologies.length,
    need = Math.min(3, s.size);
  if (s.left.length >= Math.max(2, Math.ceil(s.size / 2))) return 'E8';
  if (s.left.length) return 'E7';
  if (n < 3) return 'E6';
  if (n === 5 && a <= 1) return 'E3';
  if (n >= 4 && a >= need && f.includes(4)) return 'E1';
  if (f.includes(1) && f.includes(3) && !f.includes(0) && !f.includes(2)) return 'E4';
  if (f.includes(4) && a < need) return 'E5';
  return 'E2';
}

export function epilogue(s: Chapter, r: string) {
  const after: Record<string, string> = {
    shen: '你重新拨通妻子的电话，决定从那份工作说起。',
    lin: '你打开那张表格，把原始数字填回去。',
    xu: '你在给爸爸的消息里写下自己真正想去的地方。',
    zhao: '你摸了摸保温桶，想起还有人愿意陪你去医院。',
    zhou: '你把合照发回小群，没有裁掉自己的名字。',
    xia: '你在汇款附言里第一次写下了姓名。',
    liu: '你终于把那只袋子从健身包里取出来。',
    yan: '你翻回那一页，划去了“一切正常”。',
  };
  const result = train(s)
    ? s.exits.includes(r)
      ? '你走出了车厢。'
      : '车窗外还是隧道。'
    : s.left.includes(r)
      ? '你没有等到散席。'
      : s.apologies.includes(r)
        ? '你的道歉留在了录音里。'
        : '你欠的那句话还没说出口。';
  return (
    result +
    (s.confessed.includes(r) || s.apologies.includes(r) ? after[r] : '你把想说的话写了又删。') +
    '\n' +
    (s.log[r]?.join(' · ') || '这一次，你选择了旁观。')
  );
}
function add<T>(array: T[], value: T) {
  if (!array.includes(value)) array.push(value);
}
const targets = [
  [
    /手表|怀表|旧表|袖口|表针/,
    /窗|咖啡|孩子|乘客|倒影/,
    /检修|标志|装置|拉手/,
    /车票|旧票|书包|票根/,
    /广播|录音|耳机/,
  ],
  [
    /群聊|截图|提议|手机/,
    /文件袋|健身包|准考证|暗袋/,
    /查寝|目击|走廊|电话/,
    /闹钟|赵磊|时差/,
    /信封|拆信|语音|汇款|陈默的信/,
  ],
];

export function settleChapter(input: EngineInput, inferred: number[] = []): StoryResolution {
  const state = structuredClone(input.state),
    s = state.chapter!,
    d = editions[s.id],
    metro = train(s),
    i = act(s);
  const beats: string[] = [],
    results: NonNullable<StoryResolution['actionResults']> = [];
  const front: string[] = [],
    rear: string[] = [],
    swipe: string[] = [];
  const before = structuredClone(s);
  let end: End | undefined,
    wind = false;
  input.actions.forEach(({ roleId: r, text }, idx) => {
    const t = text?.trim() ?? '',
      me = parts(s.id, s.size).find((x) => x.id === r)!;
    const feedback = (msg: string, ok = true, publicLine?: string) => {
      if (publicLine) beats.push(me.name + '：' + publicLine);
      if (ok) add((s.log[r] ??= []), msg);
      results.push({ roleId: r, missed: !t, result: { kind: ok ? 'accept' : 'blocked', text: msg } });
    };
    const fail = (msg: string) => feedback(msg, false);
    if (!t || /^(?:沉默|保持沉默|等待|跳过|观察大家)$/.test(t))
      return fail('你没有表态。可以看看档案里的目标，或向同伴提问。');
    if (!metro && s.left.includes(r)) {
      if (!/回到|回来|返回/.test(t)) return fail('你还在门外。写下“回到包厢”就能继续。');
      s.left = s.left.filter((x) => x !== r);
      return feedback('你回到了桌旁。', true, '回到了包厢。');
    }
    if (
      /^(?:不|没|别|拒绝)|不想|不会|拒绝|不要|别|不去|不再|不拉|不站|不调|不承认|不公开|不道歉|假如|如果|是否|[?？]/.test(
        t,
      )
    )
      return fail('你的疑虑没有改变现场。要和同伴讨论，请发到房间聊天。');
    if (/让|劝|请他|要求|逼迫|希望|建议/.test(t) && /承认|坦白|道歉|离场|站到|站在|拨表|调表|拉下|刷票/.test(t))
      return fail('你不能替别人做决定。可以先在聊天里商量。');
    if (!metro && /离场|离开包厢|提前走/.test(t)) {
      add(s.left, r);
      return feedback('散席前可以回来。', true, '离开了包厢。');
    }
    if (!metro && /否认|撒谎|隐瞒|没参与/.test(t)) {
      if (s.apologies.includes(r)) return fail('你已公开道歉，不能再撤回这份承认。');
      if (s.confessed.includes(r)) return fail('大家已经听过你的承认。');
      add(s.denials, r);
      return feedback('证物可能推翻你的说法。', true, '“我没参与过。”');
    }
    if (!metro && /道歉|对不起|抱歉/.test(t)) {
      if (i < 3) return fail('先把往事拼起来，散席前还有一次正式表态。');
      if (!before.open.includes(link[r]) || s.denials.includes(r)) return fail('先改口承认自己的那一环，再道歉。');
      if (s.apologies.includes(r)) return fail('你的道歉已经被听见了。');
      add(s.apologies, r);
      return feedback('你向陈默道了歉。', true, '“陈默，对不起。”');
    }
    if (/坦白|承认|改口|说出我的秘密|公开我的秘密/.test(t) && !/让|要求|劝|逼|请|希望/.test(t)) {
      if (metro && !i) return fail('你还不知道谁也记得这一幕。先确认异常。');
      if (s.confessed.includes(r)) return fail('大家已经知道了。下一步试着核对证物。');
      add(s.confessed, r);
      s.denials = s.denials.filter((x) => x !== r);
      if (!metro) add(s.open, link[r]);
      return feedback('你说出了隐情。', true, me.secret);
    }
    if (metro) {
      if (/刷票|刷.*票|用.*票.*离/.test(t)) {
        if (r === 'shen') return fail('票面浮出你的倒影。停表的人不能独自离开。');
        if (!i || !last(s) || before.ticket !== r) return fail('第二轮起，先拾票，再等 08:28 闪灯时刷票。');
        swipe.push(r);
        return feedback('你在车尾刷了票。');
      }
      if (/拾|捡|取|拿/.test(t) && /票/.test(t)) {
        if (s.ticket) return fail('这张票已经被捡走了。下轮它会回到原位。');
        s.ticket = r;
        add((s.known[r] ??= []), 3);
        return feedback(d.clues[3][2]);
      }
      if (/拨|调表|调.*表/.test(t)) {
        if (r !== 'shen' || !before.confessed.includes('shen') || !i || s.ticking)
          return fail('第二轮起，沈长庚先坦白，再亲手拨动旧表。');
        wind = true;
        add(s.exits, r);
        return feedback('你站在门边，把旧表拨过了八点半。', true, '表针走了。快到门边！');
      }
      if (/站.*门|到.*门边|去.*门口/.test(t)) {
        if (s.exits.includes(r)) return fail('你已经在门边。若要改变位置，可以写“离开门边”。');
        add(s.exits, r);
        return feedback('你守在车门旁。', true, '站到了门边。');
      }
      if (/离开门边|回到座位/.test(t)) {
        s.exits = s.exits.filter((x) => x !== r);
        return feedback('你回到了座位。', true, '离开了门边。');
      }
      if (/拉下|拉闸|拉动|拉车|拉紧/.test(t)) {
        if (s.ticking || !i) return fail('只有第二轮起、表针仍停着时，拉手才有效。');
        if (/车头|前端/.test(t)) front.push(r);
        else if (/车尾|后端/.test(t)) rear.push(r);
        else return fail('请选择车头或车尾，约另一人同时拉下另一端。');
        add(s.votes, r);
        return feedback('你拉下了一端，同意留守。', true, front.includes(r) ? '拉下车头拉手。' : '拉下车尾拉手。');
      }
      if (/同意留守|选择留下/.test(t)) {
        add(s.votes, r);
        return feedback('你同意留守。', true, '同意留守。');
      }
    }
    const known = s.known[r] ?? [];
    const share = /公开|展示|分享|出示|告诉大家/.test(t);
    let k = targets[metro ? 0 : 1].findIndex((reg) => reg.test(t));
    if (k < 0 && share) k = known.find((x) => !s.open.includes(x)) ?? -1;
    if (k < 0 && !share && /纸箱|调查现场|环顾/.test(t))
      k = d.clues.findIndex((_, x) => !known.includes(x) && !s.open.includes(x));
    if (k < 0 && !share && inferred[idx] >= 0 && inferred[idx] < 5) k = inferred[idx];
    if (k < 0) {
      if (!metro && /质疑|询问|追问/.test(t)) {
        const conflict = s.denials.find((x) => before.open.includes(link[x]));
        return feedback(
          conflict ? '公开证物与' + personName(conflict) + '的证词矛盾。' : '还缺证物，先检查纸箱。',
          true,
          conflict ? '请' + personName(conflict) + '解释矛盾。' : '提出了疑问。',
        );
      }
      return fail(
        metro
          ? '没有出现新的变化。试着观察车窗、检修牌或袖口。'
          : '还没有找到能核实的东西。试试翻查纸箱，或承认自己的责任。',
      );
    }
    const [, , fact] = d.clues[k];
    const envelope = !metro && k === 4;
    if (envelope && i < 2) return fail('信上写着“等大家说完再拆”。第三幕可以打开它。');
    if (s.open.includes(k)) return fail('这件事已经记在公开档案里了。试试别的方向。');
    if (share || envelope) {
      if (!envelope && !known.includes(k)) return fail('你还没有查证这件事。先调查，再决定是否公开。');
      add(s.open, k);
      return feedback('你公开了' + d.clues[k][1] + '。', true, fact);
    }
    if (known.includes(k)) return fail('你已经查过了。可以公开这条线索。');
    add((s.known[r] ??= []), k);
    return feedback(fact);
  });
  if (metro) {
    if (wind) s.ticking = true;
    if ((front.length || rear.length) && !swipe.length) {
      if (s.ticking) beats.push('表针已经走动，拉手失效。');
      else if (!front.length || !rear.length)
        beats.push('只有一端回应。下次要约好在同一次行动里分别拉下前后两端。');
      else if (s.votes.length <= s.size / 2) beats.push('两端同时落下，却还少一票。其他人可以写“同意留守”。');
    }
    if (swipe.length) {
      end = 'C';
      s.exits = swipe;
      beats.push(personName(swipe[0]) + '独自走出了车厢。');
    } else if (!s.ticking && front.length && rear.length && s.votes.length > s.size / 2) end = 'B';
    else if (s.ticking && s.exits.length === s.size) end = 'A';
    else if (last(s) && s.ticking) end = 'E';
    else if (last(s) && i === 3) end = 'D';
    if (end === 'B' || end === 'D') s.exits = [];
    if (!end && last(s)) {
      beats.push('08:29:59。灯灭了。再睁眼时，咖啡又一次洒下来。物品归位，你还记得刚才的一切。');
      s.ticket = null;
      s.votes = [];
      s.exits = [];
    } else if (!end)
      beats.push(
        step(s) === 0
          ? '08:26。车窗里，你们的倒影比本人慢了一拍。'
          : '08:28。顶灯连闪两下，车尾的门缝透进一线白光。',
      );
  } else if (i === 3 && last(s)) end = reunionEnd(s);
  if (!end) {
    if (!metro && !beats.length)
      beats.push(
        [
          [
            '周叙把合照传了一圈。有人用拇指盖住了自己的脸。',
            '“我们当时说好，第二天就还的。”空座旁的手机突然亮了。',
            '纸箱底下有东西碰了一声。',
            '墙上的钟响了。',
          ],
          [
            '旧手机接上了电，群聊头像一个个跳出来。',
            '大刘留下的健身包靠着椅脚。暗袋里有什么硬东西。',
            '查寝册里夹着一张电话便签。',
            '有人问：“那天的表，准吗？”',
          ],
          [
            '信封里似乎还套着一层。',
            '一笔笔匿名汇款，是谁在替那天补上缺口？',
            '有人试着在餐巾纸上写下五件事。',
            '服务员来问，还要添茶吗？',
          ],
          [
            '空椅子前的碗筷终于有人碰了一下。',
            '谁也没有去拿外套。',
            '最后一壶茶见底了。再有一次开口的机会。',
            '门外响起收桌的声音。',
          ],
        ][i][step(s)],
      );
    s.turn++;
    if (!step(s)) beats.push('第' + (act(s) + 1) + '幕 · ' + d.acts[act(s)] + '\n' + d.goals[act(s)]);
  }
  const reason = metro
    ? '走出车厢：' + (s.exits.map(personName).join('、') || '无人') + '。'
    : '确认 ' + s.open.length + '/5 件往事，道歉 ' + s.apologies.length + ' 人，离席 ' + s.left.length + ' 人。';
  const ending = end
    ? { id: end, title: endings[end][0], description: reason, text: endings[end][1] + '\n\n' + reason }
    : null;
  return {
    state,
    scene: scene(before),
    publicText: beats.join('\n\n') || '茶水渐凉。有人低头翻着旧物，还没有人开口。',
    privateClues: [],
    actionResults: results,
    ending,
    reveals: end ? d.clues.map(([, title, text], i) => ({ id: String(i), title, text })) : [],
    mode: 'mock',
    usage: null,
    downgradeReason: null,
  };
}
