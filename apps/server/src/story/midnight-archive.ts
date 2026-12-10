export interface StoryClue {
  id: string;
  title: string;
  text: string;
}

export interface StoryRole {
  id: string;
  name: string;
  description: string;
  brief: string;
  goal: string;
  clue: StoryClue;
}

export interface StoryScene {
  id: string;
  title: string;
  description: string;
  hints?: readonly string[];
}

interface Effect {
  id: string;
  description: string;
  keywords: readonly string[];
  targets?: readonly string[];
  competingIntent?: string;
  publicText: string;
  feedback: string;
  repeatFeedback?: string;
  add?: string;
  uniqueByRole?: boolean;
  awardsClue?: boolean;
  roles?: readonly string[];
}

interface Outcome {
  id: string;
  title: string;
  description: string;
  text: string;
}

interface Condition {
  counter: string;
  minimum: number;
}

interface SceneDefinition extends StoryScene {
  earliestExit: number;
  latestExit: number;
  quietText: string;
  nextSteps: string;
  objectives: readonly (Condition & { label: string })[];
  effects: readonly Effect[];
  exits: readonly {
    requires: readonly Condition[];
    target: Exit;
  }[];
  deadlineExit: Exit;
}

type Exit = { sceneId: string; publicText: string } | { endingId: string };

export interface ScenarioDefinition {
  id: string;
  version: number;
  title: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  opening: string;
  roles: readonly StoryRole[];
  scenes: Readonly<Record<string, SceneDefinition>>;
  endings: Readonly<Record<string, Outcome & { reveals: readonly StoryClue[] }>>;
}

const dispatchReveal: StoryClue = {
  id: 'handover-log-reveal',
  title: '获准公开的交接附页',
  text: '交接附页显示，停电前有人领走了旧档，并用一份同编号的复写本补位。两份原始签收回执证实了调换。',
};

export const scenario: ScenarioDefinition = {
  id: 'midnight-archive',
  version: 1,
  title: '午夜档案室',
  description: '午夜停电。一份即将封存的档案被同编号副本替换。接收窗口关闭之前，你们必须查清发生了什么并决定如何交接证据。',
  minPlayers: 2,
  maxPlayers: 4,
  opening: 'archive',
  roles: [
    {
      id: 'archivist', name: '许棠', description: '负责夜间交接和登记的档案员。',
      brief: '你在停电前亲手登记了封条纹样。罗舟当天来查一份旧报，你把复写联留给了对方。',
      goal: '寻找原档离柜的第一条登记痕迹，保留你漏签的那页记录，避免它被当成调包凭据。',
      clue: { id: 'seal-rubbing', title: '封条拓片', text: '你的袖袋里有停电前的拓片。旧封条的墨点向左，新封条的墨点向右。你漏签的副联仍然是真件。' },
    },
    {
      id: 'reporter', name: '罗舟', description: '在闭馆前赶来核对旧报道的地方记者。',
      brief: '你的采访对象约你比对档案。许棠交给你的复写联上没有单位章，却多了一条临时调阅编号。',
      goal: '取得能独立核验的证据链，同时保护仍在馆内工作的消息来源。',
      clue: { id: 'source-receipt', title: '匿名签收联', text: '消息来源用了一枚旧馆图章作为记号。编号可走公开的交接复核渠道，来源本人始终无需署名。' },
    },
    {
      id: 'technician', name: '陆岑', description: '负责馆内配电和备份设备的值班技术员。',
      brief: '你知道备用登记机使用独立电源。闭馆前，志愿者宋遥曾求你保留一份旧索引。',
      goal: '确认备份记录的采集时间，查清停电和调包发生的先后顺序。',
      clue: { id: 'backup-clock', title: '独立供电时钟', text: '备用登记机在停电期间仍然计时。柜门先有一次短暂开启，五分钟后整层照明才断电。' },
    },
    {
      id: 'volunteer', name: '宋遥', description: '整理捐赠目录和索引的馆内志愿者。',
      brief: '你曾给一张夹在原档里的索引卡打过孔。陆岑把同批备份登记机的位置告诉了你。',
      goal: '还原遗失索引的去向，避免捐赠人的联系方式随证据公开。',
      clue: { id: 'index-punch', title: '双孔索引卡', text: '你做的双孔记号只出现在原索引上。捐赠人资料在独立的联系页，公开编号和签收联已经足够。' },
    },
  ],
  scenes: {
    archive: {
      id: 'archive', title: '档案室',
      description: '应急灯刚亮。封条、门边登记簿与借阅台的副联还留在原地。先查找调包痕迹，也可以问清停电前谁接触过档案。',
      earliestExit: 2, latestExit: 3,
      quietText: '灯下的登记簿停在上一笔，你们暂时没有找到新的痕迹。',
      nextSteps: '可检查封条、登记簿，或问在场的人最后一次看见柜门打开的时间。',
      hints: ['翻看门边的登记簿，对照底册的编号。', '问在场的人，最后一次看见柜门打开是什么时候。'],
      objectives: [{ counter: 'traces', minimum: 2, label: '已找到的痕迹' }],
      effects: [
        {
          id: 'inspect_record', description: '查看、抄录或核对档号、封条或借阅登记。',
          keywords: ['检查', '翻阅', '翻看', '查看', '搜查', '核对', '开柜', '比对', '对照', '抄', '查', '搜', '看', '观察'],
          targets: ['封条', '登记', '簿', '底册', '档案', '档号', '借阅', '墨点', '副联', '复写'],
          add: 'traces', awardsClue: true,
          publicText: '封条和登记簿的留档有出入。你们在登记簿边附了一张复查签，记下档号和位置。',
          feedback: '你查到的差异已登记，新增一处可追查的痕迹。',
        },
        {
          id: 'interview', description: '询问在场人员、核对目击顺序或留下见证。',
          keywords: ['询问', '问', '询', '交谈', '听取', '听', '确认', '核对', '记录'],
          targets: ['人', '证词', '见证', '时间', '目击', '柜门', '停电', '谁', '动线', '时刻'],
          add: 'traces',
          publicText: '停电前后的动线在纸上对齐了。你们把最后一次有人见到柜门打开的时间补进登记簿。',
          feedback: '你核对的时间已记入登记簿，新增一处可追查的痕迹。',
        },
      ],
      exits: [{
        requires: [{ counter: 'traces', minimum: 2 }],
        target: { sceneId: 'verification', publicText: '已找到两处可追查的痕迹。你们将档案与签收材料移到阅览桌，逐件取证。' },
      }],
      deadlineExit: { sceneId: 'verification', publicText: '巡查铃响了。架前搜查结束，值班员把现有材料送到阅览桌，让你们继续核验。' },
    },
    verification: {
      id: 'verification', title: '取证',
      description: '原件和副本已经分开放置。比较编号、签收联和备份信息可建立证据链。任何人都可以核验；留存副本也能为后续交接做好准备。',
      earliestExit: 4, latestExit: 5,
      quietText: '接收窗亮了一格灯。桌上的材料还没有建立新的交叉印证。',
      nextSteps: '试着比对副联和旧目录、核验独立凭据，或复制材料留存。技术员和志愿者也可查备份设备、旧索引。',
      hints: ['把借阅副联和旧目录按编号比对。', '复制桌上的签收材料，为交接留底。'],
      objectives: [{ counter: 'verified', minimum: 2, label: '交叉核验' }],
      effects: [
        {
          id: 'use_backup', description: '从独立设备或旧索引寻找备用的交叉凭据。',
          keywords: ['核验', '调取', '打开', '查', '找', '比', '看', '读', '导出', '翻'],
          targets: ['备份', '设备', '时钟', '索引', '打孔', '记录仪'],
          roles: ['technician', 'volunteer'], add: 'verified', awardsClue: true,
          publicText: '从独立留存处拿到的记录与桌上材料吻合。复核单上添了一处可以追溯的印证。',
          feedback: '你找到的备查记录能独立复核，复核单新增一项。',
        },
        {
          id: 'verify_evidence', description: '比对、核验或交叉确认原件、复写件和独立凭据。',
          keywords: ['比对', '核对', '核验', '验证', '查', '对照', '比照', '确认'],
          targets: ['编号', '签收', '复写', '副本', '副联', '旧目录', '证据', '材料', '凭据', '底册', '封条', '时间'],
          add: 'verified', awardsClue: true,
          publicText: '借阅簿与签收凭据出现了可独立复核的对应。你们将这一项写进复核单。',
          feedback: '你核对的两份材料彼此印证，复核单新增一项。',
        },
        {
          id: 'copy_evidence', description: '安全复制证物或准备交接封套。',
          keywords: ['留存', '备份', '复制', '封装', '留底', '整理', '抄'],
          targets: ['材料', '证物', '证据', '封套', '副联', '副本', '复写', '凭据', '记录'],
          publicText: '整理好的材料装进了交接封套，留存件可供复查。这一步没产生新的核验结果。',
          feedback: '你留下了一份可复查的副本，材料已装入交接封套。核验数未增加。',
        },
      ],
      exits: [{
        requires: [{ counter: 'verified', minimum: 2 }],
        target: { sceneId: 'handover', publicText: '复核单已有两处独立的对应。楼下亮起交接灯，你们带着这份复核单去登记。' },
      }],
      deadlineExit: { sceneId: 'handover', publicText: '交接铃提前叫停了核验。你们带现有材料下楼，未证实的地方仍留在复核单上。' },
    },
    handover: {
      id: 'handover', title: '紧急交接',
      description: '临时接收窗口已开启。证据经过两次交叉核验后，两名角色可联名申请公开，两名角色也可联名提议按封存令封存原件。同回合两条路线同时达成时以封存为先，先保全材料。',
      earliestExit: 6, latestExit: 8,
      quietText: '接收员把没签完的单子夹在台灯下，等你们交出完整的手续。',
      nextSteps: '选择联署公开证据，或联署按封存令封存原件。闭窗前两项都不满足时，只留下未决记录。',
      hints: ['在公开复核申请上签名，申请公开可核实的证据。', '签署封存申请，让原件按封存令如期封存。'],
      objectives: [
        { counter: 'verified', minimum: 2, label: '交叉核验' },
        { counter: 'publish', minimum: 2, label: '公开联署' },
        { counter: 'seal', minimum: 2, label: '封存联署' },
      ],
      effects: [
        {
          id: 'seal_evidence', description: '选择封存、匿名交接或暂缓公布。',
          keywords: ['封存', '暂缓公布', '暂缓公开', '暂缓发布', '保密交接', '封袋', '封起来'],
          competingIntent: 'handover',
          add: 'seal', uniqueByRole: true,
          publicText: '接收员在封存申请栏记下一份联署。',
          feedback: '你的签名已记在封存申请上，接收员将按申请条件核对。',
          repeatFeedback: '你的封存签名已经在册，重复提交不增加联署数。',
        },
        {
          id: 'publish_evidence', description: '提交已核验的交接凭据并请求公开结论。',
          keywords: ['公开', '发布', '公布', '公示', '曝光'],
          competingIntent: 'handover',
          add: 'publish', uniqueByRole: true,
          publicText: '接收员在公开复核申请栏记下一份联署。',
          feedback: '你的签名已记在公开复核申请上，接收员将核对两处独立凭据。',
          repeatFeedback: '你的公开签名已经在册，重复提交不增加联署数。',
        },
      ],
      exits: [
        { requires: [{ counter: 'seal', minimum: 2 }], target: { endingId: 'sealed' } },
        { requires: [{ counter: 'verified', minimum: 2 }, { counter: 'publish', minimum: 2 }], target: { endingId: 'published' } },
      ],
      deadlineExit: { endingId: 'insufficient' },
    },
  },
  endings: {
    published: {
      id: 'published', title: '公开证据',
      description: '交接员在公示栏贴出了可以独立核验的凭据，旧档案的失踪正式进入公开复查。',
      text: '交接员在公示栏贴出了可以独立核验的凭据，旧档案的失踪正式进入公开复查。',
      reveals: [dispatchReveal],
    },
    sealed: {
      id: 'sealed', title: '封存',
      description: '接收员将现有材料装入封袋，复勘编号已签收。档案馆恢复了照明，下一次查阅要等开封手续。',
      text: '接收员将现有材料装入封袋，复勘编号已签收。档案馆恢复了照明，下一次查阅要等开封手续。',
      reveals: [],
    },
    insufficient: {
      id: 'insufficient', title: '证据不足',
      description: '临时接收窗口关闭。留下的线索不足以支持正式结论，登记台保留了一条未决记录。',
      text: '临时接收窗口关闭。留下的线索不足以支持正式结论，登记台保留了一条未决记录。',
      reveals: [],
    },
  },
};
