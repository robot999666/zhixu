import { Pressable, Thread, numbers } from './Interaction';
import { useRef, useState } from 'react';
import {
  Alert, Image, ImageBackground, Keyboard, KeyboardAvoidingView, Modal, Platform,
  RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  ArrowRight, ClipboardPaste, Download, Eye, EyeOff, FolderOpen, Info, KeyRound, LogOut, PenLine, Plus,
  RefreshCw, Trash2, Users, X,
} from 'lucide-react-native';
import { joinRoomSchema, type Capacity, type RoomSummary } from '@night/shared';
import { Banner, Button, IconButton, Sheet, colors } from './ui';

const hero = require('../assets/zhixu-hero.png');
const lobbyTexture = require('../assets/zhixu-lobby.png');
const capacities: readonly Capacity[] = [2, 3, 4];
const roomStatus = {
  WAITING: { status: '等待开局', action: '进入房间' },
  COLLECTING: { status: '进行中', action: '继续对局' },
  RESOLVING: { status: '结算中', action: '继续对局' },
  ENDED: { status: '已结束', action: '查看对局' },
} satisfies Record<RoomSummary['phase'], { status: string; action: string }>;

function normalizeCode(value: string) {
  return value.normalize('NFKC').replace(/\s/g, '');
}

export function LoginScreen({ error, busy, onLogin }: {
  error: string;
  busy: boolean;
  onLogin: (username: string, password: string) => Promise<void>;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [focused, setFocused] = useState<'username' | 'password' | null>(null);
  const [failed, setFailed] = useState(false);
  const passwordInput = useRef<TextInput>(null);
  const submitting = useRef(false);
  const { width } = useWindowDimensions();
  const ready = Boolean(username.trim() && password);
  const Visibility = passwordVisible ? EyeOff : Eye;

  async function submit() {
    if (!ready || busy || submitting.current) return;
    submitting.current = true;
    setFailed(false);
    Keyboard.dismiss();
    try {
      await onLogin(username.trim(), password);
    } catch {
      setFailed(true);
    } finally {
      submitting.current = false;
    }
  }

  return <SafeAreaView style={styles.page}>
    <Image accessible={false} source={lobbyTexture} resizeMode="cover" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',opacity:0.11}]}/>
    <LinearGradient pointerEvents="none" colors={['#F5EFE300','#F5EFE3AD','#F5EFE32B']} style={StyleSheet.absoluteFill}/>
    <KeyboardAvoidingView style={styles.fill} enabled={Platform.OS==='ios'} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.loginScroll}
        showsVerticalScrollIndicator={false}>
        <View style={styles.loginFrame}>
          <View style={[styles.loginHero, { minHeight: Math.min(width * 1.02, 375) }]}>
            <Image source={hero} style={styles.heroImage} resizeMode="cover" accessible={false} />
            <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
              colors={['#10161200', '#10161224', colors.canvas]} locations={[0, 0.65, 1]} />
            <View style={styles.heroCopy}>
              <View style={styles.goldRule} />
              <Text accessibilityRole="header" style={styles.heroTitle}>织叙</Text>
              <Text style={styles.heroNote}>万千故事，自此交织。</Text>
              <Text style={styles.heroTagline}>每个人，都是故事的一根线。</Text>
            </View>
          </View>
          <View style={styles.loginForm}>
            <Text style={styles.muted}>使用已分配的账号登录。</Text>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>账号</Text>
              <View style={[styles.fieldFrame, focused === 'username' && styles.fieldFocused]}>
                <TextInput value={username} onChangeText={setUsername} accessibilityLabel="账号"
                  editable={!busy} autoCapitalize="none" autoComplete="username" autoCorrect={false}
                  maxLength={40} returnKeyType="next" submitBehavior="submit"
                  onSubmitEditing={() => passwordInput.current?.focus()}
                  onFocus={() => setFocused('username')} onBlur={() => setFocused(null)}
                  selectionColor={colors.gold} style={styles.input} />
              </View>
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>密码</Text>
              <View style={[styles.fieldFrame, focused === 'password' && styles.fieldFocused]}>
                <TextInput ref={passwordInput} value={password} onChangeText={setPassword} accessibilityLabel="密码"
                  editable={!busy} autoCapitalize="none" autoComplete="current-password" autoCorrect={false}
                  secureTextEntry={!passwordVisible} maxLength={256} returnKeyType="go"
                  onSubmitEditing={() => void submit()}
                  onFocus={() => setFocused('password')} onBlur={() => setFocused(null)}
                  selectionColor={colors.gold} style={styles.input} />
                <Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? '隐藏密码' : '显示密码'}
                  onPress={() => setPasswordVisible(!passwordVisible)}
                  style={({ pressed }) => [styles.visibility, pressed && styles.pressed]}>
                  <Visibility size={20} color={colors.muted} strokeWidth={1.8} />
                </Pressable>
              </View>
            </View>
            <Banner message={error || (failed ? '暂时无法登录，请重试。' : '')} />
            <Button stage="login" label={busy ? '正在打开你的书卷…' : '登录'} icon={ArrowRight}
              busy={busy} disabled={!ready} onPress={() => void submit()} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function RoomCard({ room, featured, disabled, onOpen, onManage }: {
  room: RoomSummary;
  featured: boolean;
  disabled: boolean;
  onOpen: () => void;
  onManage: () => void;
}) {
  const title=room.scriptSelected?room.displayTitle:'待选剧本 · '+room.code;
  const { status, action } = roomStatus[room.phase];
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }}
    accessibilityLabel={`${title}，${status}，已有 ${room.playerCount} 人，可容纳 ${room.capacity} 人，房间码 ${room.code.split('').join(' ')}，${action}`}
    disabled={disabled} onPress={onOpen} onLongPress={onManage} delayLongPress={420}
    style={({ pressed }) => [styles.roomCard, featured && styles.featuredCard, pressed && styles.pressed]}>
    <View style={styles.roomHeader}>
      <Text style={styles.roomTitle}>{title}</Text>
      <Text style={[styles.roomStatus, featured && styles.activeStatus,room.phase==="ENDED"&&styles.stamp]}>{status}</Text>
    </View>
    <View style={styles.roomFooter}>
      <View style={styles.roomDetails}>
        <View style={styles.roomCount}>
          <Users size={15} color={colors.muted} strokeWidth={1.8} />
          <Text style={styles.roomMeta}>{room.playerCount}/{room.capacity} 人</Text>
        </View>
        <Text style={styles.roomCode}>{room.code}</Text>
      </View>
      <View style={styles.roomLink}>
        <Text style={styles.roomAction}>{action}</Text>
        <ArrowRight size={17} color={colors.gold} strokeWidth={1.8} />
      </View>
    </View>
  </Pressable>;
}

export function LobbyScreen({ rooms, loading, refreshing, error, busy, onRefresh, onOpen, onCreate, onJoin, onLogout, onRename, onExport, onDelete, onAbout }: {
  rooms: RoomSummary[];
  loading: boolean;
  refreshing: boolean;
  error: string;
  busy: boolean;
  onRefresh: () => void;
  onOpen: (room: RoomSummary) => void;
  onCreate: (capacity: Capacity) => Promise<boolean>;
  onJoin: (code: string) => Promise<boolean>;
  onLogout: () => void;
  onAbout: () => void;
  onRename: (room: RoomSummary, suffix: string | null) => Promise<void>;
  onExport: (room: RoomSummary) => Promise<void>;
  onDelete: (room: RoomSummary) => Promise<void>;
}) {
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null);
  const [capacity, setCapacity] = useState<Capacity>(2);
  const [code, setCode] = useState('');
  const [codeFocused, setCodeFocused] = useState(false);
  const [pasteError, setPasteError] = useState('');
  const [sheetFailed, setSheetFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [managed, setManaged] = useState<RoomSummary | null>(null);
  const [rename, setRename] = useState('');
  const [manageBusy, setManageBusy] = useState(false);
  const [manageError, setManageError] = useState('');
  const sendingNow = useRef(false);
  const sheetRevision = useRef(0);
  const codeInput = useRef<TextInput>(null);
  const { fontScale, width } = useWindowDimensions();
  const stacked = width < 340 || fontScale >= 1.35;
  const validCode = joinRoomSchema.safeParse({ code }).success;
  const locked = busy || sending;
  const orderedRooms = [...rooms].sort((a, b) =>
    Number(a.phase === 'ENDED') - Number(b.phase === 'ENDED') || b.updatedAt - a.updatedAt);

  function openSheet(mode: 'create' | 'join') {
    sheetRevision.current++;
    setCapacity(2);
    setCode('');
    setCodeFocused(false);
    setPasteError('');
    setSheetFailed(false);
    setSheet(mode);
  }

  function closeSheet() {
    if (sendingNow.current || busy) return;
    sheetRevision.current++;
    Keyboard.dismiss();
    setSheet(null);
  }

  function updateCode(value: string) {
    sheetRevision.current++;
    const digits = normalizeCode(value);
    if (/^\d{0,4}$/.test(digits)) setCode(digits);
    else { setCode(''); setPasteError('请输入四位数字房间码。'); return; }
    setPasteError('');
    setSheetFailed(false);
  }

  async function paste() {
    const revision = ++sheetRevision.current;
    try {
      const pasted = normalizeCode(await Clipboard.getStringAsync());
      if (revision !== sheetRevision.current) return;
      if (!joinRoomSchema.safeParse({ code: pasted }).success) {
        setPasteError('剪贴板中没有有效的四位数字房间码。');
        return;
      }
      updateCode(pasted);
    } catch {
      if (revision === sheetRevision.current) setPasteError('无法读取剪贴板，请手动输入房间码。');
    }
  }

  async function submitSheet() {
    if (!sheet || (sheet === 'join' && !validCode) || busy || sendingNow.current) return;
    sheetRevision.current++;
    sendingNow.current = true;
    setSending(true);
    setPasteError('');
    setSheetFailed(false);
    Keyboard.dismiss();
    try {
      const accepted = sheet === 'create' ? await onCreate(capacity) : await onJoin(code);
      if (accepted) {
        sheetRevision.current++;
        setSheet(null);
      } else {
        setSheetFailed(true);
      }
    } catch {
      setSheetFailed(true);
    } finally {
      sendingNow.current = false;
      setSending(false);
    }
  }

  const sheetMessage = pasteError || (sheetFailed
    ? error || (sheet === 'create' ? '暂时无法创建房间，请重试。' : '无法加入房间，请核对房间码。')
    : '');

  return <SafeAreaView style={styles.page}>
    <Image accessible={false} source={lobbyTexture} resizeMode="cover" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',opacity:0.11}]}/>
    <LinearGradient pointerEvents="none" colors={['#F5EFE300','#F5EFE3AD','#F5EFE32B']} style={StyleSheet.absoluteFill}/>
    <ScrollView contentContainerStyle={styles.lobbyScroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}
        tintColor={colors.gold} colors={[colors.gold]} progressBackgroundColor={colors.raised} />}>
      <View style={styles.lobbyFrame}>
        <ImageBackground source={lobbyTexture} resizeMode="cover" style={styles.lobbyHero}>
          <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
            colors={['rgba(245,239,227,0.25)', 'rgba(237,227,207,0.72)', 'rgba(217,203,177,0.94)']} locations={[0, 0.55, 1]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
          <View style={styles.lobbyHeader}>
            <View style={styles.lobbyHeading}>
              <View style={styles.goldRule} />
              <Text accessibilityRole="header" style={styles.lobbyTitle}>织叙</Text>
              <Text style={styles.lobbySubtitle}>我的书卷</Text>
              <Text style={styles.lobbySlogan}>万千故事，自此交织。</Text>
            </View>
            <View style={styles.heroControl}>
              <IconButton icon={Info} label="关于织叙" disabled={busy} onPress={onAbout} />
              <IconButton icon={LogOut} label="退出登录" disabled={busy} onPress={onLogout} />
            </View>
          </View>
        </ImageBackground>
        <View style={styles.lobbyContent}>
          <View style={[styles.lobbyActions, stacked && styles.column]}>
            <View style={stacked ? undefined : styles.fill}>
              <Button label="创建房间" icon={Plus} disabled={busy} onPress={() => openSheet('create')} />
            </View>
            <View style={stacked ? undefined : styles.fill}>
              <Button label="加入房间" icon={KeyRound} tone="secondary" disabled={busy} onPress={() => openSheet('join')} />
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>我的对局</Text>
            <IconButton icon={RefreshCw} label="刷新对局" disabled={loading || refreshing} onPress={onRefresh} />
          </View>
          <Banner message={error} />
          {orderedRooms.length ? <View style={styles.rooms}>
            {orderedRooms.map((room, index) => <RoomCard key={room.id} room={room}
              featured={index === 0 && room.phase !== 'ENDED'} disabled={busy} onOpen={() => onOpen(room)}
              onManage={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                setManageError('');
                setRename(room.titleSuffix ?? '');
                setManaged(room);
              }} />)}
          </View> : loading ? <View style={styles.emptyState}>
            <Thread color={colors.gold} stage="lobby"/>
          </View> : !error ? <View style={styles.emptyState}>
            <FolderOpen size={24} color={colors.dim} strokeWidth={1.5} />
            <Text style={styles.muted}>暂无对局</Text>
          </View> : null}
        </View>
      </View>
    </ScrollView>

    {sheet && <Modal transparent animationType="slide" onRequestClose={closeSheet}
      statusBarTranslucent navigationBarTranslucent onShow={() => {
        if (sheet === 'join') codeInput.current?.focus();
      }}>
      <View style={styles.modalRoot}>
        <Pressable accessible={false} focusable={false} importantForAccessibility="no" onPress={closeSheet}
          style={StyleSheet.absoluteFill} />
        <KeyboardAvoidingView pointerEvents="box-none" style={styles.modalPosition}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <SafeAreaView accessibilityViewIsModal edges={['bottom', 'left', 'right']} style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>{sheet === 'create' ? '创建房间' : '加入房间'}</Text>
              <IconButton icon={X} label="关闭" disabled={locked} onPress={closeSheet} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
              contentContainerStyle={styles.sheetContent}>
              {sheet === 'create' ? <>
                <View style={styles.fieldGroup}>
                  <Text accessibilityRole="header" style={styles.roomTitle}>创建房间</Text>
                  <Text style={styles.muted}>由房主确认剧本后开局。可选悬疑推理、都市怪谈或情感悬疑。</Text>
                </View>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>玩家人数</Text>
                  <View style={styles.capacityRow} accessibilityRole="radiogroup" accessibilityLabel="玩家人数">
                    {capacities.map((size) => <Pressable key={size} accessibilityRole="radio"
                      aria-checked={capacity === size}
                      accessibilityLabel={`${size} 人`} accessibilityState={{ checked: capacity === size, disabled: locked }}
                      disabled={locked} onPress={() => { setCapacity(size); setSheetFailed(false); }}
                      style={({ pressed }) => [
                        styles.capacityChoice, capacity === size && styles.capacitySelected, pressed && styles.pressed,
                      ]}>
                      <Text style={[styles.capacityText, capacity === size && styles.capacityTextSelected]}>{size} 人</Text>
                    </Pressable>)}
                  </View>
                </View>
              </> : <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>房间码</Text>
                <View style={[styles.lobbyActions, stacked && styles.column]}>
                  <View style={[styles.fieldFrame, !stacked && styles.fill, codeFocused && styles.fieldFocused]}>
                    <TextInput ref={codeInput} value={code} onChangeText={updateCode} accessibilityLabel="四位数字房间码"
                      editable={!locked} keyboardType="number-pad" autoCorrect={false} autoComplete="off"
                      returnKeyType="go" onSubmitEditing={() => void submitSheet()}
                      onFocus={() => setCodeFocused(true)} onBlur={() => setCodeFocused(false)}
                      placeholder="四位数字" placeholderTextColor={colors.dim}
                      selectionColor={colors.gold} style={[styles.input, styles.codeInput]} />
                  </View>
                  <Button label="粘贴" icon={ClipboardPaste} tone="secondary" disabled={locked} onPress={() => void paste()} />
                </View>
              </View>}
              <Banner message={sheetMessage} />
              <Button label={sheet === 'create' ? '创建' : '加入'} icon={ArrowRight}
                busy={sending} disabled={busy || (sheet === 'join' && !validCode)} onPress={() => void submitSheet()} />
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </Modal>}

    <Sheet visible={!!managed} title="管理对局" onClose={() => { if (!manageBusy) setManaged(null); }} busy={manageBusy}>
      {managed && <>
        <Text style={styles.manageTitle}>{managed.scriptSelected ? managed.displayTitle : '待选剧本 · '+managed.code}</Text>
        <Text style={styles.muted}>剧本名固定，只修改“·”后的个人名称，其他玩家看不到。</Text>
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>个人副标题</Text>
          <View style={styles.fieldFrame}>
            <TextInput value={rename} onChangeText={setRename} maxLength={24} placeholder="留空使用本局默认名"
              placeholderTextColor={colors.dim} selectionColor={colors.gold} style={styles.input} />
          </View>
        </View>
        <Button label="保存名称" icon={PenLine} busy={manageBusy} onPress={() => {
          setManageBusy(true);
          setManageError('');
          const suffix = rename.trim() || null;
          void onRename(managed, suffix).then(() => setManaged(null)).catch((cause) => {
            setManageError(cause instanceof Error ? cause.message : '暂时无法改名。');
          }).finally(() => setManageBusy(false));
        }} />
        <Button label="导出 PDF" icon={Download} tone="secondary" disabled={!managed.canExport || manageBusy}
          onPress={() => {
            setManageBusy(true);
            setManageError('');
            void onExport(managed).catch((cause) => {
              setManageError(cause instanceof Error ? cause.message : '暂时无法导出。');
            }).finally(() => setManageBusy(false));
          }} />
        <Button label="删除我的记录" icon={Trash2} tone="secondary" disabled={!managed.canDelete || manageBusy}
          onPress={() => Alert.alert('删除这条记录？', '只会从你的书卷中移除，队友仍可保留这一局。此操作不可撤销。', [
            { text: '取消', style: 'cancel' },
            { text: '删除', style: 'destructive', onPress: () => {
              setManageBusy(true);
              setManageError('');
              void onDelete(managed).then(() => setManaged(null)).catch((cause) => {
                setManageError(cause instanceof Error ? cause.message : '暂时无法删除。');
              }).finally(() => setManageBusy(false));
            } },
          ])} />
        <Banner message={manageError} />
      </>}
    </Sheet>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  fill: { flex: 1 },
  loginScroll: { flexGrow: 1 },
  loginFrame: { width: '100%', maxWidth: 550, alignSelf: 'center' },
  loginHero: { justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: colors.panel },
  heroImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  heroCopy: { paddingHorizontal: 24, paddingTop: 34, paddingBottom: 20, gap: 6 },
  goldRule: { width: 31, height: 2, borderRadius: 1, backgroundColor: colors.gold, marginBottom: 5 },
  heroTitle: { color: colors.text, fontFamily: 'serif', fontSize: 43, fontWeight: '700', letterSpacing: 1.2 },
  heroNote: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  heroTagline: { color: colors.text, fontSize: 13, lineHeight: 20, letterSpacing: 0.5 },
  loginForm: { gap: 15, paddingHorizontal: 24, paddingTop: 10, paddingBottom: 26 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  fieldGroup: { gap: 7 },
  fieldLabel: { color: colors.text, fontSize: 14, lineHeight: 21, fontWeight: '600' },
  fieldFrame: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: 12,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.raised },
  fieldFocused: { borderColor: colors.gold },
  input: { flex: 1, color: colors.text, fontSize: 16, minHeight: 50, paddingHorizontal: 14, paddingVertical: 11 },
  visibility: { width: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  pressed: { opacity: 0.72 },
  lobbyScroll: { flexGrow: 1 },
  lobbyFrame: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingBottom: 24 },
  lobbyHero: { minHeight: 115, justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: colors.panel },
  lobbyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10,
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 17 },
  lobbyHeading: { flex: 1, alignItems: 'flex-start' },
  lobbyTitle: { color: colors.text, fontFamily: 'serif', fontSize: 33, fontWeight: '700', letterSpacing: 0.8 },
  lobbySubtitle: { color: colors.muted, fontSize: 13, letterSpacing: 2, marginTop: 1 },
  lobbySlogan: { color: colors.gold, fontSize: 13, lineHeight: 20, marginTop: 4 },
  heroControl: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#F8F3E8CC' },
  lobbyContent: { paddingHorizontal: 20, paddingTop: 14, gap: 10 },
  lobbyActions: { flexDirection: 'row', gap: 10 },
  column: { flexDirection: 'column' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  sectionTitle: { color: colors.text, flexShrink: 1, fontSize: 19, lineHeight: 27, fontWeight: '700' },
  rooms: { gap: 9 },
  stamp: {color:'#954333',fontWeight:'700',paddingHorizontal:6,paddingVertical:2,borderColor:'#AE6250',borderWidth:1.5,borderRadius:4,transform:[{rotate:'-7deg'}]},
  roomCard: { backgroundColor:'#EAE0C8', borderRadius: 13,
    paddingHorizontal: 14, paddingVertical: 13, gap: 10 },
  featuredCard: {backgroundColor:'#EAE0C8'},
  roomHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  roomTitle: { color: colors.text, fontFamily: 'serif', fontSize: 23, fontWeight: '700', flexShrink: 1 },
  roomStatus: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  activeStatus: { color: colors.green },
  roomFooter: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 9 },
  roomDetails: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9 },
  roomCount: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  roomMeta: { ...numbers,color: colors.muted, fontSize: 13, lineHeight: 19 },
  roomCode: { ...numbers,color: colors.muted, fontFamily: 'monospace', fontSize: 12, letterSpacing: 1.1 },
  roomLink: { flexDirection: 'row', flexShrink: 1, alignItems: 'center', gap: 5 },
  roomAction: { color: colors.gold, fontSize: 13, lineHeight: 19, fontWeight: '700', flexShrink: 1 },
  emptyState: { alignItems: 'center', justifyContent: 'center', minHeight: 96, gap: 8,
    borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.panel, padding: 14 },
  modalRoot: { flex: 1, backgroundColor: '#060A08AD' },
  modalPosition: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 600, maxHeight: '92%', alignSelf: 'center', paddingHorizontal: 20,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.panel,
    borderWidth: 1, borderColor: colors.border },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, gap: 10 },
  sheetContent: { gap: 15, paddingTop: 5, paddingBottom: 19 },
  capacityRow: { flexDirection: 'row', gap: 8 },
  capacityChoice: { flex: 1, minHeight: 49, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 8 },
  capacitySelected: { borderColor: colors.gold, backgroundColor: colors.raised },
  capacityText: { color: colors.muted, fontWeight: '600', fontSize: 15, textAlign: 'center' },
  capacityTextSelected: { color: colors.text },
  codeInput: { fontFamily: 'monospace' },
  manageTitle: { color: colors.text, fontFamily: 'serif', fontSize: 23, lineHeight: 32, fontWeight: '700' },
});
