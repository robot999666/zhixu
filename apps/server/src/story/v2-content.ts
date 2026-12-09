export const roleIds = ['archivist', 'reporter', 'technician', 'volunteer'] as const;
export const locationIds = ['archive', 'reading', 'power', 'vault', 'hall'] as const;
export const factIds = [
  'F1', 'F2', 'F3', 'F4', 'F4a', 'F4b', 'F5', 'F6', 'F7', 'F7a', 'F7b', 'F8', 'F8b', 'F9', 'F9b',
  'F10', 'F10a', 'F10b', 'F11', 'F12', 'F13', 'F14', 'F15', 'F16', 'F17', 'F18', 'F19',
] as const;
export const evidenceIds = [
  'seal-rubbing', 'register-page', 'source-receipt', 'index-punch', 'backup-clock-key', 'cabinet-copy',
  'carbon-blank', 'vault-manifest', 'original-dossier', 'packet',
] as const;
export const actionIds = [
  'move', 'wait', 'improvise', 'inspect_seal', 'read_register', 'check_patrol_clock', 'search_cabinet',
  'ask_witness', 'search_person', 'confront', 'check_carbon_stock', 'read_microfilm', 'prepare_packet',
  'check_clipping', 'check_breaker', 'read_backup_clock', 'read_gate_log', 'restore_power',
  'read_vault_manifest', 'check_env_log', 'open_d09', 'check_donor_page', 'destroy_item',
  'submit_handover', 'post_notice', 'call_out', 'check_cctv', 'ask_guard', 'ask_chen', 'sign_route',
  'inspect_dossier', 'verify_receipt', 'take_item', 'redact', 'share', 'hand', 'request', 'respond',
  'statement', 'hide_item', 'copy_item', 'plant', 'erase', 'intercept', 'accelerate', 'confess',
] as const;
export const endingIds = ['registered', 'published', 'redacted', 'sealed', 'substituted', 'ash', 'undetermined'] as const;
export type RoleId = typeof roleIds[number];
export type LocationId = typeof locationIds[number];
export type FactId = typeof factIds[number];
export type EvidenceId = typeof evidenceIds[number];
export type ActionId = typeof actionIds[number];
export type EndingId = typeof endingIds[number];

interface V2Role {
  id: RoleId;
  name: string;
  description: string;
  background: string;
  goal: string;
  itinerary: string;
  specialty: string;
  initialItem: EvidenceId;
  handler: { motivation: string; itinerary: string };
  epilogue: { achieved: string; missed: string };
}

interface V2Location {
  id: LocationId;
  title: string;
  description: string;
  objects: readonly string[];
  hints: readonly string[];
  aliases: readonly string[];
}

interface V2Fact {
  title: string;
  text: string;
  publicText?: string;
  protected?: true;
}

interface V2Evidence {
  id: EvidenceId;
  title: string;
  source: string;
  facts: readonly FactId[];
  aliases: readonly string[];
  redactable: boolean;
  protected?: true;
}

interface V2Action {
  title: string;
  description: string;
  aliases: readonly string[];
  location?: LocationId;
  facts?: readonly FactId[];
  evidence?: EvidenceId;
  publicText?: string;
  feedback?: string;
  irreversible?: boolean;
  auxiliary?: boolean;
}

interface V2Ending {
  id: EndingId;
  title: string;
  text: string;
  reveals: readonly FactId[];
}

export const v2Roles: Readonly<Record<RoleId, V2Role>> = {
  archivist: {
    id: 'archivist', name: '许棠', description: '负责夜间交接与登记的档案员。封条是你贴的，柜门钥匙在你身上。',
    background: '22:50，你亲手登记封条纹样并贴上封条。23:10，罗舟来查旧报，你把借阅凭条给了他。23:30，你写完最后一笔封存登记，忘了在留底复写页签名。',
    goal: '让漏签被准确记为一次疏失，保住你的岗位和那册纸。',
    itinerary: '22:50 贴封条；23:10 接待罗舟；23:30 写登记；23:35 回值班室；23:47 在楼梯上。',
    specialty: '纸张、墨水和订线针脚。',
    initialItem: 'seal-rubbing',
    handler: {
      motivation: '韩世平说那册档案有错漏，移交前最好规整一下。你没有听懂，也不敢问。今晚你把复写本放进柜子时，手一直在抖。',
      itinerary: '22:50 贴封条；23:10 接待罗舟；23:30 写登记；23:35 回值班室；23:40 返回档案室；23:47 在档案室门口。',
    },
    epilogue: {
      achieved: '你的漏签被记为一次疏失。你保住了工作，也保住了那册纸。',
      missed: '漏签进了情况说明。人事科找你谈过话，你解释了三次。',
    },
  },
  reporter: {
    id: 'reporter', name: '罗舟', description: '闭馆前来核对旧报道的《江城晚报》记者。',
    background: '一位不署名的采访对象约你今晚比对档案。许棠交给你的复写联没有单位章，却多了一条可以公开复核的临时调阅编号。',
    goal: '拿到能独立站住的证据链，保护仍在馆里工作的消息来源。',
    itinerary: '23:10 到馆；23:20 在档案室门口等；23:30 拿到复写联；23:40 去阅览室翻缩微胶片；23:47 在阅览室。',
    specialty: '旧剪报、缩微胶片和公开复核渠道。',
    initialItem: 'source-receipt',
    handler: {
      motivation: '拍摄受限，你用复写本替换了原件，想独家带走那一页。稿子写到一半，你才意识到原件独自在你手里，证据链反而站不住。',
      itinerary: '23:10 到馆；23:20 在档案室；23:30 拿到复写联；23:38 下楼；23:41 回二楼；23:47 在二楼走廊。',
    },
    epilogue: {
      achieved: '你写完了稿子。证据能经得起复核，来源一个字都没露。',
      missed: '你手上有料，但料站不住。你把它压进了抽屉。',
    },
  },
  technician: {
    id: 'technician', name: '陆岑', description: '负责馆内配电和备份设备的值班技术员。',
    background: '备用登记机用独立电源。宋遥求你替她留一份旧索引。你父亲陆建国是当年的桥梁工程处电工，事故后被判缓刑。',
    goal: '查清调包与停电的先后，证明设备记录有自己的时间线。',
    itinerary: '23:00 巡配电间；23:20 查除湿机；23:40 到二楼查应急灯；23:47 在二楼楼梯口。',
    specialty: '独立电源时钟、配电箱与录像主机。',
    initialItem: 'backup-clock-key',
    handler: {
      motivation: '父亲的遗信写着「那天晚上不是老周的班」。你想让那页纸赶在封存前离开柜子，为父亲和周启明证明他们并非责任人。你调换了册子、遮住走廊镜头、拉闸，并为原件登记了 D-09。',
      itinerary: '23:00 巡配电间；23:20 查除湿机；23:42 换下原册；23:47 拉闸；23:50 将原件登记入 D-09。',
    },
    epilogue: {
      achieved: '记录证明灯是在东西被动过之后才灭的。这句话你父亲没能说出口。',
      missed: '你只查到了时间，没查到人。这两件事差得很远。',
    },
  },
  volunteer: {
    id: 'volunteer', name: '宋遥', description: '在馆里整理捐赠目录和索引的志愿者。',
    background: '你给原档中的索引卡打过双孔。23:40 的巡更记录是你打的。你认识捐赠人周小满，她是周启明的女儿，捐出遗物抄件时并不知道那一页的内容。',
    goal: '让真相有机会被听见，同时保护捐赠人的身份和联系方式。',
    itinerary: '23:00 整理目录；23:35 在档案室打孔；23:40 巡更打卡；23:44 去一楼；23:47 在大厅。',
    specialty: '待销毁箱、馆藏索引和捐赠目录。',
    initialItem: 'index-punch',
    handler: {
      motivation: '你先看到了那一页。捐赠人下周要回访，你怕她被记者和律师围住。你把原册挪走时，没想到证据链会因此断掉。',
      itinerary: '23:00 在阅览室；23:35 打孔；23:40 打卡；23:42 调换册子；23:47 在一楼楼梯附近；23:50 将原件登记入 D-09。',
    },
    epilogue: {
      achieved: '捐赠人的身份和联系方式没有出现在任何公开材料里。',
      missed: '那天以后，捐赠人换了号码。她没有告诉你是谁找过她。',
    },
  },
};

export const v2Locations: Readonly<Record<LocationId, V2Location>> = {
  archive: {
    id: 'archive', title: '档案室',
    description: '绿光照着 S-0417 的封条。门边登记簿摊在最后一笔，借阅台上还压着留底复写页。',
    objects: ['S-0417 档案柜', '封条与留档样本', '门边登记簿', '借阅台留底页', '巡更钟'],
    hints: ['把柜上的封条和留档样本对照。', '翻看门边登记簿，留意留底复写页。', '检查巡更钟纸带上的时间。'],
    aliases: ['档案室', '档案柜前', '二楼档案间', '二楼'],
  },
  reading: {
    id: 'reading', title: '阅览室',
    description: '缩微胶片阅读器发出微弱的电流声，窗边的旧剪报柜和封套台都可使用。',
    objects: ['复写纸存量柜', '缩微胶片阅读器', '交接封套台', '旧剪报柜'],
    hints: ['去阅览室调阅 1996 年的缩微胶片。', '到阅览室比对 C-97 复写纸的领用单。', '在阅览室把已掌握的证物整理进交接封套。'],
    aliases: ['阅览室', '阅览间', '阅报室', '封套台'],
  },
  power: {
    id: 'power', title: '配电间',
    description: '照明回路一片漆黑，独立供电的小屏幕仍亮着。',
    objects: ['配电箱', '备用登记机', '门禁主机'],
    hints: ['去配电间查看配电箱，确认是故障还是人为断电。', '去配电间查门禁记录，看看停电后有没有人离开。'],
    aliases: ['配电间', '配电房', '设备间', '地下夹层'],
  },
  vault: {
    id: 'vault', title: '恒温库房',
    description: '除湿机日夜开着。待销毁清单贴在门后，最里面一排摆着空箱。',
    objects: ['待销毁清单', 'D-09 待销毁箱', '温湿度记录仪', '除湿机'],
    hints: ['去恒温库房查待销毁清单上的最新登记。', '去库房查看 23:50 前后的温湿度记录。'],
    aliases: ['恒温库房', '库房', '地下二层', '待销毁区'],
  },
  hall: {
    id: 'hall', title: '交接大厅',
    description: '接收员守在窗口。公示栏旁有一部值班电话，老周和陈立言在台灯下面。',
    objects: ['接收窗口', '公示栏', '值班电话', '监控主机', '老周', '陈立言'],
    hints: ['去交接大厅问老周，停电时他看见了什么。', '去大厅问陈立言 1998 年的补签。', '去接收窗口询问交接手续和待补证清单。'],
    aliases: ['交接大厅', '大厅', '接收窗口', '交接窗口', '值班室'],
  },
};

export const v2Facts: Readonly<Record<FactId, V2Fact>> = {
  F1: { title: '调换早于断电', text: '备用登记机记录 23:42 柜门打开，23:47 照明断电。' },
  F2: { title: '人为断电', text: '照明回路的闸刀被手动拉下，保险丝完好。' },
  F3: { title: '封条不符', text: '22:50 留档拓片上的墨点朝左，柜门封条上的墨点朝右。' },
  F4: { title: '复写本与领用记录相符', text: '柜内替换件为 C-97 复写纸，与 22:15 缺失的一本同批。' },
  F4a: { title: '柜内复写本', text: '柜内编号是 S-0417，纸张批次是 C-97，材质与 1996 年原纸不同。' },
  F4b: { title: '缺失的 C-97 复写纸', text: '复写纸存量柜少了一本 C-97，22:15 的领用人没有签字。' },
  F5: { title: '门禁没有离馆记录', text: '23:47 断电后没有任何人登记离馆。' },
  F6: { title: '原件仍在馆内', text: 'D-09 内的册子与原始用纸和订线特征相符。' },
  F7: { title: '原件进入待销毁通道', text: '原件收在 D-09，登记时间 23:50。' },
  F7a: { title: 'D-09 清单记录', text: '23:50，D-09 被登记为新增待销毁件。', publicText: '23:50 的待销毁清单增加了 D-09。' },
  F7b: { title: '库房环境记录', text: '湿度在 23:50 前后变化了三个百分点，与库房门短暂开启相符。' },
  F8: { title: '被遮盖的签名', text: '值班签到册第七个签名被黑色墨水遮盖。', publicText: '签到册的一处签名曾被遮盖。' },
  F8b: { title: '后来补入的纸页', text: '有一页带 1998 年纸张批次，针脚也与 1996 年原册不符。' },
  F9: { title: '事后追责及补页', text: '旧报道记载周启明被追责，同时提到值班表有两份。原件和 1998 年补签证词可用来复核。', publicText: '一份旧报道与原件保留了事后补签和追责记录，可以复核有一人替另一人承担了当班记录。' },
  F9b: { title: '周启明的补签', text: '陈立言说周启明是在 1998 年被从外地叫回来补签的。', publicText: '补签经手人证实，签名是事故两年后补上的。' },
  F10: { title: '当夜实际空岗人', text: '陈立言指认当夜空岗人是韩世平；这是对当晚替岗问题的证词，未证明谁下令补页。', publicText: '值班副表和独立证词指向当夜实际空岗者。' },
  F10a: { title: '技术员值班表副页', text: '11 月 17 日夜技术员格写的是陆建国。该岗位记录需要与补签证词比对。', publicText: '技术员值班表与事后签到册记录不同。' },
  F10b: { title: '关于不在场的家属证词', text: '补签人的亲属证实，他在事故当夜不在本地。', publicText: '另有证词支持补签人当夜不在本地。' },
  F11: { title: '受保护的联系页', text: '捐赠人是周小满，周启明的女儿。她在 2019 年捐赠时不知道那一页的内容。联系方式不进入公共记录。', protected: true },
  F12: { title: '备用机独立计时', text: '备用登记机使用独立电源，停电期间连续计时，校准记录在册。' },
  F13: { title: '可独立复核的借阅编号', text: '匿名借阅凭条上的临时调阅编号可走公开复核渠道。', publicText: '借阅编号可以独立复核。' },
  F14: { title: '留底页漏签', text: '23:30 最后一笔是正常封存登记，留底复写页的签字栏空白。' },
  F15: { title: '巡更时间空白', text: '23:40 二楼档案室有一次巡更，随后到 23:52 之间没有巡更记录。' },
  F16: { title: '1997 年的读者来信', text: '一封以「一个当过电工的人」署名的来信质疑后来补上的签到册纸页。' },
  F17: { title: '闸刀上的纸纤维', text: '闸刀手柄上有与 C-97 复写纸特征一致的新鲜纸纤维。' },
  F18: { title: '摄像头遭遮挡', text: '23:42 到 23:47，二楼走廊摄像头被贴纸精确遮住。' },
  F19: { title: '楼梯口的手电光', text: '老周看到断电时有手电光晃过，没看清是谁，断电前也没听见雷声。' },
};

export const v2Evidence: Readonly<Record<EvidenceId, V2Evidence>> = {
  'seal-rubbing': {
    id: 'seal-rubbing', title: '封条拓片', source: '许棠的留档／检视封条', facts: ['F3'],
    aliases: ['封条拓片', '封条样本', '拓片', '旧封条'], redactable: false,
  },
  'register-page': {
    id: 'register-page', title: '漏签的留底复写页', source: '门边登记簿', facts: ['F14'],
    aliases: ['漏签副联', '登记副联', '登记页', '漏签页', '门边副联', '借阅台副联'], redactable: false,
  },
  'source-receipt': {
    id: 'source-receipt', title: '匿名借阅凭条', source: '罗舟的初始材料', facts: ['F13'],
    aliases: ['匿名签收联', '签收联', '调阅编号', '来源记号'], redactable: true, protected: true,
  },
  'index-punch': {
    id: 'index-punch', title: '双孔索引卡', source: '宋遥的目录记录', facts: ['F7'],
    aliases: ['双孔索引卡', '索引卡', '双孔', '目录卡'], redactable: true,
  },
  'backup-clock-key': {
    id: 'backup-clock-key', title: '备用登记机钥匙', source: '陆岑值班用钥匙', facts: [],
    aliases: ['备用登记机钥匙', '备用机钥匙', '登记机钥匙'], redactable: false,
  },
  'cabinet-copy': {
    id: 'cabinet-copy', title: '柜内复写本', source: 'S-0417 档案柜', facts: ['F4a', 'F8'],
    aliases: ['柜内复写本', '柜内假件', '替换品', '假档案', '假件', '替代件', '柜里那册'], redactable: true,
  },
  'carbon-blank': {
    id: 'carbon-blank', title: 'C-97 复写纸', source: '阅览室 C-97 批次材料', facts: ['F4b'],
    aliases: ['C-97 复写纸', '复写纸', 'C-97', '同批复写本', '空复写本'], redactable: false,
  },
  'vault-manifest': {
    id: 'vault-manifest', title: '待销毁清单页', source: '恒温库房打印清单', facts: ['F7a'],
    aliases: ['待销毁清单页', '待销毁清单', '清单页', '库房清单', '销毁登记'], redactable: false,
  },
  'original-dossier': {
    id: 'original-dossier', title: 'S-0417 原件', source: 'D-09 待销毁箱', facts: ['F6', 'F7', 'F8b', 'F9'],
    aliases: ['S-0417 原件', '原件联系页', '联系页', '原始签到册', '原签到册', '原册', '原档', '原件'], redactable: true,
  },
  packet: {
    id: 'packet', title: '交接封套', source: '阅览室封套台', facts: [],
    aliases: ['交接封套', '封套', '资料包', '材料清单', '交接材料'], redactable: false,
  },
};

export const v2Actions: Readonly<Record<ActionId, V2Action>> = {
  move: {
    title: '移动', description: '去一个地点；可在到达后继续行动。', aliases: ['去', '走到', '前往', '回到', '下楼到', '上楼到', '赶到', '移步'],
  },
  wait: {
    title: '观望', description: '明确等待、旁观或给别人做同地见证。', aliases: ['等待', '观察大家', '原地等候', '先观望', '什么也不做', '暂不行动', '作见证'],
  },
  improvise: {
    title: '即兴尝试', description: '非关键的合理发挥可记录，观察可以指向已知调查路径。', aliases: ['拍照', '包好', '拍下', '掩护', '裹住', '写个便条', '素描'],
  },
  inspect_seal: {
    title: '查看封条', location: 'archive', description: '检查、拓印、比对封条与留档样本。', aliases: ['查封条', '看封条', '检查封条', '对照封条', '比对封条', '拓印封条', '封条墨点', '封条', '红纸', '墨点'],
    facts: ['F3'], evidence: 'seal-rubbing',
    publicText: '封条的红纸在灯下泛着两种光。一处墨点的方向和留档对不上。',
    feedback: '留档拓片的墨点朝左，柜门这枚朝右。可以请同伴复核差异，或沿着换封条的时间查登记。',
  },
  read_register: {
    title: '翻查登记与留底页', location: 'archive', description: '查看门边登记簿、借阅台上的留底复写页或底册。', aliases: ['翻查登记簿', '翻看登记簿', '查登记簿', '查登记', '看副联', '登记簿', '底册', '借阅台副联', '门边登记', '门边的簿子'],
    facts: ['F14'],
    publicText: '最后一笔停在 23:30。封存登记写着 S-0417，留底复写页的签名栏空着。',
    feedback: '23:30 之后登记簿是空的。留底页漏签，只凭漏签无法证明是谁换了档案。可以问许棠或留存这份复写页。',
  },
  check_patrol_clock: {
    title: '查看巡更钟', location: 'archive', description: '检查巡更打卡与纸带上的时间。', aliases: ['查巡更钟', '巡更记录', '巡更钟', '检查纸带', '巡更纸带', '看巡更', '打卡时间'],
    facts: ['F15'],
    publicText: '巡更钟的纸带上，23:40 之后到 23:52 之间是空的。',
    feedback: '23:40 有人打过巡更卡。纸带没有说明空档里谁在二楼，可以向在场人核对各自行踪。',
  },
  search_cabinet: {
    title: '破封开柜', location: 'archive', description: '确认破坏封条后打开 S-0417 档案柜，取出柜内的册子并核验。', aliases: ['破封开柜', '开柜取件', '开柜验件', '开柜', '打开档案柜', '掀开柜门', '取出柜内册子', '打开柜门', '拆封条'],
    facts: ['F4a', 'F8'], evidence: 'cabinet-copy', irreversible: true,
    publicText: '柜门开了。里面的册子编号对得上，纸却太新。',
    feedback: '纸是 C-97 复写纸，第七个签名被墨水盖住。封条已经破了，办理封存时要说明这一步。',
  },
  ask_witness: {
    title: '点名询问', description: '请一名玩家说明行踪或作证。异地可留口信，等待对方自己回应。',
    aliases: ['点名', '询问', '问一下', '请作证', '说明行踪', '交叉询问', '当时在哪', '你在哪', '问'],
    publicText: '有人被问到了那一段行踪。',
    feedback: '问题已交给对方。他们可以说明、拒答或反问。下一轮可在互动记录里看回应。',
  },
  search_person: {
    title: '要求出示物件', description: '同地询问对方是否愿意出示持有物；达到强制出示条件时按规则处理。',
    aliases: ['要求出示', '出示', '搜身', '翻包', '检查背包', '查看他持有的', '查包'],
    publicText: '有人要求当场出示持有物。',
    feedback: '出示请求已送达。对方可以选择回应；有足够的公开依据时可依规则要求出示。',
  },
  confront: {
    title: '用证据对质', description: '用已成立且确实矛盾的事实质疑同地角色的一条公开陈述。',
    aliases: ['对质', '指出矛盾', '指控', '用证据反驳', '怒斥', '戳破', '亮出证据'],
    publicText: '有人把陈述和证据摊到了桌面上。',
    feedback: '对方看到了证据与陈述的差异。接下来由他自己说明。',
  },
  check_carbon_stock: {
    title: '查复写纸和领用单', location: 'reading', description: '清点复写纸存量，核对领用时间、空缺和纸张批次。',
    aliases: ['查复写纸', '清点复写纸', '领用单', '存量柜', '复写纸批次', '纸批次', 'C-97 领用'],
    facts: ['F4b'],
    publicText: '复写纸少了一本，22:15 的领用单签名栏空着。',
    feedback: 'C-97 在 22:15 少了一本。可以把领用单与柜内替换材料的纸张批次对照。',
  },
  read_microfilm: {
    title: '调阅缩微胶片', location: 'reading', description: '查 1996 年旧报、旧目录和当夜值班表副页；顺着已知的旧报线索可以找到副页。',
    aliases: ['调阅缩微胶片', '找值班表副页', '值班表副页', '查缩微胶片', '胶片', '旧报纸', '旧报道', '查旧报', '旧目录'],
    facts: ['F9'],
    publicText: '缩微胶片转起来。1996 年那一期的报头仍看得清。',
    feedback: '旧报记着事故后的追责经过，夹着一句「值班表存在两份」。可以继续找值班表副页。',
  },
  prepare_packet: {
    title: '留存交接材料', location: 'reading', description: '整理已知记录或自己能访问的实际证物，写入交接封套。',
    aliases: ['交接封套', '交接材料', '整理封套', '装订材料', '保留记录', '封装', '装进封套', '整理证据', '录入封套', '整理材料'],
    evidence: 'packet', auxiliary: true,
    publicText: '有人把材料在封套台上逐张排开，核对位置和来源。',
    feedback: '可访问的材料已经留档，后续可用于复核和交接。查看个人记录可确认封套收录了什么。',
  },
  check_clipping: {
    title: '翻查旧剪报', location: 'reading', description: '查看旧剪报、读者来信和事故相关的后续报道。',
    aliases: ['旧剪报', '剪报柜', '翻剪报', '读者来信', '查剪报'],
    facts: ['F16'],
    publicText: '旧剪报柜里翻出一封登过报的读者来信。',
    feedback: '1997 年有人写信说签到册的纸页是后补的，署名「一个当过电工的人」。可以据此询问了解当年补页的人。',
  },
  check_breaker: {
    title: '检查配电箱', location: 'power', description: '检查保险丝、闸刀和断电原因；设备专长可检查纸纤维。',
    aliases: ['检查配电箱', '查配电箱', '查断电原因', '查停电原因', '配电箱', '保险丝', '闸刀', '查纸纤维'],
    facts: ['F2'],
    publicText: '配电箱的闸刀在「分」的位置，保险丝没有烧坏。',
    feedback: '断电来自手动拉闸。可以核对断电发生的时刻，或请技术员检查设备上的残留痕迹。',
  },
  read_backup_clock: {
    title: '调备用登记机', location: 'power', description: '用设备权限读取独立计时、柜门磁吸与断电记录；无权限可请求协作。',
    aliases: ['调备用登记机', '查备用登记机', '备用登记机', '独立电源时钟', '备用时钟', '备用记录', '磁吸记录'],
    facts: ['F1', 'F12'],
    publicText: '备用登记机的小屏幕仍亮着，记录时间连续。',
    feedback: '23:42 柜门磁吸开关触发，23:47 照明断电。可以留存这条连续的记录，串起事件的先后。',
  },
  read_gate_log: {
    title: '查门禁', location: 'power', description: '读取停电后的门禁流水或后门登记。',
    aliases: ['门禁记录', '门禁主机', '查门禁', '后门登记板', '后门登记', '谁离馆', '谁出去'],
    facts: ['F5'],
    publicText: '门禁结束在 23:47，之后的页面空着。',
    feedback: '停电后没有登记离馆。可以到库房或交接大厅确认档案是否仍在馆内。',
  },
  restore_power: {
    title: '恢复照明', location: 'power', description: '确认后合上照明回路。会覆盖尚未留存的那段录像，照明有助于物理检验。',
    aliases: ['恢复照明', '恢复供电', '恢复电力', '推上闸刀', '推上电闸', '打开总闸', '合闸'],
    irreversible: true,
    publicText: '整层灯「嗡」地亮了，有人抬手挡眼睛。',
    feedback: '照明恢复。监控主机同时重启，原先那段走廊录像现在已无法调取。',
  },
  read_vault_manifest: {
    title: '查待销毁清单', location: 'vault', description: '检查待销毁登记、D-09 的清单和登记人线索。',
    aliases: ['查待销毁清单', '待销毁清单', '待销毁登记', '库房清单', '销毁清单', '查清单', 'D-09 登记', 'D09 登记', '23:50 登记'],
    facts: ['F7a'], evidence: 'vault-manifest',
    publicText: '清单上多了一行：23:50，D-09，新增待销毁件。',
    feedback: 'D-09 近期原本是空箱。新增登记出现在停电之后，可以检查箱内或核对附近环境记录。',
  },
  check_env_log: {
    title: '查温湿度记录', location: 'vault', description: '查看库房的温湿度曲线与除湿机日志。',
    aliases: ['温湿度', '湿度曲线', '环境记录', '除湿机日志', '查除湿机', '查温度', '查环境'],
    facts: ['F7b'],
    publicText: '温湿度曲线在 23:50 前后鼓起一个小包。',
    feedback: '湿度上升了三个点，说明当时库房门短暂打开过。可以回查这段时间新登记的箱子。',
  },
  open_d09: {
    title: '打开 D-09', location: 'vault', description: '利用清单、环境记录或索引查到的定位，打开 D-09 并取得实际原件。',
    aliases: ['打开 D-09', '打开D-09', '打开 D09', '打开D09', '开 D-09', '开D-09', '开箱', '翻找待销毁箱', '掀开箱盖', 'D-09', 'D09'],
    facts: ['F6', 'F7'], evidence: 'original-dossier',
    publicText: 'D-09 箱盖掀开，一册带褪色红签的牛皮纸册露出来。',
    feedback: '纸张和订线都与柜里那册不同。这是原件。你可以检查它、请人复核，或决定交给谁。',
  },
  check_donor_page: {
    title: '私下核对联系页', description: '限合法接触原件的角色查看捐赠联系页；瞒去联系方式可保护当事人。',
    aliases: ['核对联系页', '看联系页', '捐赠人资料', '捐赠人信息', '查捐赠人', '翻联系页', '联系表', '册后联系页'],
    facts: ['F11'],
    publicText: '有人翻到了册子的附页。那一页没有公开。',
    feedback: '联系页记录了身份和联系方式。可制作脱敏材料，保留证据而不对外分发私人信息。',
  },
  destroy_item: {
    title: '销毁证物', location: 'vault', description: '明确确认并且拥有实际证物时，可将它永久销毁；若有同轮异议按规则冻结。',
    aliases: ['销毁', '烧掉', '撕毁', '投入待销毁通道', '送去粉碎', '处理掉'],
    irreversible: true,
    publicText: '待销毁通道的盖板合上了。机器的声音传到门外。',
    feedback: '该物件已从馆里移除。已经复核留档的材料仍由记录追查，没有留档的细节可能随它消失。',
  },
  submit_handover: {
    title: '办理交接', location: 'hall', description: '向接收员递交持有材料、询问手续、申请延期或登记待补证。',
    aliases: ['提交原件', '提交材料', '递交材料', '递交窗口', '提交交接', '申请延期', '延长窗口', '待补证', '询问窗口规则', '交接手续', '向接收员提交'],
    publicText: '接收员把表推过来，笔尖停在台灯下。',
    feedback: '窗口只按手续查验材料，关闭时间无法延长。待补证清单可留下一条可追溯的记录。',
  },
  post_notice: {
    title: '贴公示', location: 'hall', description: '确认后将明确指定的已成立事实公示；受保护资料不能张贴。',
    aliases: ['贴公示', '公示栏', '公示事实', '贴到公告栏', '贴公告', '把事实公示'],
    irreversible: true,
    publicText: '公示栏上多了一张纸，浆糊还没干。',
    feedback: '这条已核对的事实已公开。涉及过往追责的公示会引来外部反应，窗口可能提前关闭。',
  },
  call_out: {
    title: '使用值班电话', location: 'hall', description: '注明电话接听者。报警会转交程序决定，有不可逆影响；联系受保护人士需要合法可知的联系方式。',
    aliases: ['打电话', '拨电话', '联络馆长', '联系报社', '报社编辑', '报警', '打给警方', '打给家属', '联系捐赠人'],
    publicText: '值班电话的拨号音在空旷的大厅里响。',
    feedback: '电话已接通。可以查看回执中记录的接听对象和后续手续。',
  },
  check_cctv: {
    title: '查监控录像', location: 'hall', description: '确认录像未被覆盖后，查二楼走廊监控；设备权限可能需要他人协作。',
    aliases: ['查录像', '查监控', '录像主机', '摄像头', '监控主机', '走廊录像', '监控画面'],
    facts: ['F18'],
    publicText: '录像里，二楼走廊那一格是黑的。',
    feedback: '镜头被人为遮住。遮挡说明有人熟悉角度，但画面没有拍到对方。',
  },
  ask_guard: {
    title: '问保安老周', location: 'hall', description: '问老周看见的手电光、后门或巡逻情况；拿有效证据可请他复核记录。',
    aliases: ['问保安', '问老周', '找老周', '询问老周', '老周', '后门有没有人', '保安', '手电光'],
    facts: ['F19'],
    publicText: '老周把助听器按了按，说起二楼楼梯口的一道光。',
    feedback: '老周看见 23:47 前后有手电光，没看清人。他可以在你出示合适证据后复核后门巡逻记录。',
  },
  ask_chen: {
    title: '问陈立言', location: 'hall', description: '询问 1998 年的补页和补签；要他指认早年空岗者，需已掌握值班表副页和可核证的事实。',
    aliases: ['问陈立言', '找陈立言', '陈立言', '问退休顾问', '问补页', '问补签', '追问空岗'],
    facts: ['F8b', 'F9b'],
    publicText: '老人慢慢放下茶杯，谈起当年补签的一页纸。',
    feedback: '陈立言说那一页确实是 1998 年补的。到阅览室找值班表副页，再带着能复核的材料追问。',
  },
  sign_route: {
    title: '表明或修改交接立场', location: 'hall', description: '为公开、脱敏公开、封存或销毁联署，或撤回自己的最后一份立场。',
    aliases: ['联署', '改签', '签署', '撤签', '撤回立场', '立场', '署名支持', '支持封存', '支持公开', '赞成脱敏'],
    auxiliary: true,
    publicText: '接收员在立场记录上添了一笔。',
    feedback: '已更新你的立场。窗口关闭前还可以改签，结局依据届时生效的签名与证据。',
  },
  inspect_dossier: {
    title: '查验原始签到册', description: '检查自己有权查看的原件，核对补页纸张、针脚、签名与档案编号。',
    aliases: ['检查原件', '查验原件', '看看原册', '查原册', '比对原件', '核对针脚', '翻看原簿', '查验订线', '检验原件纸张', '看原件内容'],
    facts: ['F8', 'F8b', 'F9'],
    publicText: '那册纸在灯下摊开，至少有一处纸张与整册不同。',
    feedback: '原册里有 1998 年的补页和不一致的订线。拿旧报道或补签证词复核，可以把差异变成证据链。',
  },
  verify_receipt: {
    title: '复核借阅凭条', location: 'reading', description: '用有权查看的匿名借阅凭条，通过公开渠道核实临时调阅编号。',
    aliases: ['复核签收联', '复核编号', '核验签收联', '查调阅编号', '查临时编号', '核实签收', '核对签收'],
    facts: ['F13'],
    publicText: '有人通过公开目录复核了一条临时调阅编号。',
    feedback: '编号核对上了。复核记录可留存，消息来源的记号或身份无需进入公开记录。',
  },
  take_item: {
    title: '取走可领取的证物', description: '选取场景中已可取得的实物。别人的持有物需要先请求或由对方转交。',
    aliases: ['取走', '拿走', '拿起', '收起', '收进包里', '先拿', '抢先拿'],
    auxiliary: true,
    feedback: '实物已记在你的持有记录里。其他人查看时会看到它已被取走。',
  },
  redact: {
    title: '脱敏证物', description: '确认后在可处理的实际证物上隐去姓名或联系方式，改变它可以证明的内容。',
    aliases: ['脱敏', '隐去姓名', '去掉电话', '遮住姓名', '涂掉联系方式', '隐去联系方式', '删去名字', '遮住联系页'],
    irreversible: true, auxiliary: true,
    publicText: '材料被整理成可公开的版本，隐私字段没有贴出来。',
    feedback: '敏感字段已去除。可以用这份材料陈述事实，完全公开或追责的材料要求则不同。',
  },
  share: {
    title: '共享查看', description: '让指定同伴看自己持有的证物，保留所有权。',
    aliases: ['共享', '给他看', '给她看', '给大家看', '拿给', '展示', '给同伴看', '让他看', '让她看', '出示给'],
    auxiliary: true,
    feedback: '已授予查看权，实物仍在你手里。共同证物可以用来复核。',
  },
  hand: {
    title: '转交证物', description: '把自己持有的具体证物交给指定同伴，由同伴决定实物后续处理。',
    aliases: ['转交', '递给', '交给', '交还', '递过去', '交予', '交到他手里', '交到她手里'],
    auxiliary: true,
    feedback: '实物交接已登记。接收人现在可以决定如何保管或交接。',
  },
  request: {
    title: '发出协作请求', description: '请求队友用专长协作或分享证物。请求只进入对方待回应事项。',
    aliases: ['请', '能否请', '请求', '让', '麻烦', '能不能帮我', '想请', '借看', '请他把', '请她把'],
    auxiliary: true,
    feedback: '请求已交给对方。需要由对方亲自回应才能继续。',
  },
  respond: {
    title: '回应互动', description: '由被请求的本人同意、拒绝、作答、出示、反问或提出交换条件。',
    aliases: ['我同意', '我答应', '我拒绝', '我愿意', '回应', '作为交换', '条件是', '我不答', '不方便出示', '我否认', '反问', '我愿意出示'],
    auxiliary: true,
    feedback: '你的回应已经记录。它只代表你本人。',
  },
  statement: {
    title: '说明行踪', description: '主动提出一条属于自己的行踪陈述，可以与他人证据对照。',
    aliases: ['我当时', '我那时', '我在', '我说我', '我的行踪', '我说明', '声明', '我当晚'],
    feedback: '这段陈述已经记下。你可以补充可被核对的地点或同伴。',
  },
  hide_item: {
    title: '藏起证物', description: '隐藏自己合法持有的实物，改变其他人能否找到它。',
    aliases: ['藏起', '藏进', '藏好', '把它藏', '掩藏', '悄悄收起来'],
    feedback: '证物已离开公开视线。后续调查仍可能循实际痕迹找到它。',
  },
  copy_item: {
    title: '制作留存件', description: '复制或抄写自己有权查看的具体材料，留下一份可共享的副本。',
    aliases: ['复制', '抄录', '抄一份', '做副本', '复印', '抄下', '留个备份', '复制留底'], auxiliary: true,
  },
  plant: {
    title: '转移嫌疑', description: '经手人可以转移自己持有的相关物证，留下可被追溯的搬动痕迹。',
    aliases: ['栽赃', '把复写纸放到', '塞进他包里', '塞进她包里', '把嫌疑引向'],
  },
  erase: {
    title: '抹去一处痕迹', description: '经手人可处理一处仍可接触的痕迹；已经留存的证据不会凭空消失。',
    aliases: ['抹除痕迹', '擦掉痕迹', '擦掉记录', '抹去痕迹'],
  },
  intercept: {
    title: '拦下原件', description: '经手人与实物持有人同地时，可公开尝试抢先取得原件。',
    aliases: ['截下原件', '拦下原件', '从他手上抢', '从她手上抢', '抢回原件'],
  },
  accelerate: {
    title: '催办窗口', description: '经手人可尝试催办并使截止提前，行为会引来注意。',
    aliases: ['催窗口', '催办窗口', '催促关窗', '催促接收员', '让窗口提前关闭'],
  },
  confess: {
    title: '坦白经手经过', description: '经手人可主动承认自己做过的事，公开已授权的动机和经过。',
    aliases: ['坦白', '承认调包', '我换了册子', '是我换的', '是我调包'],
  },
};

export const v2Endings: Readonly<Record<EndingId, V2Ending>> = {
  registered: {
    id: 'registered', title: '立案',
    text: '警车停在河滩上时，天已经蒙蒙亮。\n\n那册签到册被装进物证袋，编号比档案馆的更长。所有人做了笔录。警方说，案件会移交，会有人来问话。\n\n韩世平的办公室门锁着，灯亮了一整夜。',
    reveals: ['F1', 'F2', 'F3', 'F4', 'F4a', 'F4b', 'F5', 'F6', 'F7', 'F7a', 'F7b', 'F8', 'F8b', 'F9', 'F9b', 'F10', 'F10a', 'F10b', 'F12', 'F13', 'F14', 'F15', 'F16', 'F17', 'F18', 'F19'],
  },
  published: {
    id: 'published', title: '署名',
    text: '接收员把复核单念了一遍，念到第七个签名的时候停了一下。\n\n明早九点，封存令没有生效。三天后，《江城晚报》头版登出那篇报道，标题里有一个名字：周启明。两个月后，事故复查结论公布，韩世平被停职，案件移交。\n\n那册纸被放进另一个柜子，编号更长，封条是新的。谁涂掉了那道墨迹，仍无定论。',
    reveals: ['F1', 'F3', 'F4', 'F4a', 'F4b', 'F6', 'F7', 'F8', 'F9', 'F10'],
  },
  redacted: {
    id: 'redacted', title: '脱敏的黄昏',
    text: '接收员在公示栏贴出一张没有名字的复核单。\n\n第二天，全城都知道三十年前有一个人被要求替另一个人顶了岗。报纸没有给出名字。调查没有继续向前，馆长照常上班，只是再没有提起过那册档案。\n\n你们偶尔在馆门口遇见，谁都没有提那天晚上。',
    reveals: ['F6', 'F7', 'F8', 'F9'],
  },
  sealed: {
    id: 'sealed', title: '封条',
    text: '接收员把材料装进封袋，压了骑缝章，递过一张复勘编号。\n\n档案馆恢复照明。三十年的封存令从明早九点开始算。走出门时天还没亮，河滩上结着薄冰。\n\n那册纸睡着了。它会一直睡到 2056 年。',
    reveals: ['F1', 'F3'],
  },
  substituted: {
    id: 'substituted', title: '替身',
    text: '接收员在交接单上核对编号：S-0417，无误。\n\n柜里那册纸被登记为封存件，运走了。真正的册子再没有回到档案柜。系统里从头到尾没有出现过「调包」。\n\n三十年后有人来开封，会看到编号正确、纸张崭新的册子。',
    reveals: [],
  },
  ash: {
    id: 'ash', title: '纸灰',
    text: '纸浆机停下来的时候，库房里只剩除湿机的声音。\n\n有人试图留下什么，留下的东西不足以拼回那一页。第二天上午，封存令生效，一切照章办理。\n\n那晚在场的人各自写了一份情况说明。里面没有一份提到第七个签名。',
    reveals: [],
  },
  undetermined: {
    id: 'undetermined', title: '未决',
    text: '接收员把未完成的单子夹在台灯下。临时接收窗口关闭了。\n\n巡查铃响了两遍。你们走出大门，谁都没有回头看那口柜子。明早九点，封存令生效。\n\n三十年后，也许有人会查到那晚停下的手续。也许不会。',
    reveals: [],
  },
};

export const v2Scenario = {
  id: 'midnight-archive',
  version: 2,
  title: '午夜档案室 · 未署名',
  description: '停电后，应急灯照亮 S-0417 的封条。一册即将封存的档案出了问题。临时接收窗口在 00:32 关闭。',
  opening: 'archive' as const,
  openingText: '23:52，应急灯「咔」地跳起来。绿光照亮 S-0417 的柜位，封条编号 SL-0417，红纸黑字，贴得很正。门边的登记簿翻在最后一笔，旁边压着留底复写页，巡更钟纸带垂下一截。\n\n楼下是接收员的声音：「临时接收窗口已经开了。零点三十二分关。」\n\n明早九点，那册 1996 年的签到册将被封存三十年。今晚有人动过它。你们还有时间查证，也可以决定这件事应该以什么方式离开这栋楼。',
  minPlayers: 2,
  maxPlayers: 4,
  maxTurns: 8,
  minutesPerTurn: 4,
  locations: v2Locations,
  roles: v2Roles,
  endings: v2Endings,
} as const;
