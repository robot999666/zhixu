import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Body, Header, Meta, Page, SectionTitle, Surface, Title, appPalette } from './ui';

const values = [
  { term: '自由', text: '以自然语言作为交互方式，让玩家充分表达自己的想法与行动，减少固定选项对想象力的限制。' },
  { term: '共创', text: '每位玩家都拥有独立的角色与故事线，通过多人互动共同塑造剧情走向与世界发展。' },
  { term: '沉浸', text: '通过细腻的文字叙事、环境描写、人物塑造与具有因果关联的世界反馈，让玩家产生真实的参与感。' },
  { term: '未知', text: '故事的发展不完全确定，每一次选择都可能引发新的事件、关系与结局，使每段冒险拥有独特性。' },
  { term: '无限', text: '品牌不局限于武侠、悬疑、西幻、科幻、历史或恐怖等特定题材，能够承载多种世界观与叙事风格。' },
];

const palette = [
  { name: '暖米白', hex: '#F5EFE3' },
  { name: '宣纸黄', hex: '#EDE3CF' },
  { name: '温润古金', hex: '#C8A96E' },
  { name: '浅琥珀色', hex: '#D6B77C' },
  { name: '深墨色', hex: '#2B2620' },
];

export function AboutScreen({ onBack }: { onBack: () => void }) {
  return <Page>
    <Header title="关于织叙" onBack={onBack} />
    <ScrollView contentContainerStyle={s.page}>
      <View style={s.hero}>
        <Title>织叙</Title>
        <Meta>WeaveTale · 多人自由文字冒险游戏</Meta>
      </View>

      <Surface>
        <Meta color={appPalette.gold}>品牌定位</Meta>
        <Body>以文字为交互媒介，以自由探索为核心玩法，以多人共创为叙事机制，构建具有沉浸感、开放性与无限可能的故事世界。</Body>
      </Surface>

      <SectionTitle>核心理念</SectionTitle>
      <Surface>
        <Body>以文字为线，以选择为梭，以世界为布。</Body>
        <Body muted>每个人都是故事的一根线，每一次选择都是一次编织。织叙强调涌现式叙事：故事并非完全由预设剧本决定，而是由角色行为、人物关系、环境变化与玩家决策共同推动。</Body>
        <Body muted>织叙不是一本等待阅读的故事书，而是一个等待被创造的世界。</Body>
      </Surface>

      <SectionTitle>核心价值</SectionTitle>
      {values.map((value) => <Surface key={value.term}>
        <View style={s.row}><Text style={s.term}>{value.term}</Text></View>
        <Body muted>{value.text}</Body>
      </Surface>)}

      <SectionTitle>品牌宣传语</SectionTitle>
      <Surface>
        <Body>主宣传语：万千故事，自此交织。</Body>
        <Body muted>品牌理念：每个人，都是故事的一根线。</Body>
        <Body muted>执文字为线，织万千可能。· 世界未完，故事由你。· 你的故事，与他人的命运交织。· 没有既定剧本，只有未知旅途。</Body>
      </Surface>

      <SectionTitle>图标设计理念</SectionTitle>
      <Surface>
        <Body>主题：命运织结。以三根连续、流畅的金色丝线相互穿插、环绕与交织，形成具有几何美感的抽象叙事之结。每根丝线象征一位独立的故事参与者，交汇处象征相遇、互动与命运交织；延伸的线条寓意尚未结束的故事与无限可能。</Body>
      </Surface>

      <SectionTitle>品牌视觉风格</SectionTitle>
      <Surface>
        <Body muted>新中式书卷美学与现代极简主义结合，温润、典雅、文艺、神秘而富有想象力。主色调采用黄白配色，以暖米白、宣纸黄为基底，搭配古金与浅琥珀色。</Body>
        {palette.map((color) => <View key={color.hex} style={s.swatchRow}>
          <View style={[s.swatch, { backgroundColor: color.hex }]} />
          <Body>{color.name}</Body><Meta>{color.hex}</Meta>
        </View>)}
      </Surface>

      <SectionTitle>品牌介绍</SectionTitle>
      <Surface>
        <Body>织叙是一款以多人共创为核心的自由文字冒险游戏。在这里，文字不再只是故事的载体，也是改变世界的力量。每位玩家都能成为独立的故事主角，通过自由表达、探索与互动，与其他玩家共同推动世界演进。没有唯一的故事主线，也没有必须抵达的结局，每一次相遇、每一个决定，都可能成为全新故事的起点。</Body>
        <Body muted>万千故事，自此交织。</Body>
      </Surface>
    </ScrollView>
  </Page>;
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32, gap: 16 },
  hero: { gap: 4, paddingTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  term: { color: appPalette.text, fontFamily: 'serif', fontSize: 20, lineHeight: 28, fontWeight: '700' },
  swatchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 26, height: 26, borderRadius: 8, borderWidth: 1, borderColor: appPalette.border },
});
