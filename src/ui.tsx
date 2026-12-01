import { Ionicons } from '@expo/vector-icons';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type ImageSourcePropType, type TextInputProps, type ViewStyle } from 'react-native';
import { formatWeight } from './catalog';
import { tapFeedback } from './device';

export const red = '#D00008';
export const ink = '#0B0909';
export const muted = '#615957';
export const line = '#DED6D3';
export const paper = '#F5F0EE';
export const dark = '#090808';
const actionGradient = 'linear-gradient(180deg, #E0000B, #A30000)';
export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, color = ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function Action({ title, icon, onPress, disabled = false, secondary = false }: {
  title: string; icon?: IconName; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={() => { tapFeedback(); onPress(); }}
    style={({ pressed }) => [ui.action, secondary && ui.secondary, disabled && ui.disabled, pressed && { opacity: 0.84 }]}>
    {!secondary && <View pointerEvents="none" style={ui.actionShade} />}
    {icon && <Icon name={icon} color={secondary ? red : '#FFF'} size={23} />}
    <Text style={[ui.actionText, secondary && { color: red }]}>{title}</Text>
  </Pressable>;
}

export function Field({ label, error, onFocus, onBlur, style, ...input }: TextInputProps & { label: string; error?: string }) {
  const [focused, setFocused] = useState(false);
  const errorId = useId();
  return <View style={ui.field}>
    <Text style={ui.fieldLabel}>{label}</Text>
    <TextInput {...input} accessibilityLabel={label} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
      placeholderTextColor={muted} style={[ui.input, input.multiline && ui.multiline, focused && ui.inputFocused, error && ui.inputInvalid, style]}
      onFocus={event => { setFocused(true); onFocus?.(event); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }} />
    {!!error && <Text nativeID={errorId} accessibilityRole="alert" accessibilityLiveRegion="polite" style={ui.fieldError}>{error}</Text>}
  </View>;
}

export function ListRow({ title, icon, onPress, expanded }: {
  title: string; icon?: IconName; onPress: () => void; expanded?: boolean;
}) {
  const chevron = expanded === undefined ? 'chevron-forward' : expanded ? 'chevron-up' : 'chevron-down';
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded }} onPress={onPress}
    style={({ pressed }) => [ui.listRow, pressed && ui.listRowPressed]}>
    {icon && <Icon name={icon} color={muted} size={19} />}
    <Text style={ui.listTitle}>{title}</Text>
    <Icon name={chevron} color={muted} size={18} />
  </Pressable>;
}

export function Disclosure({ title, icon, children, initiallyOpen = false }: {
  title: string; icon?: IconName; children: ReactNode; initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return <View style={ui.disclosure}>
    <ListRow title={title} icon={icon} expanded={open} onPress={() => setOpen(current => !current)} />
    {open && <View style={ui.disclosureBody}>{children}</View>}
  </View>;
}

export function Weight({ grams, min, max, onChange, compact = false }: {
  grams: number; min: number; max: number; onChange: (value: number) => void; compact?: boolean;
}) {
  const button = (delta: number, icon: IconName, label: string) => {
    const disabled = grams + delta < min || (delta > 0 && grams + delta > max);
    return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPress={() => { tapFeedback(); onChange(grams + delta); }} style={compact ? ui.compactWeightButton : ui.weightButton}
      hitSlop={compact ? 5 : undefined}>
      <Icon name={icon} size={compact ? 15 : 21} color={disabled ? '#9D8F8A' : red} />
    </Pressable>;
  };
  return <View style={[ui.weight, compact && ui.compactWeight]}>
    {button(-500, 'remove', 'Diminuisci quantità')}
    <Text style={[ui.weightText, compact && ui.compactWeightText]}>{formatWeight(grams)}</Text>
    {button(500, 'add', 'Aumenta quantità')}
  </View>;
}

export function Photo({ source, size = 96 }: { source?: ImageSourcePropType; size?: number }) {
  return <View style={[ui.photo, { width: size, height: size }]}>
    {source ? <Image accessible={false} source={source} resizeMode="cover" style={StyleSheet.absoluteFill} />
      : <Icon name="image-outline" color="#806961" size={25} />}
  </View>;
}

export const ui = StyleSheet.create({
  action: { minHeight: 55, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: red, borderRadius: 15, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9, overflow: 'hidden' },
  actionShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, ...Platform.select({ web: { backgroundImage: actionGradient } as ViewStyle, default: { experimental_backgroundImage: actionGradient } }) },
  secondary: { backgroundColor: '#F3E2DE' },
  disabled: { opacity: 0.55 },
  actionText: { color: '#FFF', fontWeight: '700', textAlign: 'center', fontSize: 17, flexShrink: 1, letterSpacing: -0.3 },
  field: { gap: 6, minWidth: 0 },
  fieldLabel: { color: ink, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 50, paddingHorizontal: 12, paddingVertical: 10, color: ink, fontSize: 16, backgroundColor: '#FFFCFA', borderWidth: 1, borderColor: '#D5CDCA', borderRadius: 10 },
  inputFocused: { borderColor: '#60504A' },
  inputInvalid: { borderColor: '#AE1922' },
  multiline: { minHeight: 82, textAlignVertical: 'top' },
  fieldError: { color: '#A31A22', fontSize: 13, lineHeight: 17 },
  listRow: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 12, gap: 9, borderRadius: 10, borderWidth: 1, borderColor: line, backgroundColor: '#FFFCFA', flexDirection: 'row', alignItems: 'center' },
  listRowPressed: { backgroundColor: '#ECE4E0' },
  listTitle: { flex: 1, color: ink, fontSize: 15, fontWeight: '600' },
  disclosure: { gap: 8 },
  disclosureBody: { gap: 10, paddingHorizontal: 3, paddingBottom: 4 },
  label: { fontWeight: '700', color: ink, fontSize: 16, letterSpacing: -0.25 },
  title: { fontSize: 34, fontWeight: '800', color: ink, letterSpacing: -1.5, lineHeight: 38 },
  subtitle: { fontSize: 21, fontWeight: '700', color: ink, letterSpacing: -0.6 },
  copy: { color: ink, fontSize: 16, lineHeight: 21, letterSpacing: -0.23 },
  error: { color: '#920B15', fontSize: 15, lineHeight: 21, backgroundColor: '#FAEBEB', borderRadius: 12, padding: 12 },
  weight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 4, paddingHorizontal: 9, borderRadius: 16, borderWidth: 1, borderColor: line, backgroundColor: '#F9F4F2', boxShadow: '0px 2px 6px #00000014' },
  weightButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F5E1DA', alignItems: 'center', justifyContent: 'center' },
  compactWeight: { alignSelf: 'flex-start', borderRadius: 20, padding: 2, paddingHorizontal: 3 },
  compactWeightButton: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#F5E8E3', alignItems: 'center', justifyContent: 'center' },
  weightText: { textAlign: 'center', fontWeight: '800', fontSize: 21, color: ink },
  compactWeightText: { fontSize: 15, paddingHorizontal: 6 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  photo: { borderRadius: 12, backgroundColor: '#EAE1DA', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  panel: { backgroundColor: '#EDE7E4', borderRadius: 14, padding: 13, gap: 9 },
  total: { color: ink, fontWeight: '800', fontSize: 23, letterSpacing: -0.8 },
});
