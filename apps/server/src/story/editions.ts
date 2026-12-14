import type { V3NarrativeView, TruthView, Outcome } from '@night/shared';

export const editions = {
  'line-two': {
    title: '循环的早高峰 2 号线',
    genre: '都市怪谈 · 入门',
    duration: '30–40 分钟',
    description:
      '下一站还有一分钟。你第三次听见这句话时，身旁的人又打翻了同一杯咖啡。试出规则，决定和谁一起抵达。',
    opening:
      '08:20，跨江隧道。咖啡溅到你的鞋上，一个孩子在窗上画了半个圆。广播响起：“下一站，江心路。”\n\n车窗里，孩子的手又回到了起点。你身边只有几个人抬起了头。你也有一件不想在八点半面对的事。',
    acts: ['迟迟不到的站', '试一次，再试一次', '谁让时间停下', '最后一个早晨'],
    goals: [
      '找出哪件东西比车厢快了几分钟。',
      '比较重置前后的变化。把发现告诉同伴。',
      '有人愿意说出自己在逃避什么吗？商量要去的地方。',
      '最后一次。先准备，再选择出口。留守需要两端配合。',
    ],
    place: '跨江隧道 · 4 号车厢',
    cast: [
      [
        'shen',
        '沈长庚',
        '总在看表的上班族',
        '今天是你最后一次假装去上班。',
        '你被裁了。八点半妻子要来公司送药。你把快了十分钟的旧表藏进袖口。',
        '查清表为什么停下。要不要亲手让它继续走？',
      ],
      [
        'lin',
        '林小满',
        '抱紧电脑的分析师',
        '手机里的发送进度停在 99%。',
        '报告里有一列被你改过的数字。八点半，原始数据会自动发给客户。',
        '听清异常广播，决定让谁知道车尾的秘密。',
      ],
      [
        'xu',
        '许子豪',
        '背着书包的少年',
        '你坐过了学校，手心里捏着一张纸。',
        '你逃课了。八点半父亲会在校门口等你。你看见过一张日期不对的票。',
        '确认车尾的票能带走几个人。',
      ],
      [
        'zhao',
        '赵月珍',
        '拎着保温桶的阿姨',
        '你认得老式机械表上发条的声音。',
        '八点半要去拿复查报告。你害怕医生叫到自己的名字。',
        '检查车头与车尾的联动标志，替大家留一条路。',
      ],
    ],
    clues: [
      ['08:19', '旧表', '沈长庚的旧表快了十分钟。进隧道时，它停在 08:29。拨过八点半前，得先让他面对那通电话。'],
      ['08:20', '车窗', '孩子的圆每次都少最后一笔。记忆留下，车厢和手里的东西却回到原处。'],
      [
        '08:26',
        '检修牌',
        '表还没走时，两个人在同一轮行动分别拉下前后拉手，过半人同意就能留下。拉手的人也算同意。',
      ],
      ['08:28', '旧票', '书包旁夹着一张 08:31 的单程票。先拾票，闪灯时去车尾刷票，只能送走一人，停表的人除外。'],
      [
        '08:29',
        '广播',
        '倒放录音里有人说：“我愿意明天再来。”说出逃避的事，沈长庚就能调表。调表的人站在门边，站在门边的乘客才能出去。',
      ],
    ],
    guests: [['周予安', '耳机里留下一段倒放录音的乘客']],
    truth: '旧表停下的瞬间，几个人共同的退意把十分钟折成了一个圈。只有记忆能跨过重置。',
  },
  reunion: {
    title: '同学会',
    genre: '情感悬疑 · 进阶',
    duration: '40–50 分钟',
    description: '十年后，有人给聚会寄来一只信封。高考前夜，你们各自做了一件“小事”。今晚，你愿意讲出哪一部分？',
    opening:
      '2016 年高考前夜，陈默的文件袋不见了。第二天，他没走进考场。\n\n十年后，包厢里多摆了一套餐具。空椅上放着旧纸箱和一封写给全班的信。周叙把合照翻过来，背面只有一句话：“那天晚上，你最后见到我是什么时候？”',
    place: '老街饭店 · 三班包厢',
    acts: ['空着的位置', '对不上的证词', '那晚的五件事', '散席以前'],
    goals: [
      '先讲自己的版本。可以承认、否认，或留一手。',
      '查证后再公开。问问同伴，谁还记得那一晚？',
      '拆信，拼出五件往事。公开证物能推翻先前的否认。',
      '最后表态。公开自己的那一环后才能道歉，推翻旧说法要先改口。',
    ],
    cast: [
      [
        'zhou',
        '周叙',
        '组织聚会的班长',
        '你把合照背面那行字读了两遍。',
        '“藏起来，吓他一下。”是你先在小群里开的口。你还留着那张截图。',
        '决定要不要承认是谁起的头。',
      ],
      [
        'xia',
        '林夏',
        '总给空座添茶的同桌',
        '你记得办公室里那部红色电话。',
        '你听到了陈默父亲工伤的消息，却没有告诉任何人。这十年你一直匿名汇款。',
        '查清陈默在电话后说了什么，决定是否承认沉默。',
      ],
      [
        'liu',
        '刘强',
        '带着旧健身包的大刘',
        '你一直没敢拉开包的暗袋。',
        '你拿走了文件袋，本想第二天还他，却再也没找到机会。',
        '找回文件袋，决定要不要替提议者保密。',
      ],
      [
        'yan',
        '许言',
        '保管查寝册的宿舍长',
        '你记得那晚走廊的灯坏了一盏。',
        '你亲眼看见大刘拿走袋子。你在查寝册上写了“一切正常”。',
        '核对当晚的记录。你会替谁作证？',
      ],
    ],
    guests: [
      ['陈默', '寄来信封的缺席同学'],
      ['赵磊', '在旧群聊里留下最后一条消息的人'],
    ],
    clues: [
      ['6 月 6 日 21:40', '群聊', '周叙提议藏起准考证。那句“开玩笑的”发出时，已经有人动身了。'],
      ['22:20', '文件袋', '大刘包的暗袋里，文件袋还压着看台的草屑。他当晚真的拿走了它。'],
      ['当晚', '查寝册', '许言看见却没有说。林夏听到办公室的电话，也选择了沉默。'],
      ['23:20', '闹钟', '赵磊的聊天记录写着“往回拨了两小时”。表上六点半，实际已经八点半。'],
      [
        '6 月 7 日早晨',
        '信封',
        '陈默的录音：“爸受伤了，我想先打工。我拒绝了老师开证明的提议。你们欠我的话，我愿意听。”后来，匿名汇款和赔偿让他得以复读。',
      ],
    ],
    truth: '陈默没进考场，既有那场玩笑的后果，也有他自己做的决定。十年里没人问过他，为什么不肯补救。',
  },
} as const;
export type Edition = keyof typeof editions;
export function isEdition(id: string): id is Edition {
  return Object.hasOwn(editions, id);
}
export const parts = (id: Edition, n: number) =>
  editions[id].cast
    .slice(0, n)
    .map(([id, name, description, background, secret, goal]) => ({
      id,
      name,
      description,
      background,
      secret,
      goal,
    }));
export const personName = (id: string | null) =>
  Object.values(editions)
    .flatMap((x) => [...x.cast])
    .find((r) => r[0] === id)?.[1];
export interface Chapter {
  id: Edition;
  size: number;
  turn: number;
  open: number[];
  known: Record<string, number[]>;
  denials: string[];
  confessed: string[];
  apologies: string[];
  left: string[];
  ticket: string | null;
  ticking: boolean;
  exits: string[];
  votes: string[];
  log: Record<string, string[]>;
  experiments?: Record<string,string>;
  mood?: Record<string,string>;
  stalled?: Record<string,number>;
  trust?: number;
}
export function chapter(id: Edition, size: number): Chapter {
  return {
    id,
    size,
    turn: 1,
    open: [],
    known: {},
    denials: [],
    confessed: [],
    apologies: [],
    left: [],
    ticket: null,
    ticking: false,
    exits: [],
    votes: [],
    log: {}, experiments:{}, mood:{}, stalled:{}, trust:0,
  };
}
export const train = (s: Chapter) => s.id === 'line-two';
export const steps = (s: Chapter) => (train(s) ? 3 : 4);
export const act = (s: Chapter) => Math.floor((s.turn - 1) / steps(s));
export const step = (s: Chapter) => (s.turn - 1) % steps(s);
export const last = (s: Chapter) => step(s) === steps(s) - 1;
export const link: Record<string, number> = { zhou: 0, xia: 2, liu: 1, yan: 2 };
export function scene(s: Chapter): import('./midnight-archive.js').StoryScene {
  const d = editions[s.id],
    i = act(s);
  return {
    id: s.id,
    title: d.acts[i] + ' · ' + (step(s) + 1) + '/' + steps(s),
    description: s.turn === 1 ? d.opening : d.goals[i],
  };
}
export function suggestions(s: Chapter, r: string) {
  const candidates = choices(s, r);
  const extra = train(s) ? ['看向车窗', '倒放广播', '观察旧表'] : ['核对查寝册', '翻查群聊', '检查闹钟'];
  return [...new Set([...candidates, ...extra])].slice(0, 3);
}
function choices(s: Chapter, r: string) {
  const known = s.known[r] ?? [],
    missing = known.find((i) => !s.open.includes(i));
  const share = missing === undefined ? null : '公开' + editions[s.id].clues[missing][1];
  if (train(s)) {
    const pick = ['观察旧表', '看向车窗', '查看检修牌', '拾起旧票', '倒放广播'];
    const start = ['shen', 'lin', 'xu', 'zhao'].indexOf(r);
    const remaining = [[0, 4, 3, 2][start], 1, 4, 0, 2, 3].filter(
      (k) => !known.includes(k) && !s.open.includes(k),
    );
    const inspect = pick[remaining[0]] ?? '坦白自己的秘密';
    if (!act(s)) return [share ?? inspect, pick[remaining[1]] ?? '倒放广播', pick[remaining[2]] ?? '查看检修牌'];
    const ready = s.confessed.includes('shen');
    if (act(s) === 1 && !last(s))
      return [share ?? inspect, r === 'shen' ? '坦白自己的秘密' : '拾起旧票', pick[remaining[1]] ?? '查看检修牌'];
    const move =
      r === 'shen'
        ? !ready
          ? '坦白自己的秘密'
          : s.ticking
            ? '站在门边'
            : '拨动旧表过八点半'
        : s.ticket === r && last(s)
          ? '在车尾刷票'
          : '站在门边';
    return [
      move,
      share ??
        (r !== 'shen' && !s.ticket && !last(s)
          ? '拾起旧票'
          : !s.confessed.includes(r)
            ? '坦白自己的秘密'
            : inspect),
      s.ticking ? '看向车窗' : start % 2 ? '拉下车尾拉手' : '拉下车头拉手',
    ];
  }
  const investigate = ['翻查群聊', '寻找文件袋', '核对查寝册', '检查闹钟', '拆开信封'];
  const pool = [link[r], 0, 1, 2, 3, 4].filter(
    (i) => !s.open.includes(i) && !known.includes(i) && (i !== 4 || act(s) >= 2),
  );
  const check = investigate[pool[0]] ?? '质疑先前的证词';
  if (s.left.includes(r)) return ['回到包厢', '保持沉默', '离场'];
  const own = s.confessed.includes(r) ? '质疑先前的证词' : '承认我的责任';
  if (act(s) === 3)
    return [
      s.denials.includes(r) || !s.open.includes(link[r])
        ? '改口承认'
        : s.apologies.includes(r)
          ? '保持沉默'
          : '向陈默道歉',
      share ?? (!s.open.includes(4) ? '拆开信封' : check),
      '离场',
    ];
  if (!act(s) && !step(s)) return [own, '否认我参与过', check];
  return [share ?? check, act(s) >= 2 && !s.open.includes(4) ? '拆开信封' : (investigate[pool[1]] ?? own), own];
}
export function chapterView(
  s: Chapter,
  r: string,
  players: { id: string; name: string; roleId: string | null; submitted: boolean }[],
): V3NarrativeView {
  const d = editions[s.id],
    roles = parts(s.id, s.size),
    me = roles.find((x) => x.id === r)!;
  const names = (ids: string[]) => ids.map(personName).join('、') || '暂无';
  const known = [...new Set([...s.open, ...(s.known[r] ?? [])])];
  const time = train(s)
    ? ['08:20', '08:26', '08:28 · 闪灯'][step(s)]
    : ['18:30', '19:10', '20:00', '21:00'][act(s)];
  const progress = train(s)
    ? '循环 ' +
      (act(s) + 1) +
      ' · ' +
      (s.ticking ? '表已走动' : '表针静止') +
      ' · 门边：' +
      names(s.exits) +
      ' · 已验证：' +
      (s.open.map((k) => d.clues[k][1]).join('、') || '暂无')
    : '已拼出 ' +
      s.open.length +
      '/5（' +
      (s.open.map((k) => d.clues[k][1]).join('、') || '等待证物') +
      '） · 证词冲突：' +
      names(s.denials.filter((id) => s.open.includes(link[id])));
  const hint = train(s)
    ? [
        '留意袖口和车窗里的倒影。',
        '检修牌、广播和书包旁的旧票各有用处。',
        '说出秘密，再调表。也可以约好同时拉下两端拉手。',
        '调表和双拉互斥。非持表者可先拾票，再在闪灯时刷票。',
      ]
    : [
        '看看旧纸箱。调查只对自己可见，公开后才能拼图。',
        '试着查群聊、文件袋、查寝册和闹钟。缺席者留下了记录。',
        '拆开信封。被证伪的人可以改口承认。',
        '至少拼出四件事并拆信，至少 ' + Math.min(3, s.size) + ' 人道歉才有机会和解。',
      ];
  return {
    act: act(s) + 1,
    maxActs: 4,
    timeLabel: time,
    locationId: s.id,
    locationName: d.place,
    storyBackground: d.opening,
    opening: d.opening,
    cast: [
      ...d.cast.map(([, name, blurb]) => ({ name, blurb })),
      ...d.guests.map(([name, blurb]) => ({ name, blurb })),
    ],
    objects: d.clues.map(([, name]) => ({ name, note: '可以调查，发现后可以选择公开。' })),
    role: {
      background: me.background,
      secret: me.secret,
      goal: me.goal,
      specialty: me.description,
      relationships: roles
        .filter((x) => x.id !== r)
        .map((x) => ({
          name: x.name,
          revealed: s.confessed.includes(x.id),
          text: s.confessed.includes(x.id) ? x.secret : x.description,
        })),
    },
    objectives: [d.goals[act(s)], progress + (!train(s) ? ' · ' + ((s.trust??0)>1?'有人愿意接话':(s.trust??0)<0?'互相戒备':'仍在试探'):'')],

    openQuestions: [hint[Math.min(3, act(s) + (last(s) && !s.open.length ? 1 : 0))]],
    glossary: [],
    decision: null,
    notes: [...(s.log[r]??[]).slice(-3).reverse().map((text,i)=>({id:'memory-'+i,title:train(s)?'跨循环记忆':'个人记忆',text})),...known.map((i) => ({
      id: String(i),
      title: (s.open.includes(i) ? '公开 · ' : '仅你 · ') + d.clues[i][1],
      text: d.clues[i][2],
    }))],
    items:
      s.ticket === r
        ? [{ id: 'pass', title: '08:31 旧票', text: '闪灯时在车尾刷票，本轮有效。', mine: true }]
        : [],
    people: players.map((p) => ({
      id: p.id,
      name: p.name,
      roleName: personName(p.roleId) ?? null,
      submitted: p.submitted,
      location: s.left.includes(p.roleId!) ? '门外' : d.place,
      publicProfile: roles.find((x) => x.id === p.roleId)?.description ?? '',
      knownDetails: s.confessed.includes(p.roleId!) ? [roles.find((x) => x.id === p.roleId)!.secret] : [],
    })),
  };
}
export function truth(s: Chapter, ending: Outcome): TruthView {
  const d = editions[s.id],
    roles = parts(s.id, s.size);
  return {
    summary: d.truth,
    timeline: d.clues.map(([time, title, text]) => ({ time, title, text })),
    facts: roles.map((x) => ({
      title: x.name + ' · 留下的改变',
      text: s.log[x.id]?.join('；') || '这一晚没有留下公开的选择。',
    })),
    secrets: roles.map((x) => ({ person: x.name, title: x.description, text: x.secret })),
    relationships: roles
      .slice(1)
      .map((x) => ({
        from: roles[0].name,
        to: x.name,
        text: train(s)
          ? '同在八点半前停住，彼此的选择决定车门能否打开。'
          : '同一场玩笑，十年后各自记住了不同的一段。',
      })),
    endingReason: ending.text,
    unresolved: d.clues.flatMap(([, name], i) => (s.open.includes(i) ? [] : ['未曾一起核实：' + name])),
  };
}
