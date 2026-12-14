import { useEffect, useRef, useState, type RefObject } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { privateStorage } from './api';
import { scriptPalette } from './ui';

export const amber = '#EDBE79';
export const paper = '#EAE0C8';
export const tapped = { opacity: 0.84, transform: [{ scale: 0.97 }] };
export function tick() {
  if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
}
const themes = {
  'line-two': {
    ...scriptPalette,
    canvas: '#0C1B23',
    panel: '#163440',
    raised: '#1E424D',
    border: '#2A4B59',
    accent: '#91E5EF',
    gold: '#91E5EF',
  },
  reunion: {
    ...scriptPalette,
    canvas: '#231A15',
    panel: '#402D22',
    raised: '#50382B',
    border: '#584232',
    accent: '#F5C18F',
    gold: '#F5C18F',
  },
};
export function paletteFor(id: string) {
  return id === 'line-two' ? themes['line-two'] : id === 'reunion' ? themes.reunion : scriptPalette;
}

export function Motif({ id, small = false }: { id: string; small?: boolean }) {
  const tint = paletteFor(id).accent;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={{
        position: 'absolute',
        right: small ? -10 : -38,
        top: small ? -14 : 0,
        opacity: small ? 0.21 : 0.115,
      }}
    >
      <Svg width={small ? 136 : 305} height={small ? 120 : 268} viewBox="0 0 250 220">
        <G stroke={tint} fill="none" strokeWidth={2}>
          {id === 'line-two' ? (
            <>
              <Path d="M0 39H87L162 114H250M25 10H93L166 83H250M45 200L199 46V0M59 209L214 54V0" />
              {[38, 87, 206].map((x) => (
                <Circle key={x} cx={x} cy={x > 100 ? 114 : 39} r={6} fill={paletteFor(id).panel} />
              ))}
              <Circle cx={161} cy={114} r={32} />
              <Circle cx={161} cy={114} r={24} />
              <Path d="M161 96V114L177 121" />
            </>
          ) : id === 'reunion' ? (
            <G rotation={-14} origin="150,94">
              <Rect x={74} y={34} width={136} height={106} rx={2} />
              <Rect x={81} y={41} width={122} height={80} />
              <Path d="M82 109L121 72L149 102L173 82L203 110 M21 154H234V215H21Z M21 154L127 202L234 154M21 215L89 185M234 215L164 185" />
              <Circle cx={162} cy={60} r={10} />
            </G>
          ) : (
            <>
              <Path d="M28 195V54H97L115 71H227V195Z M43 54V32H203V71 M57 32V15H185V32 M57 103H170 M57 118H127 M57 133H143" />
              <Circle cx={182} cy={154} r={28} />
              <Circle cx={182} cy={154} r={22} />
            </>
          )}
        </G>
      </Svg>
    </View>
  );
}

const waits: Record<string, string[]> = {
  'line-two': ['列车驶入隧道，广播里响起电流声…', '车窗上的倒影慢了半拍…', '下一站的灯亮了起来…'],
  reunion: ['有人把杯子轻轻放回桌上…', '正在核对各自记得的那一晚…', '走廊里的脚步声近了…'],
  'midnight-archive': ['正在核对借阅凭条…', '灯下的纸页沙沙作响…', '正在整理各人的证词…'],
};
export function WaitingBeat({ id }: { id: string }) {
  const [i, set] = useState(0);
  const opacity = useRef(new Animated.Value(0.38)).current;
  useEffect(() => {
    const blink = Animated.loop(
      Animated.sequence(
        [1, 0.38].map((toValue) =>
          Animated.timing(opacity, { toValue, duration: 880, useNativeDriver: Platform.OS !== 'web' }),
        ),
      ),
    );
    blink.start();
    const timer = setInterval(() => set((n) => n + 1), 4400);
    return () => {
      blink.stop();
      clearInterval(timer);
    };
  }, [opacity]);
  return (
    <Animated.Text style={{ color: paletteFor(id).accent, opacity, fontSize: 14 }}>
      ◆ {(waits[id] ?? waits['midnight-archive'])[i % 3]}
    </Animated.Text>
  );
}

const steps = [
  ['我的档案', '查看你的身份、与他人的关系和秘密任务。标题下的锁形条可以随时收起。'],
  ['倒计时', '这是本轮剩余的行动时间。全部提交后会提前结算，时间到也会继续。'],
  ['大家说', '点这里展开团队聊天。消息全员可见，讨论不占用行动机会。'],
  ['写下行动', '自由描述你想做的事，也可以点上方建议填入，再按箭头提交。'],
];
type Target = RefObject<View | null>;
const key = 'zhixu.guide.play.v1';
export function Tour({ targets, root }: { targets: Target[]; root: Target }) {
  const [index, set] = useState(-1);
  const [box, locate] = useState<{ x: number; y: number; w: number; h: number; height: number } | null>(null);
  const { width, height } = useWindowDimensions();
  const glow = useRef(new Animated.Value(0.4)).current;
  const target = targets[index];
  useEffect(() => {
    let live = true;
    const saved =
      Platform.OS === 'web'
        ? Promise.resolve().then(() => window.localStorage.getItem(key))
        : privateStorage.get(key);
    void saved
      .catch(() => null)
      .then((value) => {
        if (live && !value) set(0);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (index < 0) return;
    const blink = Animated.loop(
      Animated.sequence(
        [1, 0.5].map((toValue) =>
          Animated.timing(glow, { toValue, duration: 850, useNativeDriver: Platform.OS !== 'web' }),
        ),
      ),
    );
    blink.start();
    let live = true;
    const measure = () =>
      root.current?.measureInWindow((left, top, _, rh) =>
        target.current?.measureInWindow((x, y, w, h) => {
          if (live && w && h) locate({ x: x - left - 3, y: y - top - 3, w: w + 6, h: h + 6, height: rh });
        }),
      );
    const timer = setTimeout(measure, 160);
    const settle = setTimeout(measure, 550);
    return () => {
      live = false;
      clearTimeout(timer);
      clearTimeout(settle);
      blink.stop();
    };
  }, [target, index, width, height, root, glow]);
  const finish = () => {
    set(-1);
    if (Platform.OS === 'web') {
      try {
        window.localStorage.setItem(key, '1');
      } catch {
        /* Private browsing. */
      }
    } else void privateStorage.set(key, '1').catch(() => {});
  };
  if (index < 0 || !box) return null;
  const { x, y, w, h } = box;
  const shade = { backgroundColor: 'rgba(3,8,9,0.82)', position: 'absolute' as const };
  return (
    <View
      style={[StyleSheet.absoluteFill, { zIndex: 50 }]}
      accessibilityViewIsModal
      onStartShouldSetResponder={() => true}
    >
      <View style={[shade, { left: 0, right: 0, top: 0, height: y }]} />
      <View style={[shade, { left: 0, right: 0, top: y + h, bottom: 0 }]} />
      <View style={[shade, { left: 0, width: x, top: y, height: h }]} />
      <View style={[shade, { left: x + w, right: 0, top: y, height: h }]} />
      <Animated.View
        style={{
          position: 'absolute',
          left: x,
          top: y,
          width: w,
          height: h,
          borderRadius: 14,
          borderColor: amber,
          borderWidth: 2,
          opacity: glow,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          ...(y > box.height / 2 ? { bottom: box.height - y + 12 } : { top: y + h + 12 }),
          padding: 16,
          gap: 10,
          backgroundColor: '#FAF2E1',
          borderRadius: 18,
        }}
      >
        <Text style={{ color: '#503416', fontSize: 18, fontWeight: '700' }}>
          {index + 1} / 4 {steps[index][0]}
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 23, color: '#403A30' }}>{steps[index][1]}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" onPress={finish} style={{ padding: 12 }}>
            <Text style={{ color: '#695537' }}>跳过</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tick();
              if (index === 3) finish();
              else set(index + 1);
            }}
            style={({ pressed }) => [
              { paddingHorizontal: 22, paddingVertical: 12, borderRadius: 22, backgroundColor: '#34493C' },
              pressed && tapped,
            ]}
          >
            <Text style={{ color: '#FFF5DD', fontWeight: '700' }}>{index === 3 ? '开始行动' : '下一步'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
