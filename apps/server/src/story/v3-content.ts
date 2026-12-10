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
    background: '22:50，你亲手贴上封条。23:30，你写完最后一笔封存登记，却漏签了留底复写页。今晚柜里的纸不对，而你知道自己的空白签名会最先被怀疑。当夜行程：22:50 贴封条，23:30 写登记，之后你回值班室，又在 23:47 前后回到档案室门口。你最怕的，是那笔空白被当成换册的证据，毁掉这份干了多年的差事。',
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
    background: '你今晚来核对一桩旧事故。一个不署名的消息来源给了你一张借阅凭条，上面的编号可以公开复核。凭条仍在你手里。当夜你到馆后先去档案室取凭条，又去阅览室翻胶片。你怕的不是稿子发不出，而是那个还在馆里工作的消息来源被顺藤摸瓜找出来。',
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
    background: '你负责配电和备用设备。父亲当年在桥梁工程处做电工，事故后替人背过责任。备用记录机没有跟着停电，它记得灯灭之前发生过什么。当夜你巡完配电间就上了二楼。你最想证明的是灯灭之前柜门已经开过，好让父亲那年没说完的话有个答案。',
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
    background: '你在整理旧捐赠物，认得捐赠人的名字。她下周还会来馆里，却不知道父亲的名字和那册签到册有关。23:40 的巡更卡也是你打的。当夜你从阅览室到档案室打孔、打卡，再去一楼。你最怕捐赠人被记者和律师围住，连她的名字、电话和住处一并曝出去。',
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

export const v3StoryBackground = '1996 年青石桥引桥垮塌，夜班签到册里有一页与后来的追责结论对不上。明早九点，这册三十年前的签到册要被封存三十年；今晚 23:47 整层突然停电，应急灯亮起后，柜里的册子已经被换成了新的。你们要在 00:32 临时接收窗口关闭前，找到被换下的原件，弄清当年那一页写的是什么，再决定它该以什么方式离开这栋楼。';

export const v3Cast = [
  { name: '许棠', blurb: '档案员，今夜负责贴封条与登记，漏签了留底复写页。' },
  { name: '罗舟', blurb: '《江城晚报》记者，来核对旧事故，手里有匿名借阅凭条。' },
  { name: '陆岑', blurb: '值班技术员，管配电与备份设备，父亲是当年事故的电工。' },
  { name: '宋遥', blurb: '志愿者，整理捐赠目录，认识捐赠人周小满。' },
  { name: '老周', blurb: '夜班保安，停电时看见过楼梯口的手电光。' },
  { name: '陈立言', blurb: '退休档案顾问，1998 年参与过把一页纸补进原册。' },
  { name: '韩世平', blurb: '现任馆长，当年青石桥事故时是管理人员。' },
  { name: '周启明', blurb: '1996 年事故当夜被追责的值班员，后来去世。' },
  { name: '周小满', blurb: '周启明的女儿，捐赠遗物抄件时不知道那一页的内容。' },
] as const;

export const v3ObjectNotes: Record<LocationId, readonly { name: string; note: string }[]> = {
  archive: [
    { name: 'S-0417 档案柜', note: '放那册 1996 年签到册的铁柜，今晚贴了封条；柜门磁吸连着备用登记机，开门会被记下时间。' },
    { name: '封条与留档样本', note: '贴在柜门上的红纸封条，撕开即无法无痕复原；馆里另存一份同纹样留档样本，可用来比对真伪。' },
    { name: '门边登记簿', note: '记录每次封存与借阅的簿子，最后一笔停在 23:30，留底复写页的签名栏空着。' },
    { name: '借阅台留底页', note: '复写登记留下的副本页，谁经手过材料会在这里留下痕迹。' },
    { name: '巡更钟', note: '墙上的打卡钟，每次巡逻打孔会在一卷纸带上留下时间戳。' },
  ],
  reading: [
    { name: '复写纸存量柜', note: '按批次存放复写纸的柜子，今晚少了一本 C-97。' },
    { name: '缩微胶片阅读器', note: '调阅旧报纸与旧目录的机器，能读到 1996 年事故报道。' },
    { name: '交接封套台', note: '把已掌握材料按来源与位置装订留档的长桌。' },
    { name: '旧剪报柜', note: '存馆内历年剪报与读者来信的柜子。' },
  ],
  power: [
    { name: '配电箱', note: '控制整层照明的闸刀与保险丝，停电时闸刀被手动拉下。' },
    { name: '备用登记机', note: '接独立电源的小设备，停电也继续计时，记录柜门磁吸的触发时间。' },
    { name: '门禁主机', note: '记录谁进出馆的主机，停电后没有新的离馆登记。' },
  ],
  vault: [
    { name: '待销毁清单', note: '贴在门后的登记表，23:50 多了一行 D-09。' },
    { name: 'D-09 待销毁箱', note: '地下库房的一只空箱，原件被登记进了这里。' },
    { name: '温湿度记录仪', note: '记录库房温湿度曲线，23:50 前后的湿度波动说明门曾开过。' },
    { name: '除湿机', note: '昼夜运转，保持恒温库房干燥。' },
  ],
  hall: [
    { name: '接收窗口', note: '办理交接与复核手续的窗口，00:32 关闭，不能延长。' },
    { name: '公示栏', note: '张贴已经核对的事实的地方，受保护身份不能贴上去。' },
    { name: '值班电话', note: '大厅里的电话，可以联系馆外的人。' },
    { name: '监控主机', note: '能调出二楼走廊录像，恢复供电会覆盖未留存的那段。' },
  ],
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
  seal: '封存原件（封存令如期生效）',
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
