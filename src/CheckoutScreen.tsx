import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, api } from './api';
import { formatPrice, formatWeight, type Catalog } from './catalog';
import type { Fulfillment, GuestOrder, Item, Quote } from './checkout';
import StoreHeader from './StoreHeader';
import { Action, Disclosure, Field, Icon, line, muted, paper, red, ui } from './ui';

export type CheckoutStep = 'fulfillment' | 'contact' | 'payment';
const fields = {
  firstName: '', lastName: '', phone: '', street: '', streetNumber: '', postalCode: '', city: '', notes: '',
};
const titles: Record<CheckoutStep, string> = {
  fulfillment: 'Consegna o ritiro', contact: 'I tuoi dati', payment: 'Pagamento',
};

export default function CheckoutScreen({ items, catalog, step, setStep, back, onCreate, onAcceptPrices }: {
  items: Item[];
  catalog: Catalog;
  step: CheckoutStep;
  setStep: (step: CheckoutStep) => void;
  back: () => void;
  onCreate: (body: Record<string, unknown>) => Promise<GuestOrder>;
  onAcceptPrices: (quote: Quote) => void;
}) {
  const [fulfillment, setFulfillment] = useState<Fulfillment>(catalog.settings?.address ? 'PICKUP' : 'DELIVERY');
  const [form, setForm] = useState(fields);
  const [quote, setQuote] = useState<Quote>();
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checkFields, setCheckFields] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360 || fontScale > 1.25;
  const { settings } = catalog;
  const pickup = fulfillment === 'PICKUP';
  const methodAvailable = Boolean(pickup ? settings?.address : settings?.deliveryEnabled);
  const phone = form.phone.trim();
  const missing = {
    firstName: !form.firstName.trim(),
    lastName: !form.lastName.trim(),
    phone: !/^\+?[\d ().-]{6,24}$/.test(phone) || phone.replace(/\D/g, '').length < 6,
    street: !pickup && !form.street.trim(),
    streetNumber: !pickup && !form.streetNumber.trim(),
    postalCode: !pickup && !/^\d{5}$/.test(form.postalCode.trim()),
    city: !pickup && !form.city.trim(),
  };
  const detailsValid = !Object.values(missing).some(Boolean);
  const fieldError = (key: keyof typeof missing, message: string) => checkFields && missing[key] ? message : undefined;
  const row = [styles.formRow, compact && styles.formRowStacked];

  const goBack = useCallback(() => {
    if (!busy) { setError(''); back(); }
  }, [back, busy]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => subscription.remove();
  }, [goBack]);

  function invalidate() {
    setQuote(undefined);
    setAccepted(false);
    setError('');
  }
  const updateField = (name: keyof typeof fields, value: string) => {
    setForm(previous => ({ ...previous, [name]: value }));
    invalidate();
  };
  const quoteBody = {
    fulfillment, items,
    ...(!pickup ? { city: form.city, postalCode: form.postalCode } : {}),
  };

  async function submit() {
    if (busy || !methodAvailable || !items.length) return;
    if (step === 'fulfillment') {
      setError('');
      setStep('contact');
      return;
    }
    if (!detailsValid) { setCheckFields(true); return; }
    setBusy(true);
    setError('');
    try {
      if (step === 'contact' || !quote) {
        setQuote(await api<Quote>('/quote', { method: 'POST', body: quoteBody }));
        setAccepted(false);
        setStep('payment');
        return;
      }
      await onCreate({
        ...quoteBody, expectedTotalCents: quote.totalCents,
        firstName: form.firstName, lastName: form.lastName, phone: form.phone,
        ...(!pickup ? { street: form.street, streetNumber: form.streetNumber, notes: form.notes } : {}),
      });
    } catch (failure) {
      if (step === 'payment' && failure instanceof ApiError && failure.status === 409) {
        setQuote(undefined);
        setAccepted(false);
        setStep('contact');
      }
      setError(failure instanceof Error ? failure.message : 'Impossibile continuare.');
    } finally {
      setBusy(false);
    }
  }

  const paymentTitle = catalog.demoMode ? 'Conferma ordine demo' : quote && `Paga ${formatPrice(quote.totalCents)}`;
  const buttonTitle = busy ? 'Attendi…' : (step === 'payment' && paymentTitle) || 'Continua';
  const disabled = busy || !methodAvailable || !items.length ||
    (step === 'payment' && (!catalog.paymentsEnabled || Boolean(quote?.priceChanged && !accepted)));

  return <>
    <StoreHeader title={titles[step]} back={goBack} />
    <SafeAreaView edges={['bottom']} style={styles.sheet}>
      <ScrollView key={step} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {step === 'fulfillment' && <>
          {([
            { key: 'PICKUP', label: 'Ritiro in macelleria', description: 'Ritira il tuo ordine direttamente in negozio.', enabled: Boolean(settings?.address), icon: 'storefront-outline' },
            { key: 'DELIVERY', label: 'Consegna a domicilio', description: 'Ricevi la tua spesa direttamente a casa.', enabled: Boolean(settings?.deliveryEnabled), icon: 'truck-delivery-outline' },
          ] as const).map(method => {
            const selected = fulfillment === method.key && method.enabled;
            return <Pressable key={method.key} disabled={!method.enabled} accessibilityRole="radio" accessibilityLabel={method.label} aria-checked={selected}
              accessibilityState={{ checked: selected, disabled: !method.enabled }}
              onPress={() => { setFulfillment(method.key); invalidate(); }} style={[styles.method, !method.enabled && styles.unavailable]}>
              <View style={styles.methodIcon}><MaterialCommunityIcons name={method.icon} size={38} color={red} /></View>
              <View style={styles.methodText}><Text style={ui.label}>{method.label}</Text>
                <Text style={styles.copy}>{method.enabled ? method.description : 'Al momento non disponibile'}</Text></View>
              <ChoiceMark selected={selected} />
            </Pressable>;
          })}
          {pickup && settings?.address ? <View style={[ui.panel, styles.address]}>
            <View style={styles.pin}><Icon name="location-outline" color={red} size={36} /></View>
            <View style={styles.methodText}><Text style={ui.label}>{settings.name}</Text>
              <Text style={styles.copy}>{settings.address}</Text>
              {[settings.openingHours, settings.phone, settings.pickupNotes].filter(Boolean).map((value, i) => <Text style={styles.copy} key={i}>{value}</Text>)}
            </View>
          </View> : !pickup && settings?.deliveryHours ? <Text style={styles.copy}>{settings.deliveryHours}</Text> : null}
        </>}
        {step === 'contact' && <View style={styles.form}>
          <View style={styles.formGroup}>
            {!pickup && <Text accessibilityRole="header" style={ui.subtitle}>Contatti</Text>}
            <View style={row}>
              <View style={styles.formCell}><Field label="Nome" autoComplete="given-name" autoCapitalize="words" value={form.firstName}
                maxLength={100} editable={!busy} error={fieldError('firstName', 'Inserisci il nome.')} onChangeText={value => updateField('firstName', value)} /></View>
              <View style={styles.formCell}><Field label="Cognome" autoComplete="family-name" autoCapitalize="words" value={form.lastName}
                maxLength={100} editable={!busy} error={fieldError('lastName', 'Inserisci il cognome.')} onChangeText={value => updateField('lastName', value)} /></View>
            </View>
            <Field label="Telefono" autoComplete="tel" keyboardType="phone-pad" value={form.phone} maxLength={24}
              editable={!busy} error={fieldError('phone', 'Inserisci un numero di telefono valido.')} onChangeText={value => updateField('phone', value)} />
          </View>
          {!pickup && <View style={[styles.formGroup, styles.formDivider]}>
            <Text accessibilityRole="header" style={ui.subtitle}>Indirizzo di consegna</Text>
            <View style={row}>
              <View style={styles.formCellWide}><Field label="Via" autoComplete="address-line1" value={form.street} maxLength={100}
                editable={!busy} error={fieldError('street', 'Inserisci la via.')} onChangeText={value => updateField('street', value)} /></View>
              <View style={styles.formCell}><Field label="Numero civico" value={form.streetNumber} maxLength={20}
                editable={!busy} error={fieldError('streetNumber', 'Inserisci il civico.')} onChangeText={value => updateField('streetNumber', value)} /></View>
            </View>
            <View style={row}>
              <View style={styles.formCell}><Field label="CAP" autoComplete="postal-code" keyboardType="number-pad" value={form.postalCode}
                maxLength={5} editable={!busy} error={fieldError('postalCode', 'Inserisci 5 cifre.')} onChangeText={value => updateField('postalCode', value)} /></View>
              <View style={styles.formCellWide}><Field label="Comune" autoComplete="postal-address-locality" value={form.city} maxLength={100}
                editable={!busy} error={fieldError('city', 'Inserisci il comune.')} onChangeText={value => updateField('city', value)} /></View>
            </View>
            <Disclosure title="Note per la consegna (facoltative)" initiallyOpen={Boolean(form.notes)}>
              <Field label="Note" multiline value={form.notes} maxLength={500} editable={!busy} onChangeText={value => updateField('notes', value)} />
            </Disclosure>
          </View>}
        </View>}
        {step === 'payment' && quote && <>
          <View style={styles.paymentMethod}>
            <View style={styles.cardIcon}><Icon name="card-outline" color={red} size={29} /></View>
            <View style={styles.methodText}>
              <Text style={ui.label}>Carta di credito o debito</Text>
              <Text style={styles.caption}>{catalog.demoMode ? 'Simulazione · nessun addebito' : 'Pagamento sicuro con Stripe'}</Text>
            </View>
            <ChoiceMark selected />
          </View>
          <Wallet name="Apple Pay" icon="logo-apple" />
          <Wallet name="Google Pay" icon="logo-google" />
          <View style={styles.summary}>
            <Text accessibilityRole="header" style={ui.subtitle}>Riepilogo ordine</Text>
            <View style={ui.split}><Text style={ui.copy}>Prodotti ({quote.lines.length})</Text><Text style={ui.copy}>{formatPrice(quote.subtotalCents)}</Text></View>
            <View style={ui.split}><Text style={ui.copy}>{pickup ? 'Ritiro' : 'Consegna'}</Text><Text style={ui.copy}>{quote.deliveryFeeCents ? formatPrice(quote.deliveryFeeCents) : 'Gratis'}</Text></View>
            <View style={[ui.split, styles.total]}><Text style={ui.total}>Totale</Text><Text style={ui.total}>{formatPrice(quote.totalCents)}</Text></View>
          </View>
          {quote.priceChanged && !accepted && <>
            <Text accessibilityRole="alert" style={ui.error}>Il prezzo di uno o più prodotti è cambiato.</Text>
            {quote.lines.filter(item => item.priceChanged).map(item => <Text key={item.productId} style={ui.copy}>{item.name} · {formatWeight(item.grams)} · {formatPrice(item.totalCents)}</Text>)}
            <Action secondary title="Accetta i nuovi prezzi" onPress={() => { onAcceptPrices(quote); setAccepted(true); }} />
          </>}
          {[
            { label: 'Informativa privacy', url: settings?.privacyPolicyUrl },
            { label: 'Condizioni di vendita', url: settings?.termsUrl },
          ].map(({ label, url }) => url?.startsWith('https://') ? <Pressable key={label} accessibilityRole="link"
            style={styles.link} onPress={() => void Linking.openURL(url).catch(() => setError('Impossibile aprire il link.'))}>
            <Text style={[ui.label, { color: red }]}>{label}</Text>
          </Pressable> : null)}
          {catalog.demoMode && <Text style={styles.caption}>Modalità presentazione. L’ordine apparirà nel pannello admin.</Text>}
          {!catalog.paymentsEnabled && <Text style={styles.caption}>Il pagamento non è disponibile in questo momento.</Text>}
        </>}
        {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
      </ScrollView>
      <View style={styles.footer}>
        <Action title={buttonTitle} icon={step === 'payment' ? 'lock-closed-outline' : undefined} disabled={disabled} onPress={() => void submit()} />
      </View>
    </SafeAreaView>
  </>;
}

function ChoiceMark({ selected }: { selected: boolean }) {
  return <View style={[styles.radio, selected && styles.selected]}>{selected && <View style={styles.dot} />}</View>;
}

function Wallet({ name, icon }: { name: string; icon: 'logo-apple' | 'logo-google' }) {
  return <View accessible accessibilityLabel={`${name}, se disponibile sul dispositivo nella schermata Stripe`} style={styles.wallet}>
    <View style={styles.walletLogo}>
      <Icon name={icon} color={icon === 'logo-google' ? '#4285F4' : '#000'} size={15} />
      <Text style={styles.walletPay}>Pay</Text>
    </View>
    <Text style={[ui.label, styles.methodText]}>{name}</Text>
    <ChoiceMark selected={false} />
  </View>;
}

const styles = StyleSheet.create({
  sheet: { flex: 1, marginHorizontal: 8, backgroundColor: paper, borderTopLeftRadius: 25, borderTopRightRadius: 25, overflow: 'hidden' },
  content: { padding: 13, paddingBottom: 20, gap: 12 },
  form: { padding: 4, paddingTop: 6, gap: 21 },
  formGroup: { gap: 13 },
  formDivider: { borderTopWidth: 1, borderTopColor: line, paddingTop: 18 },
  formRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  formRowStacked: { flexDirection: 'column', alignItems: 'stretch' },
  formCell: { flex: 1, minWidth: 0 },
  formCellWide: { flex: 1.65, minWidth: 0 },
  method: { minHeight: 110, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderColor: line, borderRadius: 15 },
  methodIcon: { width: 50, alignItems: 'center' },
  methodText: { flex: 1, gap: 4 },
  unavailable: { opacity: 0.6 },
  copy: { ...ui.copy, fontSize: 15, lineHeight: 19 },
  caption: { color: muted, fontSize: 13, lineHeight: 17 },
  radio: { width: 23, height: 23, borderRadius: 12, borderWidth: 2, borderColor: '#928E8C', alignItems: 'center', justifyContent: 'center' },
  selected: { borderColor: red, backgroundColor: red },
  dot: { width: 7, height: 7, borderRadius: 1.5, backgroundColor: '#FFF', transform: [{ rotate: '45deg' }] },
  address: { marginTop: 16, flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14 },
  pin: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#F6E0D7', alignItems: 'center', justifyContent: 'center' },
  paymentMethod: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 8, borderWidth: 1, borderColor: line, borderRadius: 14 },
  cardIcon: { width: 51, height: 37, borderRadius: 18, backgroundColor: '#F6E0D7', alignItems: 'center', justifyContent: 'center' },
  wallet: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 8, marginTop: -4, borderWidth: 1, borderColor: line, borderRadius: 14 },
  walletLogo: { width: 51, height: 31, borderWidth: 1, borderColor: line, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' },
  walletPay: { color: '#171414', fontSize: 12, fontWeight: '700' },
  summary: { marginTop: 23, paddingHorizontal: 5, gap: 15 },
  total: { borderTopWidth: 1, borderTopColor: line, paddingTop: 11 },
  footer: { padding: 13, paddingBottom: Platform.OS === 'web' ? 38 : 14 },
  link: { minHeight: 44, justifyContent: 'center' },
});
