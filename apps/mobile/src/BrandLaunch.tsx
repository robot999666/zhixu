import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Thread } from './Interaction';

const knot: { paper: string; paths: [string, string][] } = require('../assets/knot.json');

export function BrandLaunch({ ready }: { ready: boolean }) {
  const { height } = useWindowDimensions();
  const opacity = useRef(new Animated.Value(1)).current;
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const fade = Animated.timing(opacity, {
      toValue: 0,
      delay: 240,
      duration: 440,
      useNativeDriver: Platform.OS !== 'web',
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!active) return;
        if (reduce) setFinished(true);
        else
          fade.start(({ finished }) => {
            if (active && finished) setFinished(true);
          });
      });
    return () => {
      active = false;
      fade.stop();
    };
  }, [opacity, ready]);

  if (finished) return null;
  const small = height < 530;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden={ready}
      importantForAccessibility={ready ? 'no-hide-descendants' : 'auto'}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: knot.paper, alignItems: 'center', justifyContent: 'center', opacity },
      ]}
    >
      <Image
        source={require('../assets/zhixu-lobby.png')}
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.4 }]}
      />
      <Image
        source={require('../assets/zhixu-hero.png')}
        style={{ position: 'absolute', width: '100%', bottom: 0, height: '48%' }}
      />
      <LinearGradient
        colors={['#F5EFE300', knot.paper, knot.paper, '#F5EFE300']}
        locations={[0, 0.4, 0.56, 0.92]}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ position: 'absolute', bottom: '50%', paddingBottom: small ? 65 : 106, alignItems: 'center' }}>
        <Text
          style={{
            fontSize: small ? 34 : 50,
            letterSpacing: 10,
            paddingLeft: 10,
            color: '#392E22',
            fontWeight: '900',
            fontFamily: Platform.OS === 'web' ? 'STSong, SimSun, serif' : 'serif',
          }}
        >
          织叙
        </Text>
        {!small && (
          <Text style={{ color: '#845420', marginTop: 10, fontSize: 15, letterSpacing: 2 }}>
            万千故事，自此交织。
          </Text>
        )}
      </View>
      <View>
        <Svg width={small ? 186 : 288} height={small ? 186 : 288} viewBox="-24 -24 480 480">
          {knot.paths.map(([fill, d]) => (
            <Path key={d} d={d} fill={fill} />
          ))}
        </Svg>
      </View>
      <View style={{ position: 'absolute', top: '50%', paddingTop: small ? 64 : 100 }}>
        <Thread stage="start" color="#6B431B" />
      </View>
    </Animated.View>
  );
}
