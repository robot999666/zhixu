import type { PropsWithChildren, ReactNode, Ref } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CircleAlert, X, type LucideIcon } from 'lucide-react-native';

export const colors = {
  canvas: '#EDE5D5', panel: '#F8F3E8', raised: '#E4D9C4', border: '#CFC1A8',
  text: '#27251F', muted: '#6F695D', gold: '#97583D', ink: '#FFF9EC',
  error: '#963D32', green: '#536A54', dim: '#948A79',
};

export function Page({ children }: PropsWithChildren) {
  return <SafeAreaView style={styles.full} edges={['top', 'bottom']}>{children}</SafeAreaView>;
}

export function Header({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return <View style={styles.header}>
    <IconButton icon={ArrowLeft} label="返回" onPress={onBack} />
    <Text accessibilityRole="header" numberOfLines={1} style={styles.headerTitle}>{title}</Text>
    <View style={styles.headerRight}>{right}</View>
  </View>;
}

export function IconButton({ icon: Icon, label, onPress, disabled = false }: {
  icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, disabled && styles.inactive]}>
    <Icon size={20} color={colors.text} strokeWidth={1.8} />
  </Pressable>;
}

export function Button({ label, onPress, icon: Icon, tone = 'primary', disabled = false, busy = false }: {
  label: string; onPress: () => void; icon?: LucideIcon; tone?: 'primary' | 'secondary';
  disabled?: boolean; busy?: boolean;
}) {
  const inactive = disabled || busy;
  const secondary = tone === 'secondary';
  const tint = secondary ? colors.text : colors.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: inactive, busy }} disabled={inactive} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, inactive && styles.inactive, pressed && styles.pressed]}>
    {busy ? <ActivityIndicator size="small" color={tint} /> : Icon ? <Icon color={tint} size={18} strokeWidth={2} /> : null}
    <Text style={[styles.buttonLabel, { color: tint }]}>{label}</Text>
  </Pressable>;
}

export function Body({ children, muted = false }: PropsWithChildren<{ muted?: boolean }>) {
  return <Text style={[styles.body, muted && styles.muted]}>{children}</Text>;
}

export function Meta({ children, color = colors.dim }: PropsWithChildren<{ color?: string }>) {
  return <Text style={[styles.meta, { color }]}>{children}</Text>;
}

export function Title({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function SectionTitle({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>;
}

export function Surface({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[styles.surface, style]}>{children}</View>;
}

export function Field({ style, inputRef, ...props }: TextInputProps & { inputRef?: Ref<TextInput> }) {
  return <TextInput {...props} ref={inputRef} placeholderTextColor={colors.dim} selectionColor={colors.gold}
    style={[styles.field, props.multiline && styles.multiline, style]} />;
}

export function Banner({ message, retry }: { message: string; retry?: () => void }) {
  if (!message) return null;
  return <View style={styles.banner}>
    <CircleAlert color={colors.error} size={18} strokeWidth={1.8} />
    <Text accessibilityLiveRegion="polite" style={styles.bannerText}>{message}</Text>
    {retry && <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}><Text style={styles.retryText}>重试</Text></Pressable>}
  </View>;
}

export function Segment<T extends string>({ options, value, onChange, disabled = false }: {
  options: readonly { value: T; label: string }[];
  value: T; onChange: (value: T) => void; disabled?: boolean;
}) {
  return <View accessibilityRole="tablist" style={styles.segment}>
    {options.map((option) => <Pressable key={option.value} accessibilityRole="tab"
      accessibilityState={{ selected: option.value === value, disabled }} disabled={disabled} onPress={() => onChange(option.value)}
      style={({ pressed }) => [styles.segmentItem, option.value === value && styles.segmentSelected, pressed && styles.pressed]}>
      <Text style={[styles.segmentLabel, option.value === value && styles.segmentLabelSelected]}>{option.label}</Text>
    </Pressable>)}
  </View>;
}

export function Sheet({ visible, title, onClose, onShow, busy = false, children }: PropsWithChildren<{
  visible: boolean; title: string; onClose: () => void; onShow?: () => void; busy?: boolean;
}>) {
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} transparent animationType="slide" onShow={onShow} onRequestClose={() => { if (!busy) onClose(); }}
    statusBarTranslucent navigationBarTranslucent>
    <KeyboardAvoidingView style={styles.sheetRoot} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={busy ? undefined : onClose} />
      <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.sheetHeader}>
          <SectionTitle>{title}</SectionTitle>
          <IconButton icon={X} label="关闭" onPress={onClose} disabled={busy} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.sheetBody}>{children}</ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function Loading({ message }: { message: string }) {
  return <View style={styles.loading}><ActivityIndicator color={colors.gold} /><Meta>{message}</Meta></View>;
}

export const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: colors.canvas },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 57, paddingHorizontal: 14, gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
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
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.gold },
  secondaryButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.panel },
  buttonLabel: { flexShrink: 1, textAlign: 'center', fontSize: 15, lineHeight: 21, fontWeight: '700' },
  inactive: { opacity: 0.48 },
  pressed: { opacity: 0.72 },
  field: { backgroundColor: colors.raised, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 12,
    minHeight: 51, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16 },
  multiline: { minHeight: 136, textAlignVertical: 'top', lineHeight: 25 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 11, paddingHorizontal: 12,
    paddingVertical: 9, backgroundColor: '#30231F', borderWidth: 1, borderColor: '#674036' },
  bannerText: { flex: 1, fontSize: 13, lineHeight: 20, color: colors.error },
  retry: { minHeight: 42, paddingHorizontal: 5, justifyContent: 'center' },
  retryText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  segment: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 13,
    borderWidth: 1, borderColor: colors.border, backgroundColor: '#141C16' },
  segmentItem: { flex: 1, minHeight: 41, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 7 },
  segmentSelected: { backgroundColor: '#2C3A2E' },
  segmentLabel: { color: colors.muted, fontSize: 13, lineHeight: 19, fontWeight: '700', textAlign: 'center' },
  segmentLabelSelected: { color: colors.text },
  sheetRoot: { flex: 1, backgroundColor: '#0000009A', justifyContent: 'flex-end' },
  sheet: { maxHeight: '94%', width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.panel,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 4 },
  sheetBody: { gap: 14, paddingBottom: 7 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
});
