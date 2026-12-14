import { Pressable, Thread, numbers } from './Interaction';
import { Motif, paletteFor, paper, tapped, tick } from './StoryDesign';
import { ThemeProvider } from './ui';
import { StatusBar } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Alert, ImageBackground, RefreshControl, ScrollView, Share, StyleSheet, Text, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight, BookOpen, Check, ChevronDown, Clock3, Copy as CopyIcon, Download, Radio, Share2, UserRound,
} from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { io } from 'socket.io-client';
import { z } from 'zod';
import {
  recapSchema, revisionSchema, scriptsResponseSchema, snapshotSchema,
  type RoomSnapshot, type ScriptSummary, type TurnView,
} from '@night/shared';
import { clientVersion, origin } from './api';
import { exportRecapPdf } from './export';
import { NarrativeRoom } from './NarrativeRoom';
import { message, useSession } from './session';
import {
  Banner, Body, Button, colors, Header, IconButton, Loading, Meta, Page, SectionTitle, Segment, Sheet,
  styles, Surface, Title,
} from './ui';

const archiveScene = require('../assets/archive-scene.png');
const archiveTruth = require('../assets/archive-truth.png');

export const roomKey = (userId: string, roomId: string) => ['room', userId, roomId] as const;

function newerRoom(previous: RoomSnapshot | undefined, next: RoomSnapshot) {
  if (previous && (previous.revision > next.revision
    || (previous.revision === next.revision && previous.serverTime > next.serverTime))) return previous;
  return next;
}

function useRoom(roomId: string) {
  const auth = useSession();
  const client = useQueryClient();
  const active = useIsFocused();
  const userId = auth.session?.userId ?? '';
  const token = auth.session?.token;
  const key = roomKey(userId, roomId);
  const [live, setLive] = useState(false);
  const path = `/rooms/${roomId}`;
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => auth.request(path, snapshotSchema, undefined, signal),
    enabled: active && !!token,
    refetchInterval: 5_000,
    structuralSharing: (previous, next) => newerRoom(previous as RoomSnapshot | undefined, next as RoomSnapshot),
  });

  useEffect(() => {
    setLive(false);
    if (!active || !token || query.data?.phase === 'ENDED') return;
    const socket = io(origin, {
      transports: ['websocket'], auth: { token, clientVersion }, timeout: 8_000,
    });
    let connected = true;
    let syncing = false;
    let targetRevision = -1;
    async function refresh() {
      if (!connected || syncing) return;
      syncing = true;
      try {
        await client.invalidateQueries({ queryKey: key }, { cancelRefetch: false });
        if (connected && (client.getQueryData<RoomSnapshot>(key)?.revision ?? -1) < targetRevision) {
          await client.refetchQueries({ queryKey: key, type: 'active' }, { cancelRefetch: false });
        }
      } finally {
        syncing = false;
      }
    }
    socket.on('connect', () => {
      socket.timeout(5_000).emit('room:subscribe', { roomId }, (error: unknown, ack?: { ok?: boolean }) => {
        if (connected) {
          setLive(!error && ack?.ok === true);
          void refresh();
        }
      });
    });
    socket.on('disconnect', () => setLive(false));
    socket.on('connect_error', () => setLive(false));
    socket.on('room:revision', (value: unknown) => {
      const notice = revisionSchema.safeParse(value);
      if (notice.success && notice.data.roomId === roomId) {
        targetRevision = Math.max(targetRevision, notice.data.revision);
        void refresh();
      }
    });
    return () => {
      connected = false;
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [active, client, query.data?.phase, roomId, token, userId]);

  const command = useMutation({
    mutationFn: ({ route, body }: { route: 'script' | 'role' | 'start'; body: object }) =>
      auth.request(`${path}/${route}`, snapshotSchema, body),
    onSuccess: (next) => {
      client.setQueryData<RoomSnapshot>(key, (previous) => newerRoom(previous, next));
      void client.invalidateQueries({ queryKey: ['lobby', userId] });
    },
  });
  const leave = useMutation({
    mutationFn: () => auth.request(`${path}/leave`, z.undefined(), {}),
    onSuccess: () => {
      client.removeQueries({ queryKey: key, exact: true });
      void client.invalidateQueries({ queryKey: ['lobby', userId] });
    },
  });
  return { query, command, leave, live };
}

function Avatar({ name, active = false }: { name: string; active?: boolean }) {
  const monogram = name.trim().match(/\d{1,2}$/)?.[0] ?? Array.from(name.trim())[0];
  return <View style={[look.avatar, active && look.avatarActive]}>
    {monogram ? <Text style={look.avatarText}>{monogram}</Text>
      : <UserRound size={16} color={colors.dim} strokeWidth={1.6} />}
  </View>;
}

function Seats({ room }: { room: RoomSnapshot }) {
  const lobby = room.phase === 'WAITING';
  return <View style={look.seats}>
    {Array.from({ length: room.capacity }, (_, index) => {
      const player = room.players[index];
      const filled = !!player && (lobby ? !!player.roleId : player.submitted);
      return <View key={player?.id ?? index} style={look.seat}>
        <Avatar name={player?.name ?? ''} active={filled} />
        <Text numberOfLines={1} style={look.seatName}>{player?.id === room.viewerId ? '我' : player?.name ?? '空席'}</Text>
        <Meta color={filled ? colors.green : colors.dim}>{player ? (lobby ? (filled ? '已选角' : '选角中') : (filled ? '已提交' : '未提交')) : '待加入'}</Meta>
      </View>;
    })}
  </View>;
}

function WaitingRoom({ room, busy, scripts, onScript, onRole, onStart, onLeave, error }: {
  room: RoomSnapshot; busy: boolean; scripts: ScriptSummary[]; onScript: (id: string) => void;
  onRole: (id: string) => void; onStart: () => void; onLeave: () => void; error: string;
}) {
  const [choice, choose] = useState('');
  const picking = !room.scriptSelected;
  const pending = scripts.find(x=>x.id===choice);
  const [switching, setSwitching] = useState(false);
  useEffect(()=>{setSwitching(false);choose('');},[room.scriptId,room.scriptSelected,room.hostId]);
  const pickingNow = picking || switching;
  const selected = scripts.find(x => x.id === room.scriptId);
  const [copied, setCopied] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const host = room.hostId === room.viewerId;
  const allSeated = room.players.length === room.capacity;
  const ready = allSeated && room.players.every((player) => player.roleId);
  const currentRole = room.players.find((player) => player.id === room.viewerId)?.roleId;
  const status = !room.scriptSelected ? (host ? '请选择本局剧本' : '等待房主选择剧本')
    : !allSeated ? '等待其他玩家加入' : !ready ? '所有人选角后即可开始' : '所有玩家已就绪';

  return <>
    <ScrollView contentContainerStyle={look.page}>
      <Banner message={error || inviteError} />
      <View style={look.intro}>
        <Meta color={colors.gold}>{room.players.length} / {room.capacity} 人在房间</Meta>
        {!room.scriptSelected && <Title>选择今晚的故事</Title>}
        {(room.scriptSelected || !host) && <Body muted>{status}</Body>}
        {room.scriptSelected && <Meta color={colors.gold}>{selected?.acts} 幕 · {selected?.duration} · 自由行动</Meta>}
        {room.scriptSelected && host && <Button label={switching ? '取消换本' : '更换剧本'} disabled={busy} onPress={() => {choose('');setSwitching(!switching);}} />}
      </View>
      <Surface style={look.invite}>
        <View style={styles.between}>
          <View>
            <Meta>房间码</Meta>
            <Text selectable style={look.code}>{room.code}</Text>
          </View>
          <View style={styles.row}>
            <IconButton icon={copied ? Check : CopyIcon} label={copied ? '房间码已复制' : '复制房间码'} onPress={() => {
              void Clipboard.setStringAsync(room.code).then((ok) => {
                if (ok) {
                  setCopied(true);
                  setInviteError('');
                } else setInviteError('无法访问剪贴板，可长按房间码复制。');
              }).catch(() => setInviteError('无法访问剪贴板，可长按房间码复制。'));
            }} />
            <IconButton icon={Share2} label="分享房间码" onPress={() => {
              void Share.share({ message: `加入《织叙》，房间码 ${room.code}` })
                .catch(() => setInviteError('分享暂不可用，可以复制房间码。'));
            }} />
          </View>
        </View>
        <Seats room={room} />
      </Surface>
      {pickingNow && <>
        {switching && <Body muted>确认换本后，所有人需要重新选角。</Body>}
        {!scripts.length && !error && <Thread color={colors.gold} stage="scripts"/>}
        {scripts.map(script=>{
          const active = choice === script.id;
          const locked = !host || busy || (switching && room.scriptId===script.id);
          return <Pressable key={script.id} accessibilityRole="radio" accessibilityLabel={script.title}
            accessibilityState={{checked:active,disabled:locked}} disabled={locked}
            onPress={()=>{tick();choose(script.id);}}
            style={({pressed})=>[look.scriptChoice,{backgroundColor:script.theme.panel},pressed&&tapped]}>
            <Motif id={script.id} small/>
            {active && <View pointerEvents="none" style={[StyleSheet.absoluteFill,{borderWidth:2,borderColor:script.theme.accent,borderRadius:16}]}/>}
            <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill} start={{x:0,y:0.6}} end={{x:0.95,y:0.1}} colors={[script.theme.panel+'DB',script.theme.panel+'00']}/>
            <View style={styles.between}>
              <Meta color={script.theme.accent}>{script.genre}</Meta>
              {(active || (switching && locked && room.scriptId===script.id)) && <Text style={[look.badge,{backgroundColor:script.theme.accent}]}>{active?'✓ 已选':'当前'}</Text>}
            </View>
            <Text style={{color:script.theme.text,fontFamily:'serif',fontSize:21,lineHeight:29,fontWeight:'700'}}>{script.title}</Text>
            <Meta color={script.theme.accent}>{script.acts} 幕 · {script.duration} · {script.minPlayers}–{script.maxPlayers} 人</Meta>
            <Text style={{color:script.theme.text,lineHeight:23,fontSize:14}}>{script.description}</Text>
          </Pressable>;
        })}
      </>}
      {room.scriptSelected && !switching && <>
        <SectionTitle>选择角色</SectionTitle>
        <View style={look.roleList}>
          {room.roles.map((role) => {
            const occupant = room.players.find((player) => player.roleId === role.id);
            const selected = currentRole === role.id;
            const taken = !!occupant && !selected;
            return <Pressable key={role.id} accessibilityRole="button"
              accessibilityState={{ selected, disabled: busy || taken || selected }}
              accessibilityLabel={`${role.name}，${role.description}${taken ? '，已被选择' : ''}`}
              disabled={busy || taken || selected} onPress={() => onRole(role.id)}
              style={({ pressed }) => [look.role, selected && look.roleSelected, taken && look.roleTaken, pressed && styles.pressed]}>
              <Avatar name={role.name} active={selected} />
              <View style={styles.flex}>
                <Text style={look.itemTitle}>{role.name}{selected ? ' · 我的角色' : ''}</Text>
                <Meta color={colors.muted}>{role.description}</Meta>
                {taken && <Meta>{occupant.name} 已选择</Meta>}
              </View>
              {selected ? <Check size={18} color={colors.green} /> : taken ? null : <ChevronRightIcon />}
            </Pressable>;
          })}
        </View>
      </>}
    </ScrollView>
    <View style={look.footer}>
      <View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onLeave} style={look.textButton}>
          <Text style={look.textButtonLabel}>离开房间</Text>
        </Pressable>
      </View>
      {host ? <View style={styles.flex}>
        {pickingNow ? <Button label={pending?'确认《'+pending.title+'》':'请选择剧本'}
          disabled={!pending || busy} busy={busy}
          onPress={()=>{if(pending){onScript(pending.id);setSwitching(false);choose('');}}}/>
          : <Button label={ready ? '开始游戏' : status} onPress={onStart} disabled={!ready || busy}
            icon={ready ? ArrowRight : undefined} busy={busy && ready} />}
      </View> : <Meta color={colors.muted}>{ready ? '等待房主开局' : status}</Meta>}
    </View>
  </>;
}

function ChevronRightIcon() {
  return <Text style={{ color: colors.dim, fontSize: 20 }}>›</Text>;
}

function StoryEvent({ event, personal = false }: { event: TurnView; personal?: boolean }) {
  return <View style={look.event}>
    <View style={look.eventRail}><View style={look.eventDot} /><View style={look.eventLine} /></View>
    <View style={look.eventBody}>
      <Meta color={colors.gold}>{event.scene}</Meta>
      {personal ? <>
        {event.ownAction && <Body>{event.ownAction}</Body>}
        {(event.ownResult?.text || event.ownFeedback?.text) && <Body muted>{event.ownResult?.text ?? event.ownFeedback?.text}</Body>}
        {event.ownClues.map((clue) => <View key={clue.id}>
          <Meta color={colors.gold}>{clue.title}</Meta><Body>{clue.text}</Body>
        </View>)}
      </> : <Body>{event.text}</Body>}
    </View>
  </View>;
}

export function RoomScreen({ roomId, onBack, onRecap }: { roomId: string; onBack: () => void; onRecap: () => void }) {
  const room = useRoom(roomId);
  const auth = useSession();
  const scripts = useQuery({
    queryKey: ['scripts'],
    queryFn: ({ signal }) => auth.request('/scripts', scriptsResponseSchema, undefined, signal),
    staleTime: 60_000,
  });
  const focused = useIsFocused();
  const canGoBack = useRef(focused);
  useEffect(() => {
    canGoBack.current = focused;
    return () => { canGoBack.current = false; };
  }, [focused]);
  const value = room.query.data;
  const busy = room.command.isPending || room.leave.isPending;
  const error = room.command.error ?? room.leave.error ?? room.query.error;

  function confirmLeave() {
    Alert.alert('离开房间？', '你可以凭房间码重新加入。', [
      { text: '取消', style: 'cancel' },
      { text: '离开', style: 'destructive', onPress: () => {
        void room.leave.mutateAsync().then(() => {
          if (canGoBack.current) onBack();
        }).catch(() => undefined);
      } },
    ]);
  }

  const playing = !!value && value.phase !== 'WAITING';
  const theme = playing ? paletteFor(value.scriptId) : colors;
  return <ThemeProvider value={theme}><Page>
    {playing && focused && <StatusBar barStyle="light-content"/>}
    <Header title={value?.scriptSelected ? value.displayTitle : '选择剧本'} onBack={onBack}
      right={value?.phase !== 'ENDED' ? <View style={styles.row} accessibilityLabel={room.live ? '实时连线' : '定时同步'}>
        <Radio size={16} color={room.live ? theme.green : theme.dim} strokeWidth={1.9} />
      </View> : undefined} />
    {!value ? room.query.isPending ? <Loading message="正在同步房间" />
      : <View style={look.page}><Banner message={message(error)} retry={() => void room.query.refetch()} /></View>
      : value.phase === 'WAITING' ? <WaitingRoom room={value} busy={busy} scripts={scripts.data?.scripts ?? []}
        error={error ? message(error) : scripts.error ? '剧本目录加载失败，请返回房间重试。' : ''}
        onScript={(scriptId) => room.command.mutate({ route: 'script', body: { scriptId } })}
        onRole={(roleId) => room.command.mutate({ route: 'role', body: { roleId } })}
        onStart={() => room.command.mutate({ route: 'start', body: {} })} onLeave={confirmLeave} />
      : <NarrativeRoom room={value} receivedAt={room.query.dataUpdatedAt} error={error ? message(error) : ''}
        retry={() => void room.query.refetch()} onRecap={onRecap} />}
  </Page></ThemeProvider>;
}

const recapTabs = [
  { value: 'story', label: '时间轴' }, { value: 'actions', label: '全员行动' },
  { value: 'personal', label: '我的档案' }, { value: 'truth', label: '真相' },
] as const;

export function RecapScreen({ roomId, onBack }: { roomId: string; onBack: () => void }) {
  const auth = useSession();
  const [tab, setTab] = useState<(typeof recapTabs)[number]['value']>('story');
  const [showDiscussion, setShowDiscussion] = useState(false);
  const [exportError, setExportError] = useState('');
  const query = useQuery({
    queryKey: ['recap', auth.session?.userId, roomId],
    queryFn: ({ signal }) => auth.request(`/rooms/${roomId}/recap`, recapSchema, undefined, signal),
    enabled: !!auth.session,
  });
  const recap = query.data;

  return <Page>
    <Header title="对局档案" onBack={onBack} right={<IconButton icon={Download} label="导出 PDF"
      disabled={!recap} onPress={() => {
        if (!recap) return;
        setExportError('');
        void exportRecapPdf(recap).catch((cause) => setExportError(message(cause)));
      }} />} />
    {recap ? <ImageBackground source={recap.scriptId==='midnight-archive'?archiveScene:undefined} resizeMode="cover" style={[styles.flex,{backgroundColor:recap.scriptId==='reunion'?'#33251e':'#102830'}]}>
      <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
        colors={['rgba(245,239,227,0.90)', 'rgba(245,239,227,0.96)', 'rgba(245,239,227,0.99)']} locations={[0, 0.5, 1]} />
      <ScrollView key={tab} contentContainerStyle={look.page}
        refreshControl={<RefreshControl refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()} tintColor={colors.gold} colors={[colors.gold]} />}>
        <Text style={look.itemTitle}>{recap.displayTitle}</Text>
        <Banner message={exportError} />
        <Segment options={recapTabs} value={tab} onChange={setTab} />
        {tab==='story' && <Surface style={look.outcome}>
          <Meta color={colors.gold}>{recap.turns.length} 轮行动 · 结局</Meta>
          <Title>{recap.ending.title}</Title><Body>{recap.ending.text}</Body>
        </Surface>}
        {tab==='personal' && recap.people?.filter(person=>person.id===auth.session?.userId).map(person=>
          <Meta key={person.id} color={colors.gold}>你扮演：{person.roleName} · {person.publicProfile}</Meta>)}
      {tab === 'story' && recap.turns.map((event) => <StoryEvent key={event.turn} event={event} />)}
      {tab === 'actions' && recap.actions.map((actions, index) => <Surface style={look.outcome} key={index}>
        <Meta color={colors.gold}>第 {index + 1} 次行动 · {recap.turns[index]?.scene}</Meta>
        {actions.map((action) => <View key={action.userId} style={look.sharedAction}>
          <View style={styles.between}>
            <Text style={look.itemTitle}>{action.roleName ?? action.userName}</Text>
            <Meta color={action.outcome === 'applied' ? colors.green : action.outcome === 'skipped' ? colors.dim : colors.gold}>
              {{ applied: '已推动剧情', partial: '部分实现', blocked: '条件不足', defer: '等待确认', refuse: '未获同意', skipped: '未行动' }[action.outcome]}
            </Meta>
          </View>
          <Body>{action.action}</Body>
        </View>)}
      </Surface>)}
      {tab === 'personal' && recap.role && <Surface style={look.outcome}>
        <Meta color={colors.gold}>我的完整档案 · 仅自己可见</Meta>
        <Body>{recap.role.background}</Body><View style={look.rule} />
        <Meta color={colors.gold}>你想守住的事</Meta><Body>{recap.role.goal}</Body>
        <View style={look.rule} /><Meta color={colors.gold}>只有你知道</Meta><Body>{recap.role.secret}</Body>
      </Surface>}
      {tab === 'personal' && !!recap.epilogue && <Surface style={look.outcome}>
        <Meta color={colors.gold}>个人尾声 · 仅自己可见</Meta><Body>{recap.epilogue}</Body>
      </Surface>}
      {tab === 'personal' && recap.turns.filter((event) =>
        event.ownAction || event.ownFeedback || event.ownResult || event.ownClues.length)
        .map((event) => <StoryEvent key={event.turn} event={event} personal />)}
      {tab === 'personal' && !recap.turns.some((event) =>
        event.ownAction || event.ownFeedback || event.ownResult || event.ownClues.length)
        && <Body muted>这局没有可回顾的个人行动。</Body>}
      {tab === 'truth' && <>
        <ImageBackground source={recap.scriptId==='midnight-archive'?archiveTruth:undefined} resizeMode="cover" style={[look.truthBanner,{backgroundColor:recap.scriptId==='reunion'?'#885136':'#226674'}]}>
          <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
            colors={['rgba(14,21,18,0.62)', 'rgba(14,21,18,0.82)']} />
          <View style={look.truthBannerInner}>
            <Meta color="#D9BD86">仅在对局结束后开放</Meta>
            <Text style={look.truthBannerTitle}>这一局究竟发生了什么</Text>
            <Text style={look.truthBannerBody}>{recap.truth.summary}</Text>
          </View>
        </ImageBackground>
        <SectionTitle>事件时间线</SectionTitle>
        {recap.truth.timeline.map((item) => <Surface style={look.outcome} key={item.time}>
          <Meta color={colors.gold}>{item.time}</Meta><Text style={look.itemTitle}>{item.title}</Text><Body>{item.text}</Body>
        </Surface>)}
        <SectionTitle>已经确认的事实</SectionTitle>
        {recap.truth.facts.map((item) => <Surface style={look.outcome} key={item.title}>
          <Text style={look.itemTitle}>{item.title}</Text><Body>{item.text}</Body>
        </Surface>)}
        <SectionTitle>人物秘密</SectionTitle>
        {recap.truth.secrets.map((item) => <Surface style={look.outcome} key={item.person}>
          <Meta color={colors.gold}>{item.person}</Meta><Text style={look.itemTitle}>{item.title}</Text><Body>{item.text}</Body>
        </Surface>)}
        <SectionTitle>结局为何发生</SectionTitle><Surface style={look.outcome}><Body>{recap.truth.endingReason}</Body></Surface>
        {!!recap.truth.unresolved.length && <><SectionTitle>仍未解的问题</SectionTitle>
        <Surface style={look.outcome}>{recap.truth.unresolved.map((item) => <Body key={item}>· {item}</Body>)}</Surface></>}
      </>}
      {tab === 'story' && !!recap.comments?.length && <>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showDiscussion }}
          onPress={() => setShowDiscussion(!showDiscussion)} style={look.expand}>
          <Text style={look.textButtonLabel}>{showDiscussion ? '收起讨论' : `回看大家的讨论（${recap.comments.length}）`}</Text>
          <ChevronDown size={17} color={colors.muted}
            style={showDiscussion ? { transform: [{ rotate: '180deg' }] } : undefined} />
        </Pressable>
        {showDiscussion && recap.comments.map((comment) => <Surface style={look.outcome} key={comment.id}>
          <View style={styles.between}><Text style={look.itemTitle}>{comment.userName}</Text>
            <Meta>{comment.kind === 'sticker' ? '表情' : comment.kind === 'nudge' ? '催促' : '消息'}</Meta></View>
          <Body muted>{comment.text}</Body>
        </Surface>)}
      </>}
    </ScrollView></ImageBackground> : query.isPending ? <Loading message="正在整理对局档案" />
      : <View style={look.page}><Banner message={message(query.error)} retry={() => void query.refetch()} /></View>}
  </Page>;
}

const look = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 19, paddingBottom: 28, gap: 18 },
  intro: { gap: 6, paddingTop: 8 },
  invite: { paddingTop: 13, paddingBottom: 13, gap: 16 },
  code: { fontFamily:'monospace',color: colors.text, fontSize: 27, lineHeight: 36, letterSpacing: 4, fontVariant: ['tabular-nums'], fontWeight: '700' },
  seats: { flexDirection: 'row', justifyContent: 'space-between', gap: 6, borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border, paddingTop: 13 },
  seat: { flex: 1, alignItems: 'center', gap: 3 },
  avatar: { alignItems: 'center', justifyContent: 'center', width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.border },
  avatarActive: { backgroundColor: '#D9C9AD', borderColor: colors.gold },
  avatarText: { color: colors.text, fontWeight: '700', fontSize: 16, fontFamily: 'serif' },
  seatName: { minWidth: 0, color: colors.text, textAlign: 'center', fontSize: 13, fontWeight: '600' },
  roleList: { backgroundColor: colors.panel, borderRadius: 15, overflow: 'hidden' },
  role: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 65, paddingHorizontal: 13,
    paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  roleSelected: { backgroundColor: '#E6D9C2' },
  roleTaken: { opacity: 0.72 },
  scriptChoice: { gap: 7, padding: 18, borderRadius:16,overflow:'hidden' },
  badge: { color:'#111C19',fontSize:12,fontWeight:'700',paddingHorizontal:8,lineHeight:21,borderRadius:9,overflow:'hidden' },
  itemTitle: { ...numbers,color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 14,
    borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, backgroundColor: colors.canvas },
  textButton: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  textButtonLabel: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  expand: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  event: { flexDirection: 'row', gap: 12 },
  eventRail: { width: 10, alignItems: 'center', paddingTop: 7, gap: 5 },
  eventDot: { width: 8, height: 8, backgroundColor: colors.gold, borderRadius: 4 },
  eventLine: { width: StyleSheet.hairlineWidth, flex: 1, backgroundColor: colors.border },
  eventBody: { flex:1,gap:7,backgroundColor:paper,padding:15,borderRadius:14 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  outcome: { borderWidth:0, backgroundColor:paper },
  truthBanner: { borderRadius: 16, overflow: 'hidden', justifyContent: 'center', minHeight: 150,
    paddingHorizontal: 18, paddingVertical: 20 },
  truthBannerInner: { gap: 6 },
  truthBannerTitle: { color: '#F1E9D8', fontFamily: 'serif', fontSize: 23, lineHeight: 32, fontWeight: '700' },
  truthBannerBody: { color: '#D8D2C2', fontSize: 15, lineHeight: 25 },
  sharedAction: { gap: 7, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
