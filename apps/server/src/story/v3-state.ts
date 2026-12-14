import type { V3NarrativeView } from '@night/shared';
import { v2Scenario, type FactId, type RoleId } from './v2-content.js';
import {
  evidenceDefinition, evidenceTitle, factText, initialV2, knows, roleName, roster, type Stance, type V2State,
} from './v2-state.js';
import {
  v3ActTitles, v3Cast, v3ClockLabels, v3DecisionLabels, v3FactTitles, v3Glossary, v3Intro, v3LocationCopy,
  v3ObjectNotes, v3Objectives, v3RoleBrief, v3StoryBackground,
} from './v3-content.js';

export interface V3Observation {
  id: string;
  turn: number;
  roleId: RoleId;
  text: string;
  public: boolean;
}

export interface V3State {
  version: 3;
  act: number;
  maxActs: number;
  world: V2State;
  observations: V3Observation[];
}

export const v3MaxActs = v3ActTitles.length;

export function initialV3(roles: RoleId[] = []): V3State {
  return {
    version: 3,
    act: 1,
    maxActs: v3MaxActs,
    world: initialV2('preset', roles, 'technician'),
    observations: [],
  };
}

export function v3TimeLabel(act: number) {
  return v3ClockLabels[Math.max(0, Math.min(v3ClockLabels.length - 1, act - 1))];
}

export function projectV3(
  state: V3State,
  viewer: RoleId | undefined,
  players: readonly { id: string; name: string; roleId: string | null; submitted: boolean }[],
  turn: number,
): V3NarrativeView {
  const world = state.world;
  const locationId = viewer ? world.locations[viewer] ?? 'archive' : 'archive';
  const profile = viewer ? v3RoleBrief[viewer] : {
    background: '你还没有选择角色。开局后，这里会写下只有你知道的往事。',
    goal: '与其他玩家一起查清被换掉的档案，并决定交接记录里该出现哪些名字。',
    specialty: '每名调查者都有不同的知识和顾虑。',
  };
  const notes = viewer ? (Object.keys(world.facts) as FactId[]).flatMap((id) => {
    if (!knows(world, viewer, id)) return [];
    return [{ id, title: v3FactTitles[id] ?? `发现 ${id}`, text: factText(world, id, world.facts[id]?.public !== true) }];
  }) : [];
  const items = viewer ? Object.entries(world.evidence).flatMap(([id, item]) => {
    if (item.destroyed || !(item.holder === viewer || item.viewers.includes(viewer))) return [];
    return [{
      id,
      title: evidenceTitle(id),
      text: [evidenceDefinition(id)?.source ?? '你从现场留下的材料',
        item.redacted ? '其中能指向具体人的信息已经被遮去。' : '',
        item.hidden && item.holder === viewer ? '你把它收了起来。' : ''].filter(Boolean).join(' '),
      mine: item.holder === viewer,
    }];
  }) : [];
  const playerRows = players.map((player) => {
    const role = player.roleId && player.roleId in v3RoleBrief ? player.roleId as RoleId : undefined;
    const visibleLocation = role ? world.locations[role] ?? null : null;
    const samePlace = role && viewer && world.locations[role] === world.locations[viewer];
    const knownDetails = role ? v3RoleBrief[role].relationships
      .filter(({ name }) => {
        if (!viewer || role === viewer || samePlace) return true;
        const other = Object.values(v2Scenario.roles).find((candidate) => candidate.name === name);
        return other ? knows(world, viewer, 'F9') || knows(world, viewer, 'F10') : false;
      })
      .map(({ name, text }) => `${name}：${text}`) : [];
    return {
      id: player.id,
      name: player.name,
      roleName: role ? roleName(role) : null,
      location: role && (samePlace || role === viewer) ? v2Scenario.locations[visibleLocation ?? 'archive'].title : null,
      submitted: player.submitted, publicProfile: role ? v2Scenario.roles[role].description : '尚未选择公开身份。',
      knownDetails,
    };
  });
  const npcRows = [
    {
      id: 'npc-guard', name: '老周', roleName: null,
      location: viewer && world.locations[viewer] === 'hall' ? '交接大厅' : null,
      submitted: false, publicProfile: '夜班保安，助听器常常调到最小。停电时曾看见二楼手电光。',
      knownDetails: ['老周说，灯灭前没有雷声。', '他记得楼道里有光，却没看清是谁。'],
    },
    {
      id: 'npc-archivist', name: '陈立言', roleName: null,
      location: viewer && world.locations[viewer] === 'hall' ? '交接大厅' : null,
      submitted: false, publicProfile: '退休档案顾问，1998 年曾参与补页。',
      knownDetails: ['他愿意谈补签，但不愿在公开场合指认当年的空岗者。'],
    },
  ];
  const stance = viewer ? world.stance[viewer] ?? null : null;
  const discovered = (id: FactId) => viewer ? knows(world, viewer, id) : false;
  const objectives = [
    discovered('F1') || discovered('F3') || discovered('F4a') ? '柜里的册子已经能确认被换过。继续找原件。' : v3Objectives[0],
    discovered('F6') || discovered('F7') ? '原件的位置已经浮出，继续补齐能复核的时间线。' : v3Objectives[1],
    stance ? '你已写下处理意见，窗口关闭前仍可修改。' : v3Objectives[2],
  ];
  if(state.act>=4){
    const remaining=state.maxActs-state.act+1;
    objectives.unshift('还有'+remaining+'次行动。'+(stance?'确认你的处理意见，问问同伴是否愿意共同签字。':'向同伴说明准备封存、脱敏还是公开。只有记录处理意见，窗口才能按你们的决定办理。'));
  }
  const openQuestions = [
    discovered('F9') ? '谁让死者替活人背了记录？' : '旧事故里被涂掉的名字是谁？',
    discovered('F7') ? '谁有权把 D-09 送进待销毁通道？' : '被换下的原件还在馆里吗？',
    discovered('F11') ? '捐赠人的身份如何保护？' : '借阅凭条为什么会落到记者手里？',
  ];
  return {
    act: state.act,
    maxActs: state.maxActs,
    timeLabel: v3TimeLabel(state.act),
    locationId,
    locationName: v2Scenario.locations[locationId].title,
    storyBackground: v3StoryBackground,
    cast: v3Cast.map((person) => ({ name: person.name, blurb: person.blurb })),
    objects: (v3ObjectNotes[locationId] ?? []).map((item) => ({ name: item.name, note: item.note })),
    opening: turn === 0 ? v3Intro : v3LocationCopy[locationId],
    role: {
      background: profile.background,
      goal: profile.goal,
      specialty: profile.specialty,
      secret: viewer ? v3RoleBrief[viewer].secret : '选择角色后，你会记起一件不愿公开的往事。',
      relationships: viewer ? v3RoleBrief[viewer].relationships.map((relationship) => ({
        name: relationship.name,
        text: relationship.text,
        revealed: (() => {
          const other = Object.values(v2Scenario.roles).find((candidate) => candidate.name === relationship.name);
          if (!other || other.id === viewer) return true;
          return world.locations[other.id] === world.locations[viewer]
            || knows(world, viewer, 'F9') || knows(world, viewer, 'F10');
        })(),
      })) : [],
    },
    objectives,
    openQuestions,
    glossary: [...v3Glossary],
    notes,
    items,
    people: [...playerRows, ...npcRows],
    decision: stance as Stance | null,
  };
}

export function v3DecisionText(value: Stance | null) {
  return value ? v3DecisionLabels[value] : null;
}

export function v3Roster(state: V3State) {
  return roster(state.world);
}

export function epilogueV3(state: V3State, role: RoleId, endingId: string) {
  const world = state.world;
  const known = (id: FactId) => knows(world, role, id);
  const decision = world.stance[role] ? v3DecisionLabels[world.stance[role]!] : '没有写下最后的处理意见';
  const personal = {
    archivist: known('F14')
      ? '你最终说清了副联上的空白只是漏签，而不是换掉档案的证据。那支笔和你当时被叫走的原因，终于被放回同一段时间里。'
      : '你查过柜前和登记簿，却没来得及把自己的疏失完整说出来。第二天，那份空白仍会跟着你的名字。',
    reporter: known('F9')
      ? '你拿到了能经得起复核的旧案材料，也没有把那位消息来源写进稿子。你离开时，口袋里还留着那张没有单位章的签收联。'
      : '你看见过旧报道里的名字，却没拿到足够扎实的第二条证据。稿子还开着，光标停在第一段。',
    technician: known('F1') || known('F2')
      ? '备用记录和配电箱终于说明了先后：灯不是在黑暗里顺手关掉的，柜门先开过。你把那页时间线收进自己的记录。'
      : '你查了设备，却没有把两条时间线对上。父亲留下的那封信仍然没有答案，只是不再像今晚刚开始时那样沉。',
    volunteer: known('F11')
      ? '你始终没有让捐赠人的姓名和电话进入公开材料。有人会读到那页纸，但不会顺着它找到她家。'
      : '你一直留意着捐赠人的信息，却没有真正接近那页联系页。走出档案馆时，你还是忍不住回头看了一眼。',
  }[role];
  const outcome = endingId === 'sealed'
    ? '封存手续完成了。那册纸被重新装袋，门在天亮前锁上。'
    : endingId === 'published'
      ? '材料没有留在柜子里。几天后，旧事故的名字重新出现在报纸上。'
      : endingId === 'redacted'
        ? '公开材料留下了一段没有名字的证词，能说的话和不能说的事被分在两边。'
        : endingId === 'registered'
          ? '警方的车辆停在河滩边，后续不再由你们决定。'
          : endingId === 'ash'
            ? '能烧掉的那部分变成了纸灰，剩下的只在校对记录和人的记忆里。'
            : '窗口在 00:32 关闭，交接文件没有写完。';
  return [personal, outcome, `你最后的选择是：${decision}。`].join('\n\n');
}
