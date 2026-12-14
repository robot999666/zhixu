import { forwardRef, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable as NativePressable,
  Text,
  View,
  type PressableProps,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Path, Circle } from 'react-native-svg';

export const numbers = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] };
export function vibrate(strong = false) {
  if (Platform.OS !== 'web')
    void Haptics.impactAsync(
      strong ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
    ).catch(() => {});
}

// One feedback layer for every interactive surface. Keep invisible dismiss areas still.
export const Pressable = forwardRef<View, PressableProps>(function Pressable(
  { style, onHoverIn, onHoverOut, ...props },
  ref,
) {
  const [over, setOver] = useState(false);
  const disabled = props.disabled || props.accessibilityState?.disabled;
  const silent = props.accessible === false;
  return (
    <NativePressable
      {...props}
      ref={ref}
      onHoverIn={(e) => {
        setOver(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setOver(false);
        onHoverOut?.(e);
      }}
      style={(state) => [
        typeof style === 'function' ? style(state) : style,
        !silent &&
          (disabled
            ? { opacity: props.accessibilityState?.selected || props.accessibilityState?.busy ? 1 : 0.55 }
            : state.pressed
              ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
              : over
                ? { opacity: 0.9, transform: [{ scale: 1.012 }] }
                : null),
      ]}
    />
  );
});

const phrases: Record<string, string[]> = {
  start: ['展开书卷…', '正在找回上次停笔的地方…', '穿好最后一根金线…'],
  login: ['正在核对你的署名…', '正在打开个人书卷…', '书签已翻到上次那页…'],
  lobby: ['正在整理你的对局…', '正在找回旧书签…', '按最近落笔的时间排列…'],
  scripts: ['正在翻开剧本目录…', '正在整理角色卡…', '哪一个故事会先开场？'],
  room: ['正在同步房间…', '正在核对同伴的席位…', '正在接续你们的故事…'],
  recap: ['正在整理对局档案…', '把每个人的行动按时间排好…', '正在装订这一局的故事…'],
  'line-two': ['列车驶入隧道，广播里响起电流声…', '车窗上的倒影慢了半拍…', '下一站的灯亮了起来…'],
  reunion: ['有人把杯子轻轻放回桌上…', '正在核对各自记得的那一晚…', '走廊里的脚步声近了…'],
  'midnight-archive': ['正在核对借阅凭条…', '灯下的纸页沙沙作响…', '正在整理各人的证词…'],
};
export function Thread({ color, stage, compact = false }: { color: string; stage?: string; compact?: boolean }) {
  const [index, set] = useState(0);
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(phase, { toValue, duration: 980, useNativeDriver: Platform.OS !== 'web' }),
        ),
      ),
    );
    let live = true;
    function motion(reduce: boolean) {
      if (!live) return;
      loop.stop();
      phase.setValue(reduce ? 0.65 : 0);
      if (!reduce) loop.start();
    }
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', motion);
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(motion)
      .catch(() => motion(false));
    const timer = stage ? setInterval(() => set((n) => n + 1), 4100) : undefined;
    return () => {
      live = false;
      sub.remove();
      loop.stop();
      clearInterval(timer);
    };
  }, [phase, stage]);
  const mark =
    stage === 'line-two'
      ? 'M1 10H14L20 3L29 17L35 10H49'
      : stage === 'reunion'
        ? 'M2 4H48V17H2ZM2 4L25 14L48 4'
        : 'M1 10H15L25 2L35 10L25 18L15 10H49';
  return (
    <View
      style={{
        alignItems: 'center',
        gap: compact ? 8 : 6,
        flexDirection: compact ? 'row' : 'column',
        justifyContent: 'center',
      }}
    >
      <Animated.View style={{ opacity: phase.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }}>
        <Svg viewBox="0 0 50 20" width={compact ? 24 : 56} height={18}>
          <Path d={mark} stroke={color} strokeWidth={2} fill="none" />
          <Circle cx={25} cy={10} r={2} fill={color} />
        </Svg>
      </Animated.View>
      {stage && (
        <Text style={{ color, fontSize: 14, lineHeight: 22, textAlign: 'center', flexShrink: 1 }}>
          {(phrases[stage] ?? phrases.room)[index % 3]}
        </Text>
      )}
    </View>
  );
}
