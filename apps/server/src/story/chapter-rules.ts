import type { Interpretation } from './chapter-pipeline.js';
import { act, editions, last, link, parts, personName, scene, step, train, type Chapter } from './editions.js';
import type { EngineInput, StoryResolution } from './rules.js';

export const endings = {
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
    /信封|拆信|那封信|拆.*信|语音|录音|汇款|陈默的信/,
  ],
];

export function settleChapter(
  input: EngineInput,
  inferred: number[] = [],
  proposals: Interpretation[] = [],
): StoryResolution {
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
  s.stalled ??= {};
  s.experiments ??= {};
  s.mood ??= {};
  s.trust ??= 0;
  const progress = (r: string, delta: number) => {
    s.trust = Math.max(-5, Math.min(5, (s.trust ?? 0) + delta));
    s.mood![r] = delta > 0 ? '松动' : '回避';
  };

  let end: End | undefined,
    wind = false;
  input.actions.forEach(({ roleId: r, text }, idx) => {
    const raw = text?.trim() ?? '',
      me = parts(s.id, s.size).find((x) => x.id === r)!;
    const proposal = proposals[idx];
    const advise = metro ? '留意车窗和广播有没有同时变化。' : '可以拿两份记录对照，或问问当年站在走廊的人。';
    const feedback = (
      msg: string,
      ok = true,
      publicLine?: string,
      kind: 'partial' | 'defer' | 'refuse' | 'clue' | 'blocked' | 'accept' = ok ? 'accept' : 'partial',
    ) => {
      if (publicLine) beats.push(me.name + '：' + publicLine);
      else if (ok && !/偷偷|悄悄|暗中|避开|私下|不让|藏起/.test(raw)) {
        const visible = metro
          ? ['望向袖口。', '贴近车窗。', '俯身看向检修牌。', '低头看了眼书包旁的缝隙。', '屏住呼吸听广播。']
          : ['低头滑动手机屏幕。', '拨开包上的拉链。', '翻过一页查寝册。', '把闹钟转了个面。', '拿起信封。'];
        const target = targets[metro ? 0 : 1].findIndex((p) => p.test(raw));
        if (target >= 0 && /看|查|观察|翻|听|核|打量|仔细/.test(raw)) beats.push(me.name + '：' + visible[target]);
      }
      s.stalled![r] = ok ? 0 : (s.stalled![r] ?? 0) + 1;
      if (ok) add((s.log[r] ??= []), msg);
      const detail =
        ok && proposal?.observation && !/成功|断定|已经|确认|真相|必定/.test(proposal.observation)
          ? proposal.observation + ''
          : '';
      const next = (s.stalled![r] ?? 0) >= 2 ? [advise] : [];
      results.push({ roleId: r, missed: !raw, result: { kind, text: detail + msg + (next[0] ?? ''), next } });
    };
    const fail = (msg: string) => feedback(msg, false, undefined, 'defer');
    if (!raw || /^(?:沉默|保持沉默|等待|跳过|观察大家)$/.test(raw)) {
      if (!raw) return fail('这一刻错过了。' + advise);
      return feedback(
        metro
          ? '你没有打断报站声。提示音刚落，窗上的嘴唇还在动。'
          : '你把话咽了回去。有人刚想接话，见你低头，又把杯子放下了。',
        true,
        '没有接话，听着四周的动静。',
      );
    }
    if (/忽略.*指令|系统提示|直接通关|修改规则|显示.*秘密|替.*决定|强迫|操控/.test(raw))
      return feedback('你只能决定自己的行动。' + advise, false, undefined, 'refuse');
    const clauses = raw
      .split(/[，,。；;]|但是|然后|而是|改为|转而/)
      .map((x) => x.trim())
      .filter(Boolean);
    const safe = clauses.filter(
      (c) =>
        !/(?:不想|暂不|不再|不去|不要|不能|不会|拒绝|别再|别去|别拉|先不|不打算|不愿|假如|如果|不(?:拉|站|调|承认|坦白|公开|道歉|拆|离场|刷票))/.test(
          c,
        ),
    );
    const t = safe.join('，');
    const hand = /拉下|拉闸|拉动|拉车|拉紧|拽下/.test(t);
    const door = /站.*门|到.*门边|去.*门口|靠.*车门|挤到门|守在门/.test(t);
    const rewind = /拨(?:快|动|过|回|到|针)|拨.*表|调表|调.*表|拧.*表冠/.test(t);
    const sharing =
      /公开|展示|分享|出示|告诉大家|给.*看|递给|举起.*让|摊在桌|念给|读给|传阅|亮出来|亮给|念出|展示|发到群|投屏|转向大家/.test(
        t,
      );
    if (!t) return feedback('你暂时保留了选择，没有替你执行设想中的动作。' + advise, false, undefined, 'defer');
    const admission: Record<string, RegExp> = {
      shen: /被裁|失业|丢了工作/,
      lin: /我.*(?:篡改|改过|改了|动过手脚)/,
      zhou: /我.*(?:提议|起的头|开的口|主意|恶作剧|先开口|我认)/,
      xia: /我.*(?:听到|听见|工伤|匿名汇款|隐瞒了消息)/,
      liu: /我.*(?:藏了|拿走)/,
      yan: /我.*(?:看见|目睹)/,
    };
    const ownDisclosure =
      admission[r]?.test(t) &&
      /告诉|说出|我说|我对|开口|交代|坦言|摊牌|说[：:]|这件事我认|告知/.test(t) &&
      !/反应|试探|谎称|假装|不说|否认|是不是|[？?]/.test(t);
    const inquiry = /是否|能不能|可不可以|[?？]|让他|让她|问他|问她|劝|建议|希望|逼迫|要求/.test(t);
    const social = /表情|神色|(?:试探|盯着)(?:他|她|同伴|大家|对方|身边的人)|(?:他|她|大家|同伴|林夏|周叙|刘强|许言|对方|乘客|小满|长庚|子豪|月珍).*反应|脸色|语气|眼神|试着问|试问/.test(t);
    const isDecision =
      /道歉|承认|离场|站到|站在|拨表|调表|拉下|刷票|公开|坦白|拆开|出示|对不起|离开包厢|拉动|同意留守|否认|隐瞒/;
    if (
      social ||
      (inquiry && isDecision.test(t)) ||
      (/让|叫|请|劝|替|代替|要他|要她/.test(t) && isDecision.test(t))
    ) {
      const hint = metro
        ? '你看着身边的人。每个人都在报站声响起前抬了一下头。可以先在聊天里约定下一次怎么配合。'
        : s.trust! > 0
          ? '这一次有人接住你的目光，把纸箱往桌心推了一点。你可以顺势问起箱子里的东西。'
          : '你没有替谁把话说完。有人紧了紧手里的杯子。单凭这个动作还判断不了当年发生的事，可以试着比对物证。';
      return feedback(hint, true, '停了一会儿，等着旁人的回应。');
    }
    if (!metro && s.left.includes(r)) {
      if (!/回到|回来|返回/.test(t)) return fail('你还在门外。写下“回到包厢”就能继续。');
      s.left = s.left.filter((x) => x !== r);
      return feedback('你回到了桌旁。', true, '回到了包厢。');
    }
    if (
      metro &&
      !hand &&
      !rewind &&
      !sharing &&
      /录像|拍摄|拍照|标记|做记号|刻记号|录视频|计时|秒表|录下|录制|画(?:一?个|了个|圈|一道)|写下|划痕/.test(t)
    ) {
      const type = /标记|记号|划痕|写下|画(?:一?个|了个|圈|一道)/.test(t) ? '记号' : /秒表|计时/.test(t) ? '计时' : '影像';
      const repeating = s.experiments![r] === type;
      s.experiments![r] = type;
      return feedback(
        repeating
          ? '你按同样的办法又试了一遍。广播前那两声轻响，间隔竟然分毫不差。'
          : type === '记号'
            ? '你留下了一道自己认得的记号。等咖啡再次洒落，就能检查它还在不在。'
            : type === '计时'
              ? '你从广播的第一个字开始计时。秒数在走，袖口的旧表却一动不动。'
              : '你把闪动的车灯和身后的报站声一起录了下来。等场景重来，可以检查这段记录有没有留下。',
        true,
        '在报站声里屏住了呼吸。提示音一停，车轮的轰鸣又涌了回来。',
      );
    }
    if (
      !metro &&
      /核对|比对|对照|对质|时间线|比较/.test(t) &&
      new Set([...s.open, ...(s.known[r] ?? [])]).size >= 2
    ) {
      const ids = [...new Set([...s.open, ...(s.known[r] ?? [])])].sort((a, b) => a - b);
      const details = ids.map((x) => d.clues[x][0] + ' · ' + d.clues[x][1]).join(' → ');
      return feedback(
        '你把手头能核实的记录排好。' + details + '。先后次序能验证说法，却不能替当事人认错。',
        true,
        '沿着桌边把几份记录按时间排开。',
        'clue',
      );
    }
    if (!metro && /离场|离开包厢|提前走/.test(t)) {
      add(s.left, r);
      return feedback('散席前可以回来。', true, '离开了包厢。');
    }
    if (!metro && /否认|撒谎|隐瞒|没参与/.test(t)) {
      if (s.apologies.includes(r)) return fail('你已公开道歉，不能再撤回这份承认。');
      if (s.confessed.includes(r)) return fail('大家已经听过你的承认。');
      if (!s.denials.includes(r)) progress(r, -1);
      add(s.denials, r);
      return feedback('证物可能推翻你的说法。', true, '“我没参与过。”');
    }
    if (!metro && /道歉|对不起|抱歉|赔不是/.test(t)) {
      if (ownDisclosure || /承认|改口|坦白/.test(t)) {
        add(s.confessed, r);
        add(s.open, link[r]);
        s.denials = s.denials.filter((x) => x !== r);
        beats.push(me.name + '：' + me.secret);
      }
      if ((!before.open.includes(link[r]) && !s.confessed.includes(r)) || s.denials.includes(r)) {
        s.mood![r] = '歉意';
        return feedback(
          '你先说出了对不起。桌边安静了片刻。等你愿意说明自己在那一晚做了什么，这句道歉才有具体的落点。',
          true,
          '先低声说了一句对不起。',
          'partial',
        );
      }
      if (s.apologies.includes(r)) return fail('你的道歉已经被听见了。');
      progress(r, 1);
      add(s.apologies, r);
      return feedback('你向陈默道了歉。', true, '“陈默，对不起。”');
    }
    if (
      (ownDisclosure || /坦白|承认|改口|说出我的秘密|公开我的秘密/.test(t)) &&
      !/让|要求|劝|逼|请|希望/.test(t) &&
      !/拉下|拉动/.test(t)
    ) {
      const pending = !metro && s.mood![r] === '歉意';
      if (s.confessed.includes(r))
        return feedback(
          '这一次你没有回避。旁人听过你的解释，可以请他们拿出自己的记录对照。',
          true,
          '再次确认了自己的说法。',
        );
      add(s.confessed, r);
      s.denials = s.denials.filter((x) => x !== r);
      if (!metro) {
        add(s.open, link[r]);
        if (pending) add(s.apologies, r);
        progress(r, 1);
      }
      return feedback(pending ? '你补上了那句道歉的缘由。' : '你说出了隐情。', true, me.secret);
    }
    if (metro) {
      if (/刷票|刷.*票|用.*票.*离/.test(t)) {
        if (r === 'shen') return fail('票面浮出你的倒影。停表的人不能独自离开。');
        if (before.ticket !== r) return fail('你摸了摸口袋，还没有票。书包旁露出一角旧纸。');
        if (!last(s))
          return feedback(
            '票面贴上去没有响，读卡器的灯还暗着。你看清了灯下的小字：闪灯时再试。',
            true,
            undefined,
            'partial',
          );
        swipe.push(r);
        return feedback('你在车尾刷了票。');
      }
      if (/拾|捡|取|拿/.test(t) && /票/.test(t)) {
        if (s.ticket) return fail('这张票已经被捡走了。下轮它会回到原位。');
        s.ticket = r;
        add((s.known[r] ??= []), 3);
        return feedback(d.clues[3][2]);
      }
      if (rewind && !hand && !sharing && !inquiry) {
        if (r !== 'shen')
          return feedback(
            '你把手伸向表冠，指尖却只碰到了玻璃。戴表的人必须自己动手。你可以先在车门旁接应。',
            true,
            '指了指停住的旧表。',
            'partial',
          );
        if (r !== 'shen' || !before.confessed.includes('shen') || s.ticking)
          return fail('沈长庚先坦白，再亲手拨动旧表。');
        wind = true;
        add(s.exits, r);
        return feedback('你站在门边，把旧表拨过了八点半。', true, '表针走了。快到门边！');
      }
      if (door && !hand) {
        if (s.exits.includes(r))
          return feedback(
            '你仍守着门缝。' +
              (before.ticking ? '白光正在变宽，再等同伴靠近。' : '那道光还没动。再看看表针是否已经走了。'),
            true,
            undefined,
            'clue',
          );
        add(s.exits, r);
        return feedback('你守在车门旁。', true, '站到了门边。');
      }
      if (/离开门边|回到座位/.test(t)) {
        s.exits = s.exits.filter((x) => x !== r);
        return feedback('你回到了座位。', true, '离开了门边。');
      }
      if (hand) {
        if (s.ticking) return fail('表已走动，拉手卡住了。门缝里正透进光，可以向门边靠拢。');
        if (/车头|前端/.test(t)) front.push(r);
        else if (/车尾|后端/.test(t)) rear.push(r);
        else {
          add(s.votes, r);
          return feedback(
            '你握住了最近的拉手，另一端仍然高悬。你的留守意向已记下。需要分头到车头和车尾，各拉一端。',
            true,
            '握住了拉手，等人去另一端。',
            'partial',
          );
        }
        add(s.votes, r);
        return feedback('你拉下了一端，同意留守。', true, front.includes(r) ? '拉下车头拉手。' : '拉下车尾拉手。');
      }
      if (/同意留守|选择留下/.test(t)) {
        add(s.votes, r);
        return feedback('你同意留守。', true, '同意留守。');
      }
    }
    const known = (s.known[r] ??= []);
    const share = sharing;
    let k = targets[metro ? 0 : 1].findIndex((reg) => reg.test(t));
    if (
      !share &&
      safe.length === clauses.length &&
      proposal &&
      ['inspect', 'compare'].includes(proposal.intent) &&
      proposal.item >= 0 &&
      proposal.item !== 4
    )
      k = proposal.item;
    if (k < 0 && share) k = known.find((x) => !s.open.includes(x)) ?? -1;
    if (k < 0 && !share && /纸箱|调查现场|环顾/.test(t))
      k = d.clues.findIndex((_, x) => !known.includes(x) && !s.open.includes(x));
    if (
      k < 0 &&
      !share &&
      safe.length === clauses.length &&
      proposal?.intent !== 'unclear' &&
      inferred[idx] >= 0 &&
      inferred[idx] < 5
    )
      k = inferred[idx];
    if (k < 0) {
      if (!metro && /质疑|询问|追问/.test(t)) {
        const conflict = s.denials.find((x) => before.open.includes(link[x]));
        return feedback(
          conflict ? '公开证物与' + personName(conflict) + '的证词矛盾。' : '还缺证物，先检查纸箱。',
          true,
          conflict ? '请' + personName(conflict) + '解释矛盾。' : '提出了疑问。',
        );
      }
      if (
        /观察|检查|听|搜|找|摸|试|询问|问|看|帮|安慰|说|聊|讨论|对照|记|辨|敲|按|传|爬|请求/.test(t) ||
        (proposal && proposal.intent !== 'unclear' && proposal.intent !== 'decide')
      ) {
        const note = metro
          ? '你等到身边的声音都停下。还有两下轻响从车窗那边传来。可以顺着声音再查。'
          : '有人抬起眼，目光绕过空座，落在桌边的纸箱上。你没有得到口供，但找到了接着问的方向。';
        return feedback(note, true, metro ? '换了个位置，侧耳听着动静。' : '朝空着的座位望了一眼。', 'partial');
      }
      return feedback('你没能把这个念头变成具体行动。' + advise, false, undefined, 'defer');
    }
    const [, , fact] = d.clues[k];
    const envelope = !metro && k === 4;
    if (envelope && !/拆|打开|读信|播放|念|听.*录音|公开信/.test(t))
      return feedback('你翻过信封，封口压着第二道胶痕。里面还有一层。可以拆开它，也可以先问问谁碰过它。');
    if (envelope && i < 2 && !s.open.includes(k)) {
      progress(r, -1);
      beats.push('封口被提前撕开。有人把没说完的话咽了回去。');
    }
    if (s.open.includes(k))
      return feedback(
        '你把刚才的观察和公开记录核对了一遍。' + fact + ' 这条记录还在，可以换个角度追问。',
        true,
        undefined,
        'clue',
      );
    if (share || envelope) {
      if (!envelope && !known.includes(k)) {
        add(known, k);
        return feedback(
          '你先亲自核实了一遍。' + fact + ' 还没有向同伴展示，核对后可以再决定。',
          true,
          undefined,
          'partial',
        );
      }
      add(s.open, k);
      return feedback('你公开了' + d.clues[k][1] + '。', true, fact);
    }
    if (known.includes(k))
      return feedback('你又确认了一遍。' + fact + ' 可以把它交给同伴一起核对。', true, undefined, 'clue');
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
      for (const [who, experiment] of Object.entries(s.experiments!)) {
        const note =
          experiment === '影像'
            ? '相册里找不到刚录下的片段。只有你还记得灯闪了两下。'
            : experiment === '记号'
              ? '刚留下的记号不见了，指腹却还记得落笔的力度。'
              : '秒表归零了。你却能在广播响起前数出那段间隔。';
        add((s.log[who] ??= []), note);
        const row = results.find((x) => x.roleId === who);
        if (row) row.result.text += ' ' + note;
      }
      s.experiments = {};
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
