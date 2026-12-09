import { v2Scenario, type FactId, type LocationId, type RoleId } from './v2-content.js';

export const v3ActTitles = [
  '停电之后',
  '柜前',
  '两条时间线',
  '旧报里的名字',
  '窗口前',
  '天亮之前',
] as const;

export const v3ClockLabels = ['23:52', '00:02', '00:12', '00:22', '00:29', '00:32'] as const;

export const v3Intro = [
  '明早九点，第三档案馆会封存一册三十年前的夜班签到册。23:47，整层突然停电。应急灯亮起后，你们发现柜里的册子被换成了新的。',
  '这不是一桩需要先读懂公文的事：找到被换下的原件，弄清当年谁替谁值了那一夜，然后在 00:32 前决定这页记录该不该见光。',
  '临时接收窗口只开到 00:32。你们都在馆里，也都有一件不愿先说的往事。',
].join('\n\n');

export const v3RoleBrief: Record<RoleId, {
  background: string; goal: string; specialty: string; secret: string;
  relationships: readonly { name: string; text: string }[];
}> = {
  archivist: {
    background: '22:50，你亲手贴上封条。23:30，你写完最后一笔封存登记，却漏签了留底复写页。今晚柜里的纸不对，而你知道自己的空白签名会最先被怀疑。',
    goal: '说明漏签只是疏失，保住工作，也别让真正的记录被草率处置。',
    specialty: '你熟悉纸张、墨水、订线和馆内的登记习惯，许多别人看不出的细节在你眼里很显眼。',
    secret: '你曾被韩世平暗示“把错漏规整一下”，但你当时没有听懂，也没有追问。',
    relationships: [
      { name: '罗舟', text: '你在停电前把一张借阅凭条交给了他。' },
      { name: '陆岑', text: '他是今晚唯一能独立核对门锁与备用记录的人。' },
      { name: '宋遥', text: '你见过她在档案室里打孔，却不知道她在找什么。' },
    ],
  },
  reporter: {
    background: '你今晚来核对一桩旧事故。一个不署名的消息来源给了你一张借阅凭条，上面的编号可以公开复核。凭条仍在你手里。',
    goal: '拿到经得起复核的证据链，同时不能让仍在馆里工作的消息来源被曝光。',
    specialty: '你擅长查旧报、调阅缩微胶片，也习惯从公开记录里找到互相印证的东西。',
    secret: '你已经猜到消息来源就在馆内，而且可能认识捐赠人。',
    relationships: [
      { name: '许棠', text: '她把借阅凭条交给你，也因此最怕你把它公开。' },
      { name: '宋遥', text: '你怀疑她就是那个不肯署名的消息来源。' },
      { name: '陆岑', text: '他父亲的名字曾出现在同一场事故的旧报道里。' },
    ],
  },
  technician: {
    background: '你负责配电和备用设备。父亲当年在桥梁工程处做电工，事故后替人背过责任。备用记录机没有跟着停电，它记得灯灭之前发生过什么。',
    goal: '查清柜门先开还是灯先灭，并找到能解释父亲遭遇的那页记录。',
    specialty: '你能读懂配电、门禁、录像和备用时钟，知道哪些设备不会随着停电一起沉默。',
    secret: '你有一封父亲没寄出的信，信里写着“那天晚上不是老周的班”。',
    relationships: [
      { name: '许棠', text: '只有她能解释封条与登记留下的时间差。' },
      { name: '罗舟', text: '他手里的借阅凭条也许能证明旧记录曾被调阅。' },
      { name: '宋遥', text: '她知道的捐赠人，可能正是父亲想保护的人。' },
    ],
  },
  volunteer: {
    background: '你在整理旧捐赠物，认得捐赠人的名字。她下周还会来馆里，却不知道父亲的名字和那册签到册有关。23:40 的巡更卡也是你打的。',
    goal: '让真相有机会被听见，但不要把捐赠人的姓名、电话或住处交给无关的人。',
    specialty: '你熟悉目录、索引和待销毁箱，能看出哪些箱子本来不该在今晚出现。',
    secret: '你先看过捐赠材料中的一页，知道它会带来怎样的麻烦。',
    relationships: [
      { name: '罗舟', text: '他可能已经追到你保护的捐赠人。' },
      { name: '许棠', text: '她知道你今晚在档案室停留过。' },
      { name: '陆岑', text: '他父亲的名字和你见过的旧档案有直接关系。' },
    ],
  },
};

export const v3LocationCopy: Record<LocationId, string> = {
  archive: '应急灯照着 S-0417 的柜位。封条还完整，门边登记簿摊在最后一笔，留底复写页压在借阅台上，墙上的巡更钟垂下一截纸带。',
  reading: '阅览室只有缩微胶片阅读器还亮着。旧剪报柜靠窗，复写纸存量柜和整理交接材料的长桌都在这里。',
  power: '配电间一片漆黑，独立供电的备用登记机亮着很小的屏幕。门禁主机和照明闸刀并排放着。',
  vault: '地下二层恒温库房冷得发白。门后贴着待销毁清单，D-09 的箱盖落着一层薄灰，温湿度记录仪还在走动。',
  hall: '交接大厅的接收窗口亮着台灯。老周坐在值班室门口，陈立言捧着茶杯，公示栏旁的电话没有挂好。',
};

export const v3FactTitles: Partial<Record<FactId, string>> = {
  F1: '灯灭之前，柜门已经开过',
  F2: '停电不是故障',
  F3: '柜门上的封条被换过',
  F4: '柜里的纸是后来补的',
  F4a: '柜里的册子不是原纸',
  F4b: '少了一本复写纸',
  F5: '停电后没人从正门离开',
  F6: '真正的册子还在馆里',
  F7: '原件被塞进了待销毁箱',
  F7a: 'D-09 是停电后才登记的',
  F7b: '库房门在 23:50 前后开过',
  F8: '第七个签名被涂掉了',
  F8b: '有一页是两年后补进去的',
  F9: '有人让死者替活人背了记录',
  F9b: '补签发生在事故两年后',
  F10: '当夜真正不在岗的人',
  F10a: '正副两份值班表对不上',
  F10b: '家属记得他当夜不在本地',
  F11: '捐赠人的身份不能公开',
  F12: '备用记录机没有跟着停电',
  F13: '借阅编号可以独立复核',
  F14: '最后一笔登记漏了签名',
  F15: '23:40 之后巡更出现空档',
  F16: '有人早就怀疑补页',
  F17: '闸刀上留下了复写纸纤维',
  F18: '摄像头在断电前被遮住',
  F19: '老周看见过一束手电光',
};

export const v3FactLocations: Partial<Record<FactId, readonly LocationId[]>> = {
  F1: ['power', 'archive'], F2: ['power'], F3: ['archive'], F4: ['archive', 'reading'],
  F4a: ['archive'], F4b: ['reading'], F5: ['power', 'hall'], F6: ['vault'],
  F7: ['vault'], F7a: ['vault'], F7b: ['vault'], F8: ['archive', 'vault'],
  F8b: ['vault', 'hall'], F9: ['reading', 'vault', 'hall'], F9b: ['hall'],
  F10: ['hall', 'reading'], F10a: ['reading', 'hall'], F10b: ['hall'],
  F11: ['vault'], F12: ['power'], F13: ['reading', 'archive'], F14: ['archive'],
  F15: ['archive'], F16: ['reading'], F17: ['power'], F18: ['power', 'hall'],
  F19: ['hall'],
};

export const v3EvidenceLocations: Record<string, readonly LocationId[]> = {
  'seal-rubbing': ['archive'],
  'register-page': ['archive'],
  'source-receipt': ['reading', 'archive'],
  'index-punch': ['archive', 'reading', 'vault'],
  'backup-clock-key': ['power'],
  'cabinet-copy': ['archive'],
  'carbon-blank': ['reading'],
  'vault-manifest': ['vault'],
  'original-dossier': ['vault'],
  packet: ['reading', 'hall'],
};

export const v3DecisionLabels = {
  publish: '公开完整记录与姓名',
  redacted: '公开事实，但隐去受保护身份',
  seal: '封存原件，等待正式复核',
  destroy: '销毁那份敏感材料',
} as const;

export const v3Objectives = [
  '先确认柜里的册子是不是被换过。',
  '找到被藏起来的原件，并补上能互相印证的时间线。',
  '在 00:32 前决定公开、脱敏、封存或销毁，并说明理由。',
] as const;

export const v3Glossary = [
  { term: '封条', meaning: '贴在柜门上的防拆纸封条。撕开后无法无痕复原，可与留档的纹样比对。' },
  { term: '借阅凭条', meaning: '临时调阅档材料时留下的编号凭条，可沿着编号查询调阅记录。' },
  { term: '留底复写页', meaning: '登记簿下面用于留底的那一页。签名栏空白代表漏签，不等于造假。' },
] as const;

export const v3Scenario = {
  ...v2Scenario,
  version: 3,
  title: '午夜档案室',
  description: '停电后，一册即将封存三十年的档案出了问题。查清原件的去向，并决定哪些名字应该被写进交接记录。',
  openingText: v3Intro,
  maxTurns: 6,
  minutesPerTurn: 5,
} as const;
