import React, { Component, useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, AppState, BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, imageUri } from './src/api';
import { cartStorageKey, changeQuantity, loadCartState, type Cart } from './src/cart';
import { formatPrice, formatWeight, lineTotal, type Catalog } from './src/catalog';
import { statusLabels, type GuestOrder, type Order } from './src/checkout';
import CheckoutScreen, { type CheckoutStep } from './src/CheckoutScreen';
import StoreHeader from './src/StoreHeader';
import StoreHome from './src/StoreHome';
import { guestStorage, requestPushToken } from './src/device';
import Payment from './src/payment';
import ProfileSection from './src/ProfileSection';
import { newCredentials, profileStorageKey, readCode, type Profile } from './src/profile';
import { Action, Disclosure, Field, Icon, ListRow, Photo, Weight, dark, ink, line, muted, paper, red, ui, type IconName } from './src/ui';

type Screen = 'home' | 'catalog' | 'product' | 'cart' | 'checkout' | 'orders' | 'order';
const nav: { screen: Screen; label: string; icon: IconName }[] = [
  { screen: 'home', label: 'Home', icon: 'home-outline' },
  { screen: 'catalog', label: 'Prodotti', icon: 'grid-outline' },
  { screen: 'cart', label: 'Carrello', icon: 'cart-outline' },
  { screen: 'orders', label: 'Profilo', icon: 'person-outline' },
];
const favoritesKey = 'chiappetta.favorites.v1';
const historyKey = 'chiappetta.guest.v1';
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Si è verificato un errore. Riprova.';
const sourceFor = (path: string | null) => path ? { uri: imageUri(path) } : undefined;

function OrderView({ guest, onPaid, profile, autoPay, demoMode }: { guest: GuestOrder; onPaid: (id: string) => void; profile?: Profile; autoPay: boolean; demoMode?: boolean }) {
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [clientSecret, setClientSecret] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [push, setPush] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [linked, setLinked] = useState(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const row = await api<Order>(`/orders/${guest.id}`, { token: guest.token, signal });
      if (signal?.aborted) return;
      setOrder(row);
      if (row.paymentStatus === 'PAID') onPaid(row.id);
      setError('');
    } catch (failure) {
      if (!signal?.aborted) setError(errorText(failure));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [guest, onPaid]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = setInterval(() => { void refresh(controller.signal); }, submitted ? 5500 : 20000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [refresh, submitted]);

  const pay = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ clientSecret: string }>(`/orders/${guest.id}/payment`, { method: 'POST', token: guest.token });
      setClientSecret(result.clientSecret);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }, [guest.id, guest.token]);

  const autoPayStarted = useRef(false);
  useEffect(() => {
    if (!autoPay || autoPayStarted.current || order?.status !== 'PENDING_PAYMENT') return;
    autoPayStarted.current = true;
    void pay();
  }, [autoPay, order?.status, pay]);

  async function togglePush(enable: boolean) {
    setBusy(true);
    try {
      const token = enable ? await requestPushToken() : null;
      await api(`/orders/${guest.id}/push`, { method: 'PUT', token: guest.token, body: { token } });
      setPush(enable ? 'Notifiche attivate per questo ordine.' : 'Notifiche disattivate.');
    } catch (failure) {
      setPush(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  if (clientSecret) return <Payment clientSecret={clientSecret} onCancel={() => setClientSecret('')}
    onSubmitted={() => { setClientSecret(''); setSubmitted(true); void refresh(); }} />;
  if (loading) return <ActivityIndicator accessibilityLabel="Caricamento ordine" color={red} />;
  return <View style={styles.stack}>
    {order && <>
      <Text accessibilityRole="header" style={ui.title}>Ordine #{order.number}</Text>
      <Text style={ui.subtitle}>{statusLabels[order.status]}</Text>
      {order.paymentStatus === 'FAILED' && <Text style={ui.error}>Pagamento non riuscito. Se il tentativo è ancora aperto, puoi riprovare.</Text>}
      {order.paymentStatus === 'REFUNDED' && <Text style={ui.copy}>Pagamento rimborsato.</Text>}
      {submitted && order.status === 'PENDING_PAYMENT' && order.paymentStatus !== 'FAILED' && <Text style={ui.copy}>In attesa della conferma del pagamento. Puoi tornare qui dalla sezione Ordini.</Text>}
      <View style={styles.panel}>
        {order.items.map((item, i) => <View key={i} style={styles.split}>
          <Text style={[ui.copy, { flex: 1 }]}>{item.name} · {formatWeight(item.grams)}</Text>
          <Text style={ui.label}>{formatPrice(item.totalCents)}</Text>
        </View>)}
        {order.fulfillment === 'DELIVERY' && <View style={styles.split}><Text style={ui.copy}>Consegna</Text><Text>{formatPrice(order.deliveryFeeCents)}</Text></View>}
        <View style={styles.split}><Text style={ui.subtitle}>{demoMode ? 'Totale ordine demo' : order.paymentStatus === 'PAID' ? 'Totale pagato' : 'Totale ordine'}</Text><Text style={ui.subtitle}>{formatPrice(order.totalCents)}</Text></View>
      </View>
      <Text style={ui.subtitle}>{order.fulfillment === 'PICKUP' ? 'Ritiro in macelleria' : 'Consegna a domicilio'}</Text>
      {order.deliveryHours && <Text style={ui.copy}>{order.deliveryHours}</Text>}
      {order.pickupSnapshot && Object.values(order.pickupSnapshot).filter(Boolean).map((value, i) => <Text key={i} style={ui.copy}>{value}</Text>)}
      {order.status === 'PENDING_PAYMENT' && (!submitted || order.paymentStatus === 'FAILED') &&
        <Action title={busy ? 'Attendi…' : 'Paga l’ordine'} disabled={busy} onPress={() => void pay()} />}
      {Platform.OS !== 'web' && order.status !== 'CANCELLED' && <>
        <Action title="Attiva notifiche per questo ordine" secondary disabled={busy} onPress={() => void togglePush(true)} />
        <Action title="Disattiva notifiche" secondary disabled={busy} onPress={() => void togglePush(false)} />
        {push ? <Text accessibilityLiveRegion="polite" style={ui.copy}>{push}</Text> : null}
      </>}
    </>}
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <Action secondary title="Aggiorna stato" onPress={() => void refresh()} />
    {order && profile && !guest.profileAccess && <Action secondary title={linked ? 'Ordine salvato nel profilo' : 'Salva nel profilo'} disabled={linked || busy} onPress={() => {
      setBusy(true);
      setError('');
      void api(`/customers/${profile.id}/orders/${order.id}`, { method: 'PUT', token: profile.token, body: { orderToken: guest.token } })
        .then(() => setLinked(true)).catch(failure => setError(errorText(failure))).finally(() => setBusy(false));
    }} />}
    {order && !guest.profileAccess && <>
      <Action secondary title={showRecovery ? 'Nascondi codice' : 'Mostra codice di recupero'} onPress={() => setShowRecovery(value => !value)} />
      {showRecovery && <>
        <Text style={ui.copy}>Chi possiede questo codice può vedere lo stato dell’ordine. Conservalo in un posto sicuro.</Text>
        <Text selectable style={styles.recoveryCode}>{guest.id}.{guest.token}</Text>
      </>}
    </>}
  </View>;
}

function Main() {
  const [screen, setScreen] = useState<Screen>('home');
  const [catalog, setCatalog] = useState<Catalog>();
  const [catalogError, setCatalogError] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>('fulfillment');
  const { height, width } = useWindowDimensions();
  const photoHeight = Math.min(355, Math.max(205, height * 0.42));
  const [selectedId, setSelectedId] = useState('');
  const [grams, setGrams] = useState(500);
  const [cart, setCart] = useState<Cart>({});
  const [cartLoaded, setCartLoaded] = useState(false);
  const [history, setHistory] = useState<GuestOrder[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile>();
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [recovery, setRecovery] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [guest, setGuest] = useState<GuestOrder>();
  const [autoPayOrderId, setAutoPayOrderId] = useState<string>();
  const [cartOrderId, setCartOrderId] = useState<string>();
  const [storageError, setStorageError] = useState('');
  const attempt = useRef<{ body: string; guest: GuestOrder } | null>(null);

  const refreshCatalog = useCallback(async (signal?: AbortSignal) => {
    try {
      const value = await api<Catalog>('/catalog', { signal });
      if (!signal?.aborted) { setCatalog(value); setCatalogError(''); }
    } catch (failure) {
      if (!signal?.aborted) setCatalogError(errorText(failure));
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => { void refreshCatalog(controller.signal); };
    refresh();
    const timer = setInterval(refresh, 45000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { controller.abort(); clearInterval(timer); subscription.remove(); };
  }, [refreshCatalog]);

  useEffect(() => {
    void AsyncStorage.getItem(favoritesKey).then(raw => {
      const saved: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(saved)) setFavorites(saved.filter(id => typeof id === 'string'));
    }).catch(() => setStorageError('Impossibile recuperare i preferiti.')).finally(() => setFavoritesLoaded(true));
    void AsyncStorage.getItem(cartStorageKey).then(raw => {
      const saved = loadCartState(raw);
      setCart(saved.cart);
      setCartOrderId(saved.orderId);
    }).catch(() => {
      setStorageError('Impossibile recuperare il carrello salvato.');
    }).finally(() => setCartLoaded(true));
    void guestStorage.get(historyKey).then(raw => {
      if (!raw) return;
      const saved: unknown = JSON.parse(raw);
      if (Array.isArray(saved)) setHistory(saved.filter(item => typeof item?.id === 'string' && typeof item?.token === 'string'));
    }).catch(() => setStorageError('Impossibile recuperare gli ordini salvati.')).finally(() => setHistoryLoaded(true));
    void guestStorage.get(profileStorageKey).then(value => {
      const saved = value ? readCode(value) : null;
      if (saved) setProfile(saved);
    }).catch(() => setStorageError('Impossibile recuperare il profilo.')).finally(() => setProfileLoaded(true));
  }, []);
  useEffect(() => {
    if (cartLoaded) void AsyncStorage.setItem(cartStorageKey, JSON.stringify({ version: 1, items: cart, orderId: cartOrderId }))
      .catch(() => setStorageError('Non è stato possibile salvare il carrello.'));
  }, [cart, cartLoaded, cartOrderId]);

  useEffect(() => {
    if (favoritesLoaded) void AsyncStorage.setItem(favoritesKey, JSON.stringify(favorites))
      .catch(() => setStorageError('Impossibile salvare i preferiti.'));
  }, [favorites, favoritesLoaded]);

  const items = Object.values(cart);
  const products = catalog?.products ?? [];
  const selected = products.find(product => product.id === selectedId);
  const category = catalog?.categories.find(value => value.id === categoryId || value.slug === categoryId);
  const catalogProducts = products.filter(product => {
    const matchesCategory = !category || (category.slug === 'offerte' ? product.pricePerKgCents < product.regularPricePerKgCents && product.available : product.categoryId === category.id);
    return matchesCategory && (!favoriteOnly || favorites.includes(product.id)) && (!availableOnly || product.available) && `${product.name} ${product.description}`.toLocaleLowerCase('it').includes(search.trim().toLocaleLowerCase('it'));
  });
  const subtotal = items.reduce((sum, item) => sum + lineTotal(item.expectedPricePerKgCents, item.grams), 0);

  function openCatalog(id = '') {
    setCategoryId(id);
    setSearch('');
    setAvailableOnly(false);
    setFavoriteOnly(false);
    setShowSearch(false);
    setScreen('catalog');
    void refreshCatalog();
  }

  const back = useCallback(() => {
    if (screen === 'checkout' && checkoutStep !== 'fulfillment') {
      setCheckoutStep(checkoutStep === 'payment' ? 'contact' : 'fulfillment');
      return;
    }
    const destinations: Partial<Record<Screen, Screen>> = { product: 'catalog', order: 'orders', checkout: 'cart' };
    if (screen === 'order') setAutoPayOrderId(undefined);
    setScreen(destinations[screen] ?? 'home');
  }, [screen, checkoutStep]);

  useEffect(() => {
    if (Platform.OS !== 'android' || screen === 'checkout') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [back, screen]);

  const onPaid = useCallback((id: string) => {
    if (cartOrderId === id) {
      setCart({});
      setCartOrderId(undefined);
    }
  }, [cartOrderId]);

  async function createOrder(body: Record<string, unknown>) {
    if (!historyLoaded || !profileLoaded) throw new Error('Attendi il caricamento degli ordini.');
    const input = { ...body, ...(profile ? { customerId: profile.id } : {}) };
    const serialized = JSON.stringify(input);
    if (!attempt.current || attempt.current.body !== serialized) {
      const newGuest = await newCredentials();
      const updated = [newGuest, ...history].slice(0, 12);
      await guestStorage.set(historyKey, JSON.stringify(updated));
      setHistory(updated);
      attempt.current = { body: serialized, guest: newGuest };
    }
    const record = attempt.current.guest;
    const { number } = await api<{ number: number }>('/orders', { method: 'POST', body: { ...input, id: record.id }, token: record.token, customerToken: profile?.token });
    const numbered = { ...record, number };
    const updated = [numbered, ...history.filter(item => item.id !== record.id)].slice(0, 12);
    setHistory(updated);
    void guestStorage.set(historyKey, JSON.stringify(updated)).catch(() => {});
    attempt.current = null;
    setGuest(numbered);
    setCartOrderId(record.id);
    if (!catalog?.demoMode) setAutoPayOrderId(record.id);
    setScreen('order');
    return numbered;
  }

  async function restoreOrder() {
    if (restoring || !recovery.trim()) return;
    const credentials = readCode(recovery);
    if (!credentials) {
      setRecoveryError('Inserisci il codice di recupero completo.');
      return;
    }
    const { id, token } = credentials;
    setRestoring(true);
    setRecoveryError('');
    try {
      const { number } = await api<Order>(`/orders/${id}`, { token });
      const record = { id, token, number };
      const updated = [record, ...history.filter(order => order.id !== id)].slice(0, 12);
      await guestStorage.set(historyKey, JSON.stringify(updated));
      setHistory(updated);
      setRecovery('');
      setGuest(record);
      setScreen('order');
    } catch (failure) {
      setRecoveryError(errorText(failure));
    } finally {
      setRestoring(false);
    }
  }

  const disabledCheckout = !catalog || items.some(item => {
    const product = products.find(row => row.id === item.productId);
    return !product?.available || item.grams > product.maxGrams;
  });
  const catalogDescription = category?.slug === 'preparati'
    ? 'Preparati freschi, pronti da cuocere, realizzati ogni giorno nel nostro laboratorio.'
    : category?.description || 'Scopri i prodotti della nostra macelleria.';
  const home = screen === 'home';
  const selectedIsFavorite = Boolean(selected && favorites.includes(selected.id));
  const catalogPanel = screen === 'catalog';
  const productPanel = screen === 'product';
  const cartPanel = screen === 'cart';
  const thumbnailSize = width < 360 ? 72 : 92;

  return <View style={styles.backdrop}>
    <SafeAreaView style={[styles.safe, !home && !productPanel && styles.withHeader, productPanel && styles.withPhoto]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView style={styles.frame} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {home && <StoreHome categories={catalog?.categories.map(item => ({ ...item, imageUrl: item.imageUrl && imageUri(item.imageUrl) }))}
          open={openCatalog} error={catalogError} retry={() => void refreshCatalog()} />}
        {catalogPanel && <StoreHeader title={category?.name ?? 'I prodotti'} description={catalogDescription} back={back}
          action={{ label: showSearch ? 'Chiudi ricerca' : 'Cerca prodotti', icon: showSearch ? 'close-outline' : 'search-outline', onPress: () => {
            if (showSearch) { setSearch(''); setAvailableOnly(false); setFavoriteOnly(false); }
            setShowSearch(value => !value);
          } }} />}
        {cartPanel && <StoreHeader title="Il tuo carrello" back={back} icon="cart-outline" />}
        {screen === 'orders' && <StoreHeader title="Profilo" back={back} />}
        {screen === 'order' && <StoreHeader title="Dettaglio ordine" back={back} />}
        {screen === 'checkout' && catalog && <CheckoutScreen items={items} catalog={catalog} step={checkoutStep} setStep={setCheckoutStep}
          back={back} onCreate={createOrder} onAcceptPrices={quote => setCart(previous => {
            const next = { ...previous };
            for (const item of quote.lines) if (next[item.productId]) next[item.productId] = { ...next[item.productId], expectedPricePerKgCents: item.pricePerKgCents };
            return next;
          })} />}
        {!home && screen !== 'checkout' && <View style={[styles.sheet, productPanel && styles.productSheet]}>
          <ScrollView key={screen} style={styles.scroll}
            contentContainerStyle={productPanel ? styles.detailContent : catalogPanel ? styles.catalogContent : styles.content}
            keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {storageError && <Text accessibilityRole="alert" style={ui.error}>{storageError}</Text>}
            {(catalogPanel || cartPanel) && catalogError && <View style={styles.panel}>
              <Text accessibilityRole="alert" style={ui.error}>{catalogError}</Text>
              <Action title="Ricarica il catalogo" secondary onPress={() => void refreshCatalog()} />
            </View>}
            {catalogPanel && <>
              {showSearch && <View style={styles.search}>
                <Field label="Cerca prodotti" autoFocus value={search} onChangeText={setSearch} placeholder="Nome o descrizione" />
                <View style={styles.filters}>
                  {([{ label: 'Disponibili', checked: availableOnly, toggle: setAvailableOnly }, { label: 'Preferiti', checked: favoriteOnly, toggle: setFavoriteOnly }]).map(filter =>
                    <Pressable key={filter.label} accessibilityRole="checkbox" accessibilityState={{ checked: filter.checked }}
                      onPress={() => filter.toggle(!filter.checked)} style={styles.filter}>
                      <Icon name={filter.checked ? 'checkbox' : 'square-outline'} size={18} color={red} /><Text style={ui.label}>{filter.label}</Text>
                    </Pressable>)}
                  {category && <Pressable accessibilityRole="button" style={styles.filter} onPress={() => openCatalog()}>
                    <Text style={[ui.label, { color: red }]}>Tutti</Text>
                  </Pressable>}
                </View>
              </View>}
              {!catalog && !catalogError && <ActivityIndicator color={red} />}
              {catalog && !catalogProducts.length && <Text style={styles.emptyCatalog}>Nessun prodotto corrisponde alla ricerca.</Text>}
              {catalogProducts.map((product, index) => <Pressable key={product.id} accessibilityRole="button" accessibilityLabel={`Scegli il peso per ${product.name}`}
                onPress={() => { setSelectedId(product.id); setGrams(Math.min(1000, Math.max(500, product.maxGrams - (cart[product.id]?.grams ?? 0)))); setScreen('product'); }}
                style={({ pressed }) => [styles.productRow, index > 0 && styles.rowBorder, pressed && styles.rowPressed]}>
                <Photo source={sourceFor(product.imageUrl)} size={thumbnailSize} />
                <View style={styles.productText}>
                  <Text style={ui.label}>{product.name}</Text>
                  <Text style={ui.copy}>{formatPrice(product.pricePerKgCents)} / kg{product.available ? '' : ' · Esaurito'}</Text>
                  {product.pricePerKgCents < product.regularPricePerKgCents && <Text style={styles.oldPrice}>{formatPrice(product.regularPricePerKgCents)} / kg</Text>}
                </View>
                <View style={styles.roundAdd}><Icon name={product.available ? 'add' : 'chevron-forward'} color="#FFF" size={24} /></View>
              </Pressable>)}
            </>}
            {productPanel && (selected ? <>
              <View style={[styles.productPhoto, { height: photoHeight }]}>
                {selected.imageUrl && <Image source={sourceFor(selected.imageUrl)} resizeMode="cover" style={styles.fullPhoto} accessible={false} />}
                <View style={styles.photoActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Indietro" onPress={back} style={styles.photoButton}>
                    <Icon name="arrow-back" color="#FFF" size={27} />
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={selectedIsFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
                    disabled={!favoritesLoaded} onPress={() => setFavorites(previous => previous.includes(selected.id) ? previous.filter(id => id !== selected.id) : [...previous, selected.id])}
                    style={styles.photoButton}>
                    <Icon name={selectedIsFavorite ? 'heart' : 'heart-outline'} color="#FFF" size={26} />
                  </Pressable>
                </View>
              </View>
              <View style={styles.detail}>
                <Text accessibilityRole="header" style={ui.title}>{selected.name}</Text>
                <Text style={styles.price}>{formatPrice(selected.pricePerKgCents)} / kg</Text>
                {selected.pricePerKgCents < selected.regularPricePerKgCents && <Text style={styles.oldPrice}>{formatPrice(selected.regularPricePerKgCents)} / kg</Text>}
                {!!selected.description && <Text style={ui.copy}>{selected.description}</Text>}
                {!selected.available ? <Text style={ui.error}>Il prodotto è esaurito.</Text> : <>
                  <Text style={[ui.label, styles.quantityLabel]}>Quantità</Text>
                  <Weight grams={grams} min={500} max={Math.max(0, selected.maxGrams - (cart[selected.id]?.grams ?? 0))} onChange={setGrams} />
                  <Text style={styles.minimum}>Minimo 0,5 kg · Incrementi da 0,5 kg</Text>
                  {grams + (cart[selected.id]?.grams ?? 0) > selected.maxGrams && <Text style={ui.error}>Riduci la quantità già presente nel carrello per poterne aggiungere.</Text>}
                </>}
              </View>
            </> : <>
              <StoreHeader title="Dettaglio prodotto" back={back} />
              <Text style={styles.emptyCatalog}>Questo prodotto non è più nel catalogo.</Text>
            </>)}
            {cartPanel && <>
              {!cartLoaded ? <ActivityIndicator color={red} /> : !items.length ? <View style={styles.panel}>
                <Icon name="cart-outline" color={red} size={32} /><Text style={ui.subtitle}>Il carrello è vuoto</Text>
                <Action title="Scopri i prodotti" secondary onPress={() => openCatalog()} />
              </View> : items.map((item, index) => {
                const product = products.find(row => row.id === item.productId);
                const invalid = catalog && (!product?.available || item.grams > product.maxGrams);
                return <View key={item.productId} style={[styles.cartItem, index > 0 && styles.rowBorder]}>
                  <View style={styles.cartRow}>
                    <Photo source={sourceFor(product?.imageUrl ?? null)} size={thumbnailSize} />
                    <View style={styles.cartDetails}>
                      <Text style={[ui.label, styles.cartName]}>{product?.name ?? 'Prodotto non disponibile'}</Text>
                      <Text style={ui.copy}>{formatPrice(item.expectedPricePerKgCents)} / kg</Text>
                      <View style={ui.split}>{product?.available ? <Weight compact grams={item.grams} min={500} max={product.maxGrams} onChange={value => {
                        setCart(previous => changeQuantity(previous, product, value)); setCartOrderId(undefined);
                      }} /> : <Text style={ui.copy}>{formatWeight(item.grams)}</Text>}
                        <Text style={styles.lineTotal}>{formatPrice(lineTotal(item.expectedPricePerKgCents, item.grams))}</Text>
                      </View>
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Rimuovi ${product?.name ?? 'prodotto'}`} style={styles.trash} hitSlop={6}
                      onPress={() => { setCart(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => id !== item.productId))); setCartOrderId(undefined); }}>
                      <Icon name="trash-outline" size={19} />
                    </Pressable>
                  </View>
                  {invalid && <Text style={ui.error}>{product?.available ? `Il limite è ora ${formatWeight(product.maxGrams)}. Riduci la quantità.` : 'Rimuovi l’articolo per proseguire.'}</Text>}
                </View>;
              })}
            </>}
            {screen === 'orders' && (!historyLoaded || !profileLoaded ? <ActivityIndicator color={red} /> : <View style={styles.profileContent}>
              <View style={styles.stack}>
                <Text accessibilityRole="header" style={ui.subtitle}>I tuoi ordini</Text>
                {!history.length && <Text style={styles.profileHint}>Qui troverai gli ordini fatti da questo dispositivo.</Text>}
                {history.map((record, index) => <ListRow key={record.id} icon="receipt-outline"
                  title={record.number ? `Ordine #${record.number}` : index === 0 ? 'Apri l’ultimo tentativo' : `Tentativo precedente ${index}`}
                  onPress={() => { setGuest(record); setScreen('order'); }} />)}
                <Disclosure title="Recupera un ordine" icon="key-outline">
                  <Field label="Codice di recupero" value={recovery} autoCapitalize="none" autoCorrect={false} autoComplete="off"
                    editable={!restoring} returnKeyType="go" maxLength={120} error={recoveryError}
                    onChangeText={value => { setRecovery(value); setRecoveryError(''); }} onSubmitEditing={() => void restoreOrder()} />
                  <Action title={restoring ? 'Attendi…' : 'Apri ordine'} disabled={!recovery.trim() || restoring} onPress={() => void restoreOrder()} />
                </Disclosure>
              </View>
              <ProfileSection profile={profile} change={async next => {
                await guestStorage.set(profileStorageKey, next ? `${next.id}.${next.token}` : '');
                setProfile(next);
              }} open={record => { setGuest(record); setScreen('order'); }} />
            </View>)}
            {screen === 'order' && guest && <OrderView key={guest.id} guest={guest} onPaid={onPaid} profile={profile} autoPay={autoPayOrderId === guest.id} demoMode={catalog?.demoMode} />}
          </ScrollView>
          {productPanel && selected?.available && <SafeAreaView edges={['bottom']} style={[styles.detailFooter, Platform.OS === 'web' && height >= 750 && styles.webFooterInset]}>
            <View style={[ui.split, ui.panel]}><Text style={ui.label}>Totale</Text><Text style={ui.total}>{formatPrice(lineTotal(selected.pricePerKgCents, grams))}</Text></View>
            <Action title="Aggiungi al carrello" icon="cart-outline"
              disabled={!cartLoaded || grams + (cart[selected.id]?.grams ?? 0) > selected.maxGrams}
              onPress={() => { setCart(previous => changeQuantity(previous, selected, (previous[selected.id]?.grams ?? 0) + grams)); setCartOrderId(undefined); setScreen('cart'); }} />
          </SafeAreaView>}
          {cartPanel && items.length > 0 && <View style={styles.footer}>
            <View style={[ui.split, ui.panel]}><Text style={ui.label}>Totale ordine</Text><Text style={ui.total}>{formatPrice(subtotal)}</Text></View>
            <Action title="Procedi al pagamento" disabled={disabledCheckout} onPress={() => { setCheckoutStep('fulfillment'); setScreen('checkout'); }} />
          </View>}
        </View>}
        {nav.some(item => item.screen === screen) && <SafeAreaView edges={['bottom']} style={[styles.nav, home && styles.homeNav]}>
          <View style={styles.navRow}>{nav.map(item => {
            const active = screen === item.screen;
            const color = active ? (home ? '#FF262B' : red) : home ? '#FFF' : ink;
            return <Pressable key={item.screen} accessibilityRole="tab" accessibilityState={{ selected: active }}
              accessibilityLabel={item.screen === 'cart' && items.length ? `${item.label}, ${items.length} prodotti` : item.label}
              onPress={() => item.screen === 'catalog' ? openCatalog() : setScreen(item.screen)} style={styles.tab}>
              <View>
                <Icon name={item.icon} color={color} size={25} />
                {item.screen === 'cart' && items.length > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{items.length}</Text></View>}
              </View>
              <Text style={[styles.tabLabel, { color }]}>{item.label}</Text>
            </Pressable>;
          })}</View>
        </SafeAreaView>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}

class ErrorBoundary extends Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <SafeAreaView style={[styles.safe, styles.content, { backgroundColor: paper }]}><Text style={ui.error}>Si è verificato un problema nell’app.</Text>
      <Action title="Riapri l’app" onPress={() => this.setState({ failed: false })} /></SafeAreaView>;
  }
}

export default function App() {
  return <SafeAreaProvider><ErrorBoundary><Main /></ErrorBoundary></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#241B19' },
  safe: { flex: 1, backgroundColor: dark, width: '100%', maxWidth: Platform.OS === 'web' ? 430 : undefined, alignSelf: 'center', paddingTop: Platform.OS === 'web' ? 22 : 0 },
  withHeader: { paddingTop: Platform.OS === 'web' ? 45 : 0 },
  withPhoto: { paddingTop: 0 },
  frame: { flex: 1 },
  sheet: { flex: 1, backgroundColor: paper, borderTopLeftRadius: 25, borderTopRightRadius: 25, overflow: 'hidden', marginHorizontal: 8 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 14, paddingVertical: 14, gap: 11 },
  catalogContent: { paddingHorizontal: 12, paddingVertical: 4 },
  emptyCatalog: { ...ui.copy, padding: 15 },
  stack: { gap: 13 },
  profileContent: { gap: 21, paddingHorizontal: 3, paddingVertical: 6 },
  profileHint: { color: muted, fontSize: 15, lineHeight: 20 },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: line },
  rowPressed: { opacity: 0.68 },
  productText: { flex: 1, gap: 5 },
  roundAdd: { width: 35, height: 35, borderRadius: 18, backgroundColor: '#C60006', alignItems: 'center', justifyContent: 'center' },
  productSheet: { backgroundColor: dark, borderTopLeftRadius: 0, borderTopRightRadius: 0, marginHorizontal: 0 },
  detailContent: { flexGrow: 1 },
  fullPhoto: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  productPhoto: { backgroundColor: '#332018' },
  photoActions: { flexDirection: 'row', justifyContent: 'space-between', padding: 13, paddingTop: Platform.OS === 'web' ? 47 : 3 },
  photoButton: { ...ui.iconButton, borderRadius: 22, backgroundColor: '#0005' },
  detail: { flexGrow: 1, backgroundColor: paper, borderTopLeftRadius: 17, borderTopRightRadius: 17, marginTop: -7, padding: 17, paddingBottom: 8, gap: 7 },
  detailFooter: { padding: 16, paddingTop: 8, paddingBottom: Platform.OS === 'web' ? 22 : 14, gap: 14, backgroundColor: paper },
  webFooterInset: { paddingBottom: 44 },
  price: { color: red, fontWeight: '800', fontSize: 23, letterSpacing: -0.6 },
  quantityLabel: { marginTop: 6 },
  minimum: { color: ink, textAlign: 'center', fontSize: 13 },
  recoveryCode: { padding: 13, color: ink, backgroundColor: '#FFF', borderRadius: 10, fontSize: 13 },
  oldPrice: { color: muted, textDecorationLine: 'line-through', fontSize: 13 },
  split: ui.split,
  search: { gap: 5, paddingTop: 10 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  filter: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  panel: ui.panel,
  cartItem: { gap: 10, paddingVertical: 4 },
  cartRow: { flexDirection: 'row', gap: 12, alignItems: 'center', position: 'relative' },
  cartDetails: { flex: 1, gap: 4 },
  cartName: { paddingRight: 25 },
  trash: { position: 'absolute', top: 0, right: -3, width: 31, height: 31, alignItems: 'center', justifyContent: 'center' },
  lineTotal: { color: ink, fontWeight: '800', fontSize: 19, letterSpacing: -0.5 },
  footer: { padding: 13, paddingBottom: 17, gap: 13 },
  nav: { paddingBottom: Platform.OS === 'web' ? 25 : 1, paddingHorizontal: 4, backgroundColor: paper, borderTopWidth: 1, borderTopColor: line },
  homeNav: { backgroundColor: '#0D0C0D', borderTopColor: '#FFFFFF19' },
  navRow: { flexDirection: 'row' },
  tab: { flex: 1, minHeight: 56, padding: 6, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabLabel: { fontSize: 12, fontWeight: '600', textAlign: 'center', letterSpacing: -0.25 },
  badge: { position: 'absolute', right: -9, top: -4, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  badgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
});
