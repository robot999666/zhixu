import { Pressable, Thread, numbers, vibrate } from './Interaction';
import { LockKeyhole, UserRound } from 'lucide-react-native';
import { amber, Motif, paletteFor, tapped, tick, Tour } from './StoryDesign';
import { useEffect, useRef, useState } from 'react';
import {
   Alert, Animated, ImageBackground, Keyboard, KeyboardAvoidingView, Platform,  ScrollView, StyleSheet, Text, TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import {
  ArrowUp, BookOpen, ChevronDown, ChevronRight, Clock3, Eye, Hand, MessageCircle, NotebookText,
  Package, Send, Sparkles, Users,
} from 'lucide-react-native';
import {
  actArchiveSchema, actionResponseSchema, archiveNeedsConfirmation, archiveOperation, snapshotSchema,
  type ActArchive, type QuickPhraseId, type RoomComment, type RoomSnapshot, type StickerId,
} from '@night/shared';
import { privateStorage } from './api';
import { Banner, Body, Button, IconButton, Meta, SectionTitle, Segment, Sheet, Surface, ThemeProvider, Title, scriptPalette as colors, styles } from './ui';
import { message, useSession } from './session';

const narrativeDraftKey = 'zhixu.narrativeDraft.v1';
const archiveScene = require('../assets/archive-scene.png');
const scriptColors = colors;
const quickPhrases: readonly { id: QuickPhraseId; label: string }[] = [
  { id: 'agree', label: '我同意' },
  { id: 'wait', label: '等一下' },
  { id: 'hold', label: '先别碰' },
  { id: 'here', label: '我到了' },
  { id: 'noticed', label: '我有发现' },
  { id: 'submit', label: '快提交，时间要到了' },
  { id: 'ready', label: '我已就绪' },
  { id: 'thanks', label: '辛苦了' },
  { id: 'question', label: '这里不对' },
  { id: 'disagree', label: '我不同意' },
];
const stickers: readonly { id: StickerId; emoji: string; label: string }[] = [
  { id: 'received', emoji: '📎', label: '收到' },
  { id: 'waiting', emoji: '⏳', label: '再等等' },
  { id: 'clue', emoji: '🔎', label: '发现了' },
  { id: 'hurry', emoji: '⏰', label: '来不及了' },
  { id: 'confused', emoji: '〰️', label: '有点不对' },
  { id: 'agree', emoji: '🕯️', label: '同意' },
  { id: 'refuse', emoji: '🚫', label: '先不要' },
  { id: 'tired', emoji: '🫖', label: '喘口气' },
  { id: 'look', emoji: '👀', label: '看这边' },
  { id: 'quiet', emoji: '🤫', label: '先别声张' },
  { id: 'warning', emoji: '⚠️', label: '小心' },
  { id: 'done', emoji: '✅', label: '好了' },
];

type Draft = { roomId: string; turn: number; text: string; requestId?: string };

function useCountdown(room: RoomSnapshot, receivedAt: number) {
  const [now, setNow] = useState(Date.now);
  const anchor = useRef({ room, receivedAt });
  if (anchor.current.room !== room) anchor.current = { room, receivedAt };
  const arrival = anchor.current.receivedAt;
  const offset = room.serverTime - arrival;
  useEffect(() => {
    if (!room.deadline || room.phase !== 'COLLECTING') return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [room.deadline, room.phase, offset]);
  return room.phase === 'COLLECTING' && room.deadline
    ? Math.max(0, Math.ceil((room.deadline - Math.max(now, arrival) - offset) / 1_000))
    : 0;
}

function useNarrativeDraft(room: RoomSnapshot) {
  const [draft, setDraft] = useState<Draft>({ roomId: room.id, turn: room.turn, text: '' });
  const latest = useRef(draft);
  latest.current = draft;
  useEffect(() => {
    let active = true;
    void privateStorage.get(narrativeDraftKey).then((value) => {
      if (!active || !value) return;
      try {
        const saved = JSON.parse(value) as Draft;
        if (saved.roomId === room.id && saved.turn === room.turn && typeof saved.text === 'string') {
          setDraft(saved);
        }
      } catch { /* Ignore an interrupted local write. */ }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [room.id, room.turn]);
  useEffect(() => {
    const timer = setTimeout(() => void privateStorage.set(narrativeDraftKey, JSON.stringify(draft)).catch(() => undefined), 250);
    return () => clearTimeout(timer);
  }, [draft]);
  const update = (text: string, requestId = text===draft.text ? draft.requestId : undefined) => setDraft({
    roomId: room.id, turn: room.turn, text, ...(requestId ? { requestId } : {}),
  });
  return {
    draft: draft.turn===room.turn && draft.roomId===room.id ? draft : {...draft, text:'',requestId:undefined}, update,
    clear: () => setDraft({ roomId: room.id, turn: room.turn, text: '' }),
  };
}

function commentSummary(comment: RoomComment) {
  if (comment.kind === 'sticker') {
    const sticker = stickers.find(({ id }) => id === comment.stickerId);
    return `${sticker?.emoji ?? '💬'} ${sticker?.label ?? comment.text}`;
  }
  if (comment.kind === 'nudge') return comment.text;
  return comment.text;
}

function CommentLine({ comment, mine }: { comment: RoomComment; mine: boolean }) {
  return <View style={[n.commentLine, mine && n.commentMine]}>
    <View style={n.commentHead}>
      <Text style={n.commentName}>{comment.userName}{mine ? ' · 我' : ''}</Text>
      <Meta>{new Date(comment.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</Meta>
    </View>
    <Text style={[n.commentText, comment.kind === 'nudge' && n.commentNudge]}>{commentSummary(comment)}</Text>
  </View>;
}

function StoryTurn({ event, latest }: { event: RoomSnapshot['history'][number]; latest: boolean }) {
  const privateText = event.ownResult?.text ?? event.ownFeedback?.text;
  return <View style={[n.storyTurn, latest && n.storyTurnLatest]}>
    <Meta color={colors.gold}>{event.scene}</Meta>
    {event.text.split(/\n{2,}/u).map((paragraph, index) =>
      <Text key={index} selectable style={n.storyText}>{paragraph}</Text>)}
    {!!privateText && <View style={n.privateNote}>
      <View style={n.privateHead}><Eye size={14} color={colors.gold} /><Text style={n.privateLabel}>只有你知道</Text></View>
      <Text selectable style={n.privateText}>{privateText}</Text>
      {event.ownResult?.degraded && <Text style={n.privateLabel}>本次由本地规则推演</Text>}
    </View>}
    {event.ownClues.map((clue) => <View key={clue.id} style={n.clueNote}>
      <Text style={n.clueTitle}>{clue.title}</Text>
      <Text style={n.privateText}>{clue.text}</Text>
    </View>)}
  </View>;
}

export function NarrativeRoom({
  room, receivedAt, error, retry, onRecap,
}: {
  room: RoomSnapshot; receivedAt: number; error: string; retry: () => void; onRecap: () => void;
}) {
  const auth = useSession();
  const client = useQueryClient();
  const seconds = useCountdown(room, receivedAt);
  const { draft, update, clear } = useNarrativeDraft(room);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [recordTab, setRecordTab] = useState<'now' | 'acts' | 'people' | 'clues'>('now');
  const [selectedAct, setSelectedAct] = useState<number | null>(null);
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  const [lastSeenComment, setLastSeenComment] = useState(0);
  const [commentDraft, setCommentDraft] = useState('');
  const [accepted, setAccepted] = useState<{ turn: number; text: string } | null>(null);
  const locked = useRef(false);
  const feed = useRef<ScrollView>(null);
  const submitted = room.myAction ?? (accepted?.turn === room.turn ? accepted.text : null);
  const resolving = room.phase === 'RESOLVING';
  const ended = room.phase === 'ENDED';
  const canWrite = !submitted && !resolving && !ended && seconds > 0;
  const comments = room.comments ?? [];
  const nudgedThisTurn = new Set(comments.filter((comment) =>
    comment.turn === room.turn && comment.kind === 'nudge' && comment.userId === room.viewerId)
    .flatMap((comment) => comment.targetId ? [comment.targetId] : []));
  const latestComment = comments.at(-1);
  const unread = comments.filter((comment) => comment.id > lastSeenComment && comment.userId !== room.viewerId).length;
  const collected = room.players.filter(({ submitted }) => submitted).length;
  const awaiting = room.players.filter(({ submitted }) => !submitted);
  const latest = room.history.at(-1);
  const earlier = room.history.slice(0, -1);
  const [extra, setExtra] = useState<{ turn: number; id: string; verb: '加入' | '调查' | '追查'; detail: string }>();
  const attached = extra?.turn === room.turn ? extra : undefined;
  const quest = attached && (attached.verb + '支线 #' + attached.id +
    (attached.verb === '加入' ? '' : '：' + attached.detail.trim()));
  const [showEarlier, setShowEarlier] = useState(false);
  const narrative = room.v3;
  const train = room.scriptId === 'line-two';
  const stops = ['● ━━ ○ ━━ ○','○ ━━ ● ━━ ○','○ ━━ ○ ━━ ●'][(room.turn-1)%3];
  useEffect(() => {
    if (room.turn > 1) feed.current?.scrollTo({y:0,animated:false});
  }, [room.turn]);
  const chapter = train || room.scriptId === 'reunion';
  const palette = paletteFor(room.scriptId);
  const accent = palette.accent;
  const [secretOpen, setSecretOpen] = useState(false);
  const inputHeight = useRef(new Animated.Value(44)).current;
  const resize = (height:number) => Animated.timing(inputHeight,{
    toValue:Math.min(112,Math.max(44,Math.ceil(height))),duration:115,useNativeDriver:false
  }).start();
  useEffect(()=>{if(!draft.text)inputHeight.setValue(44);},[draft.text,inputHeight]);
  const root = useRef<View>(null);
  const profile = useRef<View>(null);
  const clock = useRef<View>(null);
  const discussion = useRef<View>(null);
  const composer = useRef<View>(null);
  const suggestions = room.scene.hints?.length ? room.scene.hints :
    room.turn<=2 ? ['仔细检查柜门上的封条','翻查今晚的借阅凭条','询问同伴停电前看见了什么'] :
    room.turn<=4 ? ['核对门禁记录的时间','寻找原册留下的痕迹','比对借阅凭条和复写页'] :
    ['与同伴核对已有的证据','向窗口询问交接要求','整理材料，说明我的决定'];
  const archivedAct = useQuery({
    queryKey: ['act', auth.session?.userId, room.id, selectedAct],
    queryFn: ({ signal }) => auth.request(`/rooms/${room.id}/acts/${selectedAct}`, actArchiveSchema, undefined, signal),
    enabled: !!selectedAct,
  });

  // Native WindowInsets resize the available space, including IME candidate rows.
  const [compact, setCompact] = useState(false);
  const [short, setShort] = useState(false);
  useEffect(() => {
    if (commentsOpen && comments.length) setLastSeenComment(comments.at(-1)!.id);
  }, [comments.length, commentsOpen]);

  function refresh() {
    void client.invalidateQueries({ queryKey: ['room', room.viewerId, room.id] });
  }

  const sendAction = useMutation({
    mutationFn: async ({ text, confirmed }: { text: string; confirmed?: boolean }) => {
      const requestId = draft.turn===room.turn && draft.requestId ? draft.requestId : randomUUID();
      update(text, requestId);
      await auth.request('/rooms/' + room.id + '/action', actionResponseSchema, {
        turn: room.turn, requestId, text, confirmed, quest,
      });
      return { requestId, text };
    },
    onSuccess: (_, variables) => {
      setAccepted({ turn: room.turn, text: variables.text });
      Keyboard.dismiss();
      refresh();
    },
  });

  const sendComment = useMutation({
    mutationFn: (body:
      | { kind: 'text'; text: string; requestId: string }
      | { kind: 'quick'; quickId: QuickPhraseId; requestId: string }
      | { kind: 'sticker'; stickerId: StickerId; requestId: string }
      | { kind: 'nudge'; targetId: string; requestId: string }) =>
      auth.request('/rooms/' + room.id + '/comments', snapshotSchema, body),
    onSuccess: (next) => {
      client.setQueryData(['room', room.viewerId, room.id], next);
      setCommentDraft('');
      setLastSeenComment(next.comments?.at(-1)?.id ?? lastSeenComment);
    },
  });

  function submitAction() {
    const text = draft.text.trim();
    if (!text || !canWrite || locked.current || sendAction.isPending) return;
    if (attached && attached.verb !== '加入' && !attached.detail.trim()) {
      const notice = '请填写调查行动，或取消附带调查后再提交。';
      if (Platform.OS === 'web') window.alert(notice);
      else Alert.alert('调查尚未填写', notice);
      return;
    }
    const send = (confirmed?: boolean) => {
      locked.current = true;
      void sendAction.mutateAsync({ text, confirmed }).then(() => clear()).catch(() => undefined)
        .finally(() => { locked.current = false; });
    };
    if (chapter ? !/刷票|离场|坦白|承认|拨动|公开/.test(text) : !archiveNeedsConfirmation(text)) {
      send();
      return;
    }
    const operation = chapter ? null : archiveOperation(text);
    const warning = operation === 'police' ? '报警会提前结束本局。确定报警吗？'
      : operation === 'submit' ? '原件提交后不能取回。确定提交给窗口吗？'
      : operation === 'destroy' ? '销毁原件后无法恢复。确定销毁吗？'
      : '这次选择可能公开秘密或改变结局。确定要这样做吗？';
    if (Platform.OS === 'web') {
      if (window.confirm(warning)) send(true);
      return;
    }
    Alert.alert('这件事会留下代价', warning, [
      { text: '再想想', style: 'cancel' },
      { text: '确定执行', style: 'destructive', onPress: () => send(true) },
    ]);
  }

  function sendTextComment() {
    const text = commentDraft.trim();
    if (!text || sendComment.isPending) return;
    sendComment.mutate({ kind: 'text', text, requestId: randomUUID() });
  }

  const time = narrative?.timeLabel ?? room.v3?.timeLabel ?? '23:52';
  const place = narrative?.locationName ?? room.v3?.locationName ?? room.scene.title;
  const myPlayer = room.players.find(({ id }) => id === room.viewerId);
  const myRoleName = myPlayer?.roleId ? room.roles.find((role) => role.id === myPlayer.roleId)?.name ?? null : null;
  const identityLabel = '我的档案 · '+(myRoleName ?? myPlayer?.name ?? '角色');
  const decisionLabel = narrative?.decision ? {
    publish: '公开完整记录与姓名',
    redacted: '公开事实，但隐去受保护身份',
    seal: '封存原件（封存令如期生效）',
    destroy: '销毁那份敏感材料',
  }[narrative.decision] : null;

  return <ThemeProvider value={palette}>
    <View ref={root} onLayout={({nativeEvent:{layout}})=>{setCompact(layout.height<375);setShort(layout.height<215);}} collapsable={false} style={styles.flex}>
    <KeyboardAvoidingView style={styles.flex}
      enabled={Platform.OS === 'ios'} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[n.sceneBar,short && {display:'none'},{backgroundColor:palette.canvas,borderBottomColor:palette.border}]}>
        <View style={n.sceneTop}>
          <Pressable ref={profile} collapsable={false} accessibilityRole="button" accessibilityLabel={identityLabel}
            onPress={() => { tick(); setRecordTab('now'); setSelectedAct(null); setSelectedPerson(null); setRecordsOpen(true); }}
            style={({ pressed }) => [n.identityChip, pressed && styles.pressed]}>
            <UserRound size={16} color={amber} />
            <Text numberOfLines={1} style={n.identityText}>{identityLabel}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="查看线索和随身物品"
            onPress={()=>{tick();setRecordTab('clues');setRecordsOpen(true);}} style={{padding:10,marginLeft:'auto'}}>
            <Package color={accent} size={19}/>
          </Pressable>
          <View ref={clock} collapsable={false} style={n.timer}>
            {resolving ? <Thread compact color={accent}/> : <Clock3 size={15} color={seconds < 30 ? colors.error : colors.dim} />}
            <Text style={[n.timerText, seconds < 30 && !resolving && { color: colors.error }]}>
              {ended ? '已结束' : resolving ? '结算中' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
            </Text>
          </View>
        </View>
        {!compact && <View style={n.sceneLine}>
          <Text style={[n.sceneKicker, chapter && {color:accent}]}>第 {narrative?.act ?? room.turn} 幕 · {time}</Text>
          <Text numberOfLines={1} style={n.scenePlace}>{place}</Text>
        </View>}
        {!compact && !!narrative && !ended && <Pressable accessibilityRole="button" accessibilityState={{expanded:secretOpen}}
          onPress={()=>{tick();setSecretOpen(!secretOpen);}} style={({pressed})=>[n.secret,pressed&&tapped]}>
          <View style={styles.row}>
            <LockKeyhole size={13} color={amber}/>
            <Text style={n.lockText}>仅你知道</Text>
            <Text style={{flex:1,color:'#F4DDB4',fontSize:12}} numberOfLines={1}>{secretOpen?'隐藏任务':narrative.role.goal}</Text>
            <ChevronDown size={14} color={amber} style={{transform:[{rotate:secretOpen?'180deg':'0deg'}]}}/>
          </View>
          {secretOpen && <Text style={n.secretDetail}>{narrative.role.secret}{'\n'}{narrative.role.goal}</Text>}
        </Pressable>}
      </View>

      <ImageBackground source={chapter ? undefined : archiveScene} resizeMode="cover" style={styles.flex} imageStyle={n.feedBackdropImage}>
        <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
          colors={train ? [(narrative?.act??1)>2?'#15333C':'#214651','#102830','#081319'] : chapter ? ['#563926','#302016','#1C1511'] : ['rgba(14,21,18,0.80)', 'rgba(14,21,18,0.93)', 'rgba(14,21,18,0.98)']} locations={[0, 0.55, 1]} />
        {chapter && <><Motif id={room.scriptId}/>
          <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill} colors={[palette.canvas+'1C',palette.canvas+'77',palette.canvas+'00']} locations={[0,0.45,1]}/>
        </>}
        <ScrollView ref={feed} contentContainerStyle={n.feed} keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag">
          <Banner message={error} retry={retry} />
          {!room.history.length && <View style={n.opening}>
            {!chapter && <Text style={n.openingTitle}>{room.scene.title}</Text>}
            {room.scene.description.split(/\n{2,}/u).map((paragraph, index) =>
              <Text key={index} selectable style={n.openingText}>{paragraph}</Text>)}
          </View>}

          {earlier.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: showEarlier }}
            onPress={() => setShowEarlier(!showEarlier)} style={n.earlierToggle}>
            <Text style={n.earlierLabel}>{showEarlier ? '收起前情' : `回看前 ${earlier.length} 次行动`}</Text>
            <ChevronDown size={17} color={colors.dim} style={{ transform: [{ rotate: showEarlier ? '180deg' : '0deg' }] }} />
          </Pressable>}
          {showEarlier && earlier.map((event) => <StoryTurn key={event.turn} event={event} latest={false} />)}
          {latest && <StoryTurn event={latest} latest />}

          {room.dynamicWorld?.events.filter(event =>
            event.participants && (event.status === 'active' || event.turn + 3 >= room.turn),
          ).map(event => {
            const role = room.players.find(player => player.id === room.viewerId)?.roleId;
            const joined = !!role && event.participants!.includes(role);
            const active = event.status === 'active';
            const label = active ? (joined ? '填写调查行动' : '加入调查')
              : event.followUp ? '追查新方向' : undefined;
            function prepareAction() {
              tick();
              setExtra(attached?.id === event.id ? undefined : {
                turn: room.turn, id: event.id, verb: !active ? '追查' : joined ? '调查' : '加入',
                detail: active ? '' : event.followUp ?? '',
              });
            }
            const status = active ? '调查中 · ' + event.participants!.length + ' 人参与 · 第 ' +
              (event.expiresAt - 1) + ' 回合结束'
              : event.status === 'completed' ? '已完成' : event.status === 'expired' ? '已过期' : '已结束';
            return <View key={event.id} style={[n.opening, { gap: 6 }]}>
              <Text style={{ color: accent, fontWeight: '700' }}>{status}</Text>
              <Text style={n.openingTitle}>{event.title}</Text>
              <Text style={n.openingText}>{event.objective}</Text>
              {event.clues.map(clue => <Text key={clue} style={n.openingText}>辅助线索 · {clue}</Text>)}
              {!!event.followUp && <Text style={n.openingText}>后续调查 · {event.followUp}</Text>}
              {canWrite && attached?.id === event.id && <>
                <Meta color={accent}>随本轮行动一起提交，不占用主行动</Meta>
                {attached.verb !== '加入' && <TextInput accessibilityLabel="附带调查行动"
                  value={attached.detail} maxLength={220} placeholder="我打算怎样调查……"
                  onChangeText={detail => setExtra({ ...attached, detail })}
                  placeholderTextColor={palette.muted} selectionColor={accent}
                  style={[n.input, { backgroundColor: palette.raised, borderRadius: 12, paddingHorizontal: 12 }]} />}
              </>}
              {canWrite && label && <Pressable accessibilityRole="button" accessibilityState={{ selected: attached?.id === event.id }}
                onPress={prepareAction} style={({ pressed }) => [n.earlierToggle, pressed && tapped]}>
                <Text style={n.earlierLabel}>{attached?.id === event.id ? '取消附带调查' : label}</Text>
              </Pressable>}
            </View>;
          })}

          {chapter && narrative && !room.outcome && <View style={{gap:9,paddingVertical:14}}>
            <Text style={{...numbers,color:accent,fontSize:16,fontWeight:'700'}}>{train?stops+'   ':'✉   '}{room.scene.title}</Text>
            {narrative.objectives.map(x=><Text key={x} style={{...numbers,color:colors.text,fontSize:15,lineHeight:24}}>{x}</Text>)}
            <Text style={{color:colors.muted,lineHeight:21}}>{narrative.openQuestions[0]}</Text>
          </View>}
          {canWrite && <View style={{gap:7}}>
            <Meta color={accent}>轻触填入，也可以自己写</Meta>
            {suggestions.map(x=><Pressable accessibilityRole="button" key={x} onPress={()=>{tick();update(x);}}
              style={({pressed})=>[n.suggestion,{backgroundColor:palette.raised},pressed&&tapped]}>
              <Text style={{...numbers,color:accent,fontSize:15,lineHeight:22,flex:1}}>{x}</Text><ArrowUp size={15} color={accent} style={{transform:[{rotate:'45deg'}]}}/>
            </Pressable>)}
          </View>}
          {submitted && !ended && (chapter || !latest?.ownAction) && <View style={n.waitingNote}>
            <Text style={n.waitingKicker}>你已经写下了</Text>
            <Text style={n.waitingText}>{submitted}</Text>
            <Text style={n.waitingMeta}>{resolving ? '现在轮到现场回应。' : `还有 ${awaiting.length} 位玩家在写。`}</Text>
          </View>}

          {room.outcome && <View style={n.ending}>
            <Meta color={colors.gold}>{room.scriptTitle} · 尾声</Meta>
            <Text style={n.openingTitle}>{room.outcome.title}</Text>
            {room.outcome.text.split(/\n{2,}/u).map((paragraph, index) =>
              <Text key={index} selectable style={n.openingText}>{paragraph}</Text>)}
          </View>}
        </ScrollView>
      </ImageBackground>

      <View style={[n.bottom,{backgroundColor:palette.canvas,borderTopColor:palette.border}]}>
        {!compact && <Pressable ref={discussion} collapsable={false} accessibilityRole="button" onPress={() => setCommentsOpen(true)}
          style={({ pressed }) => [n.commentDock, pressed && styles.pressed]}>
          <MessageCircle size={17} color={unread ? colors.gold : colors.dim} />
          <Text numberOfLines={1} style={n.commentDockText}>
            大家说{latestComment ? ' · '+latestComment.userName+'：'+commentSummary(latestComment) : ''}
          </Text>
          {!ended && <Text style={{color:palette.accent,fontSize:12,fontVariant:['tabular-nums']}}>{collected}/{room.capacity} 人已写</Text>}
          {unread > 0 && <View style={n.unread}><Text style={n.unreadText}>{unread}</Text></View>}
          <ChevronRight size={16} color={colors.dim} />
        </Pressable>}

        {ended ? <Button label="查看对局回顾" icon={BookOpen} onPress={onRecap} />
          : submitted || resolving ? <View style={n.quietStatus}>
            {resolving ? <Thread color={accent} stage={room.scriptId}/> : <Text style={n.quietStatusText}>行动已提交，等待其他玩家</Text>}
          </View>
          : <View ref={composer} collapsable={false} style={[n.composer,{backgroundColor:palette.panel}]}>
            <View style={{flex:1}}>
              <Text accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden
                style={[n.input,{position:'absolute',opacity:0,width:'100%'}]}
                onLayout={({nativeEvent})=>resize(nativeEvent.layout.height)}>{draft.text+'\u200b'}</Text>
              <Animated.View style={{height:inputHeight,maxHeight:short?68:112}}><TextInput value={draft.text} onChangeText={update} multiline maxLength={500} editable={canWrite}
                placeholder={attached ? '写下主行动 · 已附调查' : '我想……'} placeholderTextColor={palette.muted} selectionColor={accent}
                style={[n.input,{height:'100%',maxHeight:short?68:112}]} accessibilityLabel="写下本轮行动"
                onFocus={() => {setSecretOpen(false);setTimeout(() => feed.current?.scrollToEnd({ animated: true }), 120);}} /></Animated.View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="提交行动" disabled={!draft.text.trim() || sendAction.isPending}
              onPress={()=>{vibrate(true);submitAction();}} style={({ pressed }) => [n.send,{backgroundColor:accent}, (!draft.text.trim() || sendAction.isPending) && n.sendDisabled, pressed && tapped]}>
              {sendAction.isPending ? <Thread compact color={colors.ink}/>
                : <ArrowUp size={20} color={colors.ink} strokeWidth={2.4} />}
            </Pressable>
          </View>}
        {!!sendAction.error && <Text style={n.inlineError}>{message(sendAction.error)}</Text>}
      </View>
    </KeyboardAvoidingView>
    {canWrite && <Tour root={root} targets={[profile,clock,discussion,composer]}/>}
    </View>

    <Sheet visible={commentsOpen} title="大家说" onClose={() => setCommentsOpen(false)}>
      <View style={n.commentTools}>
        <Meta color={colors.gold}>{comments.length ? `${comments.length} 条现场交流` : '还没有人说话'}</Meta>
        <Meta>这些消息不会代替正式行动</Meta>
      </View>
      {comments.length ? comments.map((comment) => <CommentLine key={comment.id} comment={comment} mine={comment.userId === room.viewerId} />)
        : <Text style={n.emptyComment}>想提醒队友、交换判断，或者只是说一句“我在”，都可以从这里开始。</Text>}
      {ended ? <Text style={n.commentReadOnly}>对局已经结束，这里的讨论保留为只读记录。</Text> : <>
      <Text style={n.sectionLabel}>快捷说一句</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={n.quickRow} keyboardShouldPersistTaps="handled">
        {quickPhrases.map(({ id, label }) => <Pressable key={id} accessibilityRole="button" disabled={sendComment.isPending}
          onPress={() => sendComment.mutate({ kind: 'quick', quickId: id, requestId: randomUUID() })}
          style={({ pressed }) => [n.quickChip, pressed && styles.pressed]}>
          <Text style={n.quickText}>{label}</Text>
        </Pressable>)}
      </ScrollView>
      <Text style={n.sectionLabel}>表情</Text>
      <View style={n.stickerGrid}>
        {stickers.map(({ id, emoji, label }) => <Pressable key={id} accessibilityRole="button"
          accessibilityLabel={label} disabled={sendComment.isPending}
          onPress={() => sendComment.mutate({ kind: 'sticker', stickerId: id, requestId: randomUUID() })}
          style={({ pressed }) => [n.sticker, pressed && styles.pressed]}>
          <Text style={n.stickerEmoji}>{emoji}</Text><Text style={n.stickerLabel}>{label}</Text>
        </Pressable>)}
      </View>
      {!!awaiting.length && room.phase === 'COLLECTING' && <>
        <Text style={n.sectionLabel}>轻轻催一下</Text>
        <View style={n.nudgeRow}>{awaiting.map((player) => <Pressable key={player.id} accessibilityRole="button"
          disabled={sendComment.isPending || nudgedThisTurn.has(player.id)}
          onPress={() => sendComment.mutate({ kind: 'nudge', targetId: player.id, requestId: randomUUID() })}
          style={({ pressed }) => [n.nudgeChip, nudgedThisTurn.has(player.id) && styles.inactive, pressed && styles.pressed]}>
          <Hand size={14} color={colors.gold} /><Text style={n.nudgeText}>{nudgedThisTurn.has(player.id) ? `已提醒 ${player.name}` : `催 ${player.name}`}</Text>
        </Pressable>)}</View>
      </>}
      <View style={n.commentInputRow}>
        <TextInput value={commentDraft} onChangeText={setCommentDraft} maxLength={160} placeholder="写一句给房间里的大家"
          placeholderTextColor={colors.dim} selectionColor={colors.gold} style={n.commentInput}
          onSubmitEditing={sendTextComment} returnKeyType="send" />
        <IconButton icon={Send} label="发送评论" disabled={!commentDraft.trim() || sendComment.isPending} onPress={sendTextComment} />
      </View>
      </>}
      {!!sendComment.error && <Text style={n.inlineError}>{message(sendComment.error)}</Text>}
    </Sheet>

    <Sheet visible={recordsOpen} title={identityLabel} onClose={() => setRecordsOpen(false)}>
      <Segment options={[
        { value: 'now', label: '此刻' }, { value: 'acts', label: '前幕' },
        { value: 'people', label: '人物' }, { value: 'clues', label: '线索' },
      ]} value={recordTab} onChange={(value) => {
        setRecordTab(value);
        setSelectedAct(null);
        setSelectedPerson(null);
      }} />
      {recordTab === 'now' && <>
        <SectionTitle>我的身份</SectionTitle>
        <Surface>
          <View style={n.sectionHead}><NotebookText size={18} color={colors.gold} /><Title>{myRoleName ?? '我的角色'}</Title></View>
          <Body>{narrative?.role.background ?? room.roleBrief?.background}</Body>
          <View style={n.rule} />
          <Meta color={colors.gold}>你想守住的事</Meta><Body>{narrative?.role.goal ?? room.roleBrief?.goal}</Body>
          {!!narrative?.role.secret && <><View style={n.rule} /><Meta color={colors.gold}>只有你知道</Meta><Body>{narrative.role.secret}</Body></>}
          {!!narrative?.role.specialty && <><View style={n.rule} /><Meta color={colors.gold}>{chapter?'你的身份':'你擅长'}</Meta><Body>{narrative.role.specialty}</Body></>}
          {!!decisionLabel && <><View style={n.rule} /><Meta color={colors.gold}>你现在的决定</Meta><Body>{decisionLabel}</Body></>}
        </Surface>
        <SectionTitle>剧情背景</SectionTitle>
        <Surface><Body>{narrative?.storyBackground ?? room.scene.description}</Body></Surface>
        <SectionTitle>登场人物</SectionTitle>
        <Surface>
          {narrative?.cast.length ? narrative.cast.map((person) => <View key={person.name} style={n.castRow}>
            <Text style={n.recordTitle}>{person.name}</Text><Text style={n.recordText}>{person.blurb}</Text>
          </View>) : <Body muted>尚未获取登场人物简报。</Body>}
        </Surface>
        <SectionTitle>你认识的人</SectionTitle>
        <Surface>
          {narrative?.role.relationships.length ? narrative.role.relationships.map((relationship) =>
            relationship.revealed ? <View key={relationship.name} style={n.castRow}>
              <Text style={n.recordTitle}>{relationship.name}</Text><Text style={n.recordText}>{relationship.text}</Text>
            </View> : <View key={relationship.name} style={n.castRow}>
              <Text style={n.recordTitle}>{relationship.name}</Text><Text style={n.recordEmpty}>尚未确认的关系</Text>
            </View>) : <Body muted>你还没有可以确认的关系。</Body>}
        </Surface>
        <SectionTitle>现在该做什么</SectionTitle>
        {narrative?.objectives.map((item, index) => <View key={item} style={n.objective}>
          <Text style={n.objectiveIndex}>{index + 1}</Text><Body>{item}</Body>
        </View>)}
        <SectionTitle>仍未解开</SectionTitle>
        {narrative?.openQuestions.map((item) => <Body key={item} muted>· {item}</Body>)}
        <SectionTitle>这本册子在说什么</SectionTitle>
        {narrative?.glossary.map((item) => <View key={item.term} style={n.glossary}>
          <Text style={n.recordTitle}>{item.term}</Text><Text style={n.recordText}>{item.meaning}</Text>
        </View>)}
        <SectionTitle>眼前的物件</SectionTitle>
        {narrative?.objects.length ? narrative.objects.map((item) => <View key={item.name} style={n.glossary}>
          <Text style={n.recordTitle}>{item.name}</Text><Text style={n.recordText}>{item.note}</Text>
        </View>) : <Body muted>这里没有值得留意的物件。</Body>}
      </>}
      {recordTab === 'acts' && <>
        {!selectedAct && <>
          <SectionTitle>回看之前每一幕</SectionTitle>
          {room.history.length ? room.history.map((event) => <Pressable key={event.turn} accessibilityRole="button"
            onPress={() => setSelectedAct(event.turn)} style={({ pressed }) => [n.personRow, pressed && styles.pressed]}>
            <View style={styles.flex}><Text style={n.recordTitle}>第 {event.turn} 次行动 · {event.scene}</Text>
              <Meta>{event.text.slice(0, 42)}…</Meta></View><ChevronRight size={17} color={colors.dim} />
          </Pressable>) : <Body muted>第一幕还没有结束。</Body>}
        </>}
        {selectedAct && <>
          <Pressable accessibilityRole="button" onPress={() => setSelectedAct(null)} style={n.actBack}>
            <ChevronDown size={16} color={colors.gold} /><Text style={n.actBackText}>返回幕目</Text>
          </Pressable>
          {archivedAct.isPending ? <Thread color={accent} stage="recap"/>
            : archivedAct.data ? <>
              <Surface>
                <Meta color={colors.gold}>第 {archivedAct.data.act} 次行动 · {archivedAct.data.timeLabel}</Meta>
                <SectionTitle>{archivedAct.data.scene}</SectionTitle>
                <Meta>{archivedAct.data.locationName}</Meta>
                {archivedAct.data.publicText.split(/\n{2,}/u).map((part) => <Body key={part}>{part}</Body>)}
              </Surface>
              <SectionTitle>当时的我</SectionTitle>
              <Surface><Body>{archivedAct.data.role.background}</Body><View style={n.rule} />
                <Meta color={colors.gold}>当时的已知线索</Meta>
                {archivedAct.data.notes.length ? archivedAct.data.notes.map((note) => <View key={note.id}>
                  <Text style={n.recordTitle}>{note.title}</Text><Text style={n.recordText}>{note.text}</Text>
                </View>) : <Text style={n.recordEmpty}>这一幕结束时还没有确认关键事实。</Text>}
              </Surface>
              <SectionTitle>这一幕的行动</SectionTitle>
              {archivedAct.data.actions.map((action) => <View key={action.userId} style={n.actionLine}>
                <Text style={n.recordTitle}>{action.roleName ?? action.userName}</Text><Text style={n.recordText}>{action.action}</Text>
              </View>)}
            </> : <Banner message={message(archivedAct.error)} retry={() => void archivedAct.refetch()} />}
        </>}
      </>}
      {recordTab === 'people' && <>
        {!selectedPerson && <>
          <SectionTitle>人物档案</SectionTitle>
          {narrative?.people.map((person) => <Pressable key={person.id} accessibilityRole="button"
            onPress={() => setSelectedPerson(person.id)} style={({ pressed }) => [n.personRow, pressed && styles.pressed]}>
            <Users size={17} color={person.id === room.viewerId ? colors.gold : colors.dim} />
            <View style={styles.flex}><Text style={n.recordTitle}>{person.name}{person.roleName ? ` · ${person.roleName}` : ''}</Text>
              <Meta>{person.location ?? person.publicProfile.slice(0, 32)}</Meta></View>
            <ChevronRight size={17} color={colors.dim} />
          </Pressable>)}
        </>}
        {selectedPerson && (() => {
          const person = narrative?.people.find((entry) => entry.id === selectedPerson);
          if (!person) return <Body muted>没有这份人物档案。</Body>;
          return <>
            <Pressable accessibilityRole="button" onPress={() => setSelectedPerson(null)} style={n.actBack}>
              <ChevronDown size={16} color={colors.gold} /><Text style={n.actBackText}>返回人物</Text>
            </Pressable>
            <Surface>
              <Meta color={colors.gold}>{person.roleName ?? '在场人物'}</Meta><SectionTitle>{person.name}</SectionTitle>
              <Body>{person.publicProfile}</Body>
              {!!person.location && <Meta>现在在：{person.location}</Meta>}
            </Surface>
            <SectionTitle>你已经发现的关系</SectionTitle>
            {person.knownDetails.length ? person.knownDetails.map((detail) => <Body key={detail}>· {detail}</Body>)
              : <Body muted>还没有能确认的关系。去同一地点调查，或用行动询问对方。</Body>}
          </>;
        })()}
      </>}
      {recordTab === 'clues' && <>
        <SectionTitle>你注意到的事</SectionTitle>
        {narrative?.notes.length ? narrative.notes.map((note) => <View key={note.id} style={n.recordItem}>
          <Sparkles size={16} color={colors.gold} /><View style={styles.flex}>
            <Text style={n.recordTitle}>{note.title}</Text><Text style={n.recordText}>{note.text}</Text>
          </View>
        </View>) : <Text style={n.recordEmpty}>你还没有确认任何关键事实。</Text>}
        <SectionTitle>手上的材料</SectionTitle>
        {narrative?.items.length ? narrative.items.map((item) => <View key={item.id} style={n.recordItem}>
          <Package size={16} color={colors.gold} /><View style={styles.flex}>
            <Text style={n.recordTitle}>{item.title}{item.mine ? ' · 在你手里' : ' · 可查看'}</Text>
            <Text style={n.recordText}>{item.text}</Text>
          </View>
        </View>) : <Text style={n.recordEmpty}>还没有能带到手里的材料。</Text>}
      </>}
    </Sheet>
  </ThemeProvider>;
}

const n = StyleSheet.create({
  sceneBar: { flexDirection: 'column', gap: 8, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 11,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: scriptColors.border, backgroundColor: scriptColors.canvas },
  sceneTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  identityChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30, maxWidth: '62%', paddingHorizontal: 10,
    paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: amber, backgroundColor: '#EAB06914' },
  identityText: { flexShrink: 1, color: scriptColors.text, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  sceneLine: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  sceneKicker: { ...numbers,color: scriptColors.accent, fontSize: 12, lineHeight: 17, fontWeight: '700', letterSpacing: 0.8 },
  scenePlace: { flexShrink:1,color: scriptColors.text, fontFamily: 'serif', fontSize: 19, lineHeight: 27, fontWeight: '700' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 67, justifyContent: 'flex-end' },
  timerText: { color: scriptColors.text, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'], fontWeight: '700' },
  feed: { width: '100%', maxWidth: 680, minHeight: '100%', alignSelf: 'center', paddingHorizontal: 22, paddingTop: 22,
    paddingBottom: 34, gap: 24 },
  feedBackdropImage: { opacity: 0.42 },
  opening: { gap: 12, paddingTop: 6 },
  openingTitle: { color: scriptColors.text, fontFamily: 'serif', fontSize: 30, lineHeight: 41, fontWeight: '700' },
  openingText: { color: scriptColors.text, fontFamily: 'serif', fontSize: 16, lineHeight: 26 },
  earlierToggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  earlierLabel: { color: scriptColors.muted, fontSize: 14, fontWeight: '600' },
  storyTurn: { gap: 13, paddingBottom: 22, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: scriptColors.border },
  storyTurnLatest: { borderBottomWidth: 0, paddingBottom: 0 },
  storyText: { color: scriptColors.text, fontSize: 16, lineHeight: 26, letterSpacing: 0.15 },
  privateNote: { gap: 7, paddingLeft: 14, borderLeftWidth: 2, borderLeftColor: '#7E6B4F' },
  privateHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  privateLabel: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  privateText: { color: scriptColors.muted, fontSize: 15, lineHeight: 25 },
  clueNote: { padding: 12, gap: 5, borderRadius: 10, backgroundColor: scriptColors.panel },
  clueTitle: { color: scriptColors.text, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  waitingNote: { gap: 8, paddingVertical: 18, paddingHorizontal: 16, backgroundColor: '#171D17', borderRadius: 4,
    borderLeftWidth: 2, borderLeftColor: colors.gold },
  waitingKicker: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  waitingText: { color: scriptColors.text, fontFamily: 'serif', fontSize: 17, lineHeight: 27 },
  waitingMeta: { color: scriptColors.muted, fontSize: 13, lineHeight: 20 },
  ending: { gap: 12, paddingTop: 8 },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: scriptColors.border, backgroundColor: scriptColors.canvas,
    paddingHorizontal: 18, paddingTop: 1, paddingBottom: 9, gap: 2 },
  commentDock: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 },
  commentDockText: { flex: 1, color: scriptColors.muted, fontSize: 13, lineHeight: 19 },
  unread: { minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.gold },
  unreadText: { ...numbers,color: colors.canvas, fontSize: 11, fontWeight: '800' },
  secret:{paddingVertical:8,paddingHorizontal:10,borderRadius:8,backgroundColor:'#F2B66219'},
  lockText:{fontWeight:'700',fontSize:13,color:amber},
  secretDetail:{marginTop:5,fontSize:14,lineHeight:21,color:'#FFE7BA'},
  suggestion:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:14,paddingVertical:10,borderRadius:12},
  composer: { flexDirection:'row',alignItems:'flex-end',borderRadius:22,paddingLeft:16,overflow:'hidden' },
  input: { color:scriptColors.text,fontSize:16,lineHeight:24,paddingHorizontal:0,paddingVertical:10,includeFontPadding:false,textAlignVertical:'top' },
  send: { width:36,height:36,margin:4,borderRadius:18,alignItems:'center',justifyContent:'center' },
  sendDisabled: { opacity: 0.36 },
  quietStatus: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  quietStatusText: { color: scriptColors.muted, fontSize: 14, lineHeight: 20 },
  inlineError: { color: colors.error, fontSize: 13, lineHeight: 19 },
  commentTools: { gap: 3, paddingBottom: 4 },
  commentReadOnly: { color: colors.muted, fontSize: 14, lineHeight: 22, paddingVertical: 10 },
  commentLine: { gap: 5, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.panel },
  commentMine: { borderLeftWidth: 2, borderLeftColor: colors.gold },
  commentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  commentName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  commentText: { color: colors.text, fontSize: 15, lineHeight: 23 },
  commentNudge: { color: colors.gold },
  emptyComment: { color: colors.muted, fontSize: 14, lineHeight: 23, paddingVertical: 14 },
  sectionLabel: { color: colors.text, fontFamily: 'serif', fontSize: 17, lineHeight: 25, fontWeight: '700', marginTop: 8 },
  quickRow: { gap: 8, paddingRight: 8 },
  quickChip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 20, backgroundColor: colors.raised,
    borderWidth: 1, borderColor: colors.border },
  quickText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sticker: { width: '23%', minWidth: 68, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 3,
    borderRadius: 12, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border },
  stickerEmoji: { fontSize: 24, lineHeight: 31 },
  stickerLabel: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  nudgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  nudgeChip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 20,
    backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.border },
  nudgeText: { color: colors.text, fontSize: 14 },
  commentInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border, paddingTop: 10 },
  commentInput: { flex: 1, minHeight: 44, color: colors.text, fontSize: 15, paddingHorizontal: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  recordText: { color: colors.muted, fontSize: 15, lineHeight: 24 },
  recordTitle: { color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  recordItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 7 },
  recordEmpty: { color: colors.dim, fontSize: 14, lineHeight: 22 },
  personRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  objective: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 7 },
  objectiveIndex: { width: 22, height: 22, borderRadius: 11, textAlign: 'center', color: colors.ink,
    backgroundColor: colors.gold, fontWeight: '800', fontSize: 12, lineHeight: 22 },
  glossary: { gap: 2, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  castRow: { gap: 2, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  actBack: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actBackText: { color: colors.gold, fontSize: 14, fontWeight: '700' },
  actionLine: { gap: 3, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});
