import { createContext, useContext, useMemo, useEffect, useRef, type PropsWithChildren, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CircleAlert, X, type LucideIcon } from 'lucide-react-native';

export interface Palette {
  canvas: string;
  panel: string;
  raised: string;
  border: string;
  text: string;
  muted: string;
  gold: string;
  accent: string;
  ink: string;
  error: string;
  green: string;
  dim: string;
  segment: string;
  segmentSelected: string;
  banner: string;
  bannerBorder: string;
  sheetScrim: string;
}

export const appPalette: Palette = {
  canvas: '#F5EFE3',
  panel: '#EDE3CF',
  raised: '#E6DAC1',
  border: '#CBBFA6',
  text: '#2B2620',
  muted: '#6F6554',
  gold: '#9A7B45',
  accent: '#C8A96E',
  ink: '#2B2620',
  error: '#963D32',
  green: '#536A54',
  dim: '#948A79',
  segment: '#E7DCC2',
  segmentSelected: '#F5EFE3',
  banner: '#F3E3D7',
  bannerBorder: '#C99B88',
  sheetScrim: '#2B262099',
};

export const scriptPalette: Palette = {
  canvas: '#0E1512',
  panel: '#19251D',
  raised: '#223026',
  border: '#37463B',
  text: '#F1E9D8',
  muted: '#B7B5A8',
  gold: '#C8A96E',
  accent: '#C8A96E',
  ink: '#101712',
  error: '#D98B7F',
  green: '#AFC7A2',
  dim: '#88968A',
  segment: '#19251D',
  segmentSelected: '#223026',
  banner: '#261F1A',
  bannerBorder: '#5A4438',
  sheetScrim: '#000000B3',
};

// Backward-compatible alias for the app shell palette.
export const colors = appPalette;

const ThemeContext = createContext<Palette>(appPalette);

export function ThemeProvider({ value, children }: { value: Palette; children: ReactNode }) {
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function usePalette() {
  return useContext(ThemeContext);
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    full: { flex: 1, backgroundColor: colors.canvas },
    header: { flexDirection: 'row', alignItems: 'center', minHeight: 57, paddingHorizontal: 14, gap: 8,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.canvas },
    headerTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
    headerRight: { minWidth: 44, alignItems: 'flex-end' },
    iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
    title: { color: colors.text, fontFamily: 'serif', fontWeight: '700', fontSize: 32, lineHeight: 43 },
    sectionTitle: { color: colors.text, fontSize: 18, lineHeight: 26, fontWeight: '700' },
    body: { color: colors.text, fontSize: 15, lineHeight: 25 },
    muted: { color: colors.muted },
    meta: { fontSize: 12, lineHeight: 19, fontWeight: '600' },
    surface: { gap: 10, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.panel },
    button: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', minHeight: 49, gap: 9,
      borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.accent },
    secondaryButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.panel },
    buttonLabel: { flexShrink: 1, textAlign: 'center', fontSize: 15, lineHeight: 21, fontWeight: '700' },
    inactive: { opacity: 0.48 },
    pressed: { opacity: 0.72 },
    field: { backgroundColor: colors.raised, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 12,
      minHeight: 51, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16 },
    multiline: { minHeight: 136, textAlignVertical: 'top', lineHeight: 25 },
    banner: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 11, paddingHorizontal: 12,
      paddingVertical: 9, backgroundColor: colors.banner, borderWidth: 1, borderColor: colors.bannerBorder },
    bannerText: { flex: 1, fontSize: 13, lineHeight: 20, color: colors.error },
    retry: { minHeight: 42, paddingHorizontal: 5, justifyContent: 'center' },
    retryText: { color: colors.text, fontSize: 13, fontWeight: '700' },
    segment: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 13,
      borderWidth: 1, borderColor: colors.border, backgroundColor: colors.segment },
    segmentItem: { flex: 1, minHeight: 41, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 7 },
    segmentSelected: { backgroundColor: colors.segmentSelected },
    segmentLabel: { color: colors.muted, fontSize: 13, lineHeight: 19, fontWeight: '700', textAlign: 'center' },
    segmentLabelSelected: { color: colors.text },
    sheetRoot: { flex: 1, backgroundColor: colors.sheetScrim, justifyContent: 'flex-end' },
    sheet: { maxHeight: '94%', width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20,
      borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.panel,
      borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
    sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 4 },
    sheetBody: { gap: 14, paddingBottom: 7 },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  });
}

// Color-free shared styles used across screens.
export const styles = StyleSheet.create({
  full: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  flex: { flex: 1 },
  pressed: { opacity: 0.72 },
  inactive: { opacity: 0.48 },
});

const styleCache = new Map<Palette, ReturnType<typeof makeStyles>>();

function useStyles() {
  const colors = usePalette();
  return useMemo(() => {
    let next = styleCache.get(colors);
    if (!next) {
      next = makeStyles(colors);
      styleCache.set(colors, next);
    }
    return next;
  }, [colors]);
}

export function Page({ children }: PropsWithChildren) {
  const s = useStyles();
  return <SafeAreaView style={s.full} edges={['top', 'bottom']}>{children}</SafeAreaView>;
}

export function Header({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  const s = useStyles();
  return <View style={s.header}>
    <IconButton icon={ArrowLeft} label="返回" onPress={onBack} />
    <Text accessibilityRole="header" numberOfLines={1} style={s.headerTitle}>{title}</Text>
    <View style={s.headerRight}>{right}</View>
  </View>;
}

export function IconButton({ icon: Icon, label, onPress, disabled = false }: {
  icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean;
}) {
  const colors = usePalette();
  const s = useStyles();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [s.iconButton, pressed && s.pressed, disabled && s.inactive]}>
    <Icon size={20} color={colors.text} strokeWidth={1.8} />
  </Pressable>;
}

export function Button({ label, onPress, icon: Icon, tone = 'primary', disabled = false, busy = false }: {
  label: string; onPress: () => void; icon?: LucideIcon; tone?: 'primary' | 'secondary';
  disabled?: boolean; busy?: boolean;
}) {
  const colors = usePalette();
  const s = useStyles();
  const inactive = disabled || busy;
  const secondary = tone === 'secondary';
  const tint = secondary ? colors.text : colors.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: inactive, busy }} disabled={inactive} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondaryButton, inactive && s.inactive, pressed && s.pressed]}>
    {busy ? <ActivityIndicator size="small" color={tint} /> : Icon ? <Icon color={tint} size={18} strokeWidth={2} /> : null}
    <Text style={[s.buttonLabel, { color: tint }]}>{label}</Text>
  </Pressable>;
}

export function Body({ children, muted = false }: PropsWithChildren<{ muted?: boolean }>) {
  const s = useStyles();
  return <Text style={[s.body, muted && s.muted]}>{children}</Text>;
}

export function Meta({ children, color }: PropsWithChildren<{ color?: string }>) {
  const colors = usePalette();
  const s = useStyles();
  return <Text style={[s.meta, { color: color ?? colors.dim }]}>{children}</Text>;
}

export function Title({ children }: PropsWithChildren) {
  const s = useStyles();
  return <Text accessibilityRole="header" style={s.title}>{children}</Text>;
}

export function SectionTitle({ children }: PropsWithChildren) {
  const s = useStyles();
  return <Text accessibilityRole="header" style={s.sectionTitle}>{children}</Text>;
}

export function Surface({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const s = useStyles();
  return <View style={[s.surface, style]}>{children}</View>;
}

export function Field({ style, inputRef, ...props }: TextInputProps & { inputRef?: Ref<TextInput> }) {
  const colors = usePalette();
  const s = useStyles();
  return <TextInput {...props} ref={inputRef} placeholderTextColor={colors.dim} selectionColor={colors.gold}
    style={[s.field, props.multiline && s.multiline, style]} />;
}

export function Banner({ message, retry }: { message: string; retry?: () => void }) {
  const colors = usePalette();
  const s = useStyles();
  if (!message) return null;
  return <View style={s.banner}>
    <CircleAlert color={colors.error} size={18} strokeWidth={1.8} />
    <Text accessibilityLiveRegion="polite" style={s.bannerText}>{message}</Text>
    {retry && <Pressable accessibilityRole="button" onPress={retry} style={s.retry}><Text style={s.retryText}>重试</Text></Pressable>}
  </View>;
}

export function Segment<T extends string>({ options, value, onChange, disabled = false }: {
  options: readonly { value: T; label: string }[];
  value: T; onChange: (value: T) => void; disabled?: boolean;
}) {
  const s = useStyles();
  return <View accessibilityRole="tablist" style={s.segment}>
    {options.map((option) => <Pressable key={option.value} accessibilityRole="tab"
      accessibilityState={{ selected: option.value === value, disabled }} disabled={disabled} onPress={() => onChange(option.value)}
      style={({ pressed }) => [s.segmentItem, option.value === value && s.segmentSelected, pressed && s.pressed]}>
      <Text style={[s.segmentLabel, option.value === value && s.segmentLabelSelected]}>{option.label}</Text>
    </Pressable>)}
  </View>;
}

export function Sheet({ visible, title, onClose, onShow, busy = false, children }: PropsWithChildren<{
  visible: boolean; title: string; onClose: () => void; onShow?: () => void; busy?: boolean;
}>) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} transparent animationType="slide" onShow={onShow} onRequestClose={() => { if (!busy) onClose(); }}
    statusBarTranslucent navigationBarTranslucent>
    <KeyboardAvoidingView style={s.sheetRoot} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={busy ? undefined : onClose} />
      <View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={s.sheetHeader}>
          <SectionTitle>{title}</SectionTitle>
          <IconButton icon={X} label="关闭" onPress={onClose} disabled={busy} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
          contentContainerStyle={s.sheetBody}>{children}</ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function Loading({ message }: { message: string }) {
  const colors = usePalette();
  const s = useStyles();
  const opacity = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([1,0.4].map(toValue =>
      Animated.timing(opacity,{toValue,duration:760,useNativeDriver:false}))));
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);
  return <View style={s.loading}>
    <Animated.Text style={{opacity,color:colors.gold,fontSize:22}}>─ ◇ ─</Animated.Text>
    <Meta>{message}</Meta>
  </View>;
}
