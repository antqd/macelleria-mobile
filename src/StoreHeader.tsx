import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, ui, type IconName } from './ui';

export default function StoreHeader({ title, description, back, icon, action }: {
  title: string;
  description?: string;
  back: () => void;
  icon?: IconName;
  action?: { label: string; icon: IconName; onPress: () => void };
}) {
  const stacked = Boolean(description);
  return <View style={styles.header}>
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Indietro" style={ui.iconButton} onPress={back}>
        <Icon name={icon ?? 'arrow-back'} color="#FFF" size={26} />
      </Pressable>
      <View style={styles.fill}>
        {!stacked && <Text accessibilityRole="header" style={styles.title}>{title}</Text>}
      </View>
      {action && <Pressable accessibilityRole="button" accessibilityLabel={action.label} style={ui.iconButton} onPress={action.onPress}>
        <Icon name={action.icon} color="#FFF" size={24} />
      </Pressable>}
    </View>
    {stacked && <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 14, paddingBottom: 32 },
  bar: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 7 },
  fill: { flex: 1 },
  heading: { paddingHorizontal: 7, gap: 12, paddingBottom: 11 },
  title: { color: '#FFF', fontSize: 29, lineHeight: 34, fontWeight: '800', letterSpacing: -1.2 },
  description: { color: '#FFF', fontSize: 16, lineHeight: 21, letterSpacing: -0.2 },
});
