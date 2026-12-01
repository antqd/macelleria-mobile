/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image requires. */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import type { Category } from './catalog';
import { dark, Icon, red } from './ui';

const features: Record<string, { icon: 'chef-hat' | 'food-steak' | 'tag-outline'; photo: ImageSourcePropType; title: string }> = {
  preparati: { icon: 'chef-hat', photo: require('../assets/involtini.jpg'), title: 'Preparati\ndel giorno' },
  tagli: { icon: 'food-steak', photo: require('../assets/t-bone.jpg'), title: 'Tagli\ntradizionali' },
  offerte: { icon: 'tag-outline', photo: require('../assets/polpette.jpg'), title: 'Offerte\ndel giorno' },
};

export default function StoreHome({ categories, open, error, retry }: {
  categories?: Category[]; open: (id: string) => void; error: string; retry: () => void;
}) {
  const { height } = useWindowDimensions();
  const compact = height < 750;
  const cards = categories ?? [
    { id: '', slug: 'preparati', name: 'Preparati del giorno' },
    { id: '', slug: 'tagli', name: 'Tagli tradizionali' },
    { id: '', slug: 'offerte', name: 'Offerte del giorno' },
  ];
  return <View style={styles.home}>
    <Image source={require('../assets/store-hero.jpg')} resizeMode="cover" style={styles.background} accessible={false} />
    <View pointerEvents="none" style={styles.shade} />
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, compact && styles.compactContent]}>
      <View style={[styles.hero, compact && styles.compactHero]}>
        <View accessibilityLabel="Macelleria Chiappetta, dal 1988" accessible style={styles.brand}>
          <Image source={require('../assets/longhorn.png')} resizeMode="contain" style={styles.mark} accessible={false} />
          <Text style={styles.eyebrow}>MACELLERIA</Text>
          <Text style={styles.wordmark}>CHIAPPETTA</Text>
          <Text style={styles.year}>Dal 1988</Text>
          <View style={styles.flag}>
            <View style={[styles.stripe, { backgroundColor: '#168544' }]} />
            <View style={[styles.stripe, { backgroundColor: '#FFF' }]} />
            <View style={[styles.stripe, { backgroundColor: '#DD1318' }]} />
          </View>
        </View>
        <Text accessibilityRole="header" style={styles.tagline}>{'La tua macelleria,\nsempre con te.'}</Text>
      </View>
      <View style={styles.cards}>
        {cards.map(category => {
          const feature = features[category.slug];
          const customPhoto = 'imageUrl' in category && category.imageUrl;
          return <Pressable key={category.slug} accessibilityRole="button" accessibilityLabel={category.name}
            onPress={() => open(category.id || category.slug)} style={({ pressed }) => [styles.card, compact && styles.compactCard, pressed && { opacity: 0.8 }]}>
            <Image source={customPhoto ? { uri: customPhoto } : feature?.photo ?? features.preparati.photo}
              resizeMode="cover" style={styles.thumb} accessible={false} />
            <View style={styles.thumbSpace} />
            <View style={[styles.symbol, category.slug === 'offerte' && styles.offer]}>
              {category.slug === 'offerte' ? <Text style={styles.percent}>%</Text> : <MaterialCommunityIcons name={feature?.icon ?? 'tag-outline'} color="#FFF" size={32} />}
            </View>
            <Text style={styles.cardText}>{feature?.title ?? category.name}</Text>
            <View style={styles.chevron}><Icon name="chevron-forward" color="#FFF" size={20} /></View>
          </Pressable>;
        })}
        {categories?.length === 0 && <Text style={styles.cardText}>Non ci sono categorie disponibili al momento.</Text>}
        {!!error && <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
          <Text style={styles.cardText}>Ricarica il catalogo</Text>
        </Pressable>}
      </View>
    </ScrollView>
  </View>;
}

const serif = 'Georgia';
const styles = StyleSheet.create({
  home: { flex: 1, backgroundColor: dark },
  background: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 41 },
  compactContent: { paddingBottom: 12 },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: '#00000026' },
  hero: { flexGrow: 1, minHeight: 312, paddingTop: 26, paddingHorizontal: 6, paddingBottom: 20, justifyContent: 'flex-start', gap: 20 },
  compactHero: { minHeight: 263, paddingTop: 13, paddingBottom: 10, gap: 13 },
  brand: { alignItems: 'center', alignSelf: 'center', gap: 1 },
  mark: { width: 84, height: 63, marginBottom: 4 },
  eyebrow: { color: '#FFF', fontFamily: serif, fontSize: 17, letterSpacing: 4.1 },
  wordmark: { color: '#FFF', fontFamily: serif, fontSize: 26, fontWeight: '700', letterSpacing: 1 },
  year: { color: '#FFF', fontSize: 15, letterSpacing: 1.5, marginTop: 1 },
  flag: { flexDirection: 'row', width: 96, height: 3, marginTop: 5 },
  stripe: { flex: 1 },
  tagline: { color: '#FFF', fontWeight: '800', letterSpacing: -1.6, fontSize: 33, lineHeight: 37, marginTop: 4, marginBottom: 8, textShadowColor: '#0009', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 9 },
  cards: { gap: 13 },
  compactCard: { minHeight: 78 },
  card: { minHeight: 99, backgroundColor: '#150B07D9', borderColor: '#AEA39A80', borderWidth: 1, borderRadius: 17, overflow: 'hidden', flexDirection: 'row', alignItems: 'center' },
  thumb: { position: 'absolute', top: 0, bottom: 0, left: 0, width: '33%', height: '100%' },
  thumbSpace: { width: '33%' },
  symbol: { width: 62, height: 60, justifyContent: 'center', alignItems: 'center' },
  offer: { backgroundColor: '#A00005', width: 52, height: 52, borderRadius: 26, marginHorizontal: 5, transform: [{ rotate: '-9deg' }] },
  percent: { fontSize: 33, color: '#FFF', fontWeight: '600' },
  cardText: { flex: 1, color: '#FFF', fontSize: 19, lineHeight: 22, fontWeight: '700', letterSpacing: -0.5 },
  chevron: { marginHorizontal: 11 },
  retry: { alignItems: 'center', padding: 10, borderRadius: 12, borderWidth: 1, borderColor: red, backgroundColor: dark },
});
