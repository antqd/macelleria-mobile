/// <reference types="next/image-types/global" />
'use client';

import Image from 'next/image';
import { Bell, Boxes, ChevronDown, ClipboardList, Home, Layers3, LogOut, Settings2, ShoppingBag, Tag, UsersRound, Utensils } from 'lucide-react';
import logo from '../../../assets/longhorn.png';
import { useEffect, useRef, useState } from 'react';
import { Feedback, Field, Form, read, usePanel } from './components';
import { CatalogPage, type CatalogSection } from './catalog';
import { message, panel, PanelError, type DashboardData } from './data';
import { Dashboard, Detail, OrderList } from './orders';
import { Customers } from './customers';
import { Settings } from './settings';

type Tab = 'dashboard' | 'orders' | 'settings' | 'customers' | CatalogSection;
const tabs = [
  { id: 'dashboard', title: 'Dashboard', icon: Home, description: 'Panoramica attività della macelleria' },
  { id: 'orders', title: 'Ordini', icon: ClipboardList, description: 'Segui gli ordini dal pagamento alla consegna' },
  { id: 'products', title: 'Prodotti', icon: Boxes, description: 'Gestisci il catalogo della macelleria' },
  { id: 'categories', title: 'Categorie', icon: Layers3, description: 'Organizza i prodotti visibili nell’app' },
  { id: 'promotions', title: 'Offerte', icon: Tag, description: 'Programma gli sconti del catalogo' },
  { id: 'daily', title: 'Preparati del giorno', icon: Utensils, description: 'Gestisci la selezione del laboratorio' },
  { id: 'customers', title: 'Clienti', icon: UsersRound, description: 'Consulta i contatti degli ordini confermati' },
  { id: 'settings', title: 'Impostazioni', icon: Settings2, description: 'Dati del negozio, consegna e notifiche' },
] as const;

function Brand() {
  return <div className="wordmark">
    <Image src={logo} alt="" width={57} priority />
    <span>MACELLERIA</span>
    <strong>CHIAPPETTA</strong>
    <small>ADMIN</small>
  </div>;
}

function Workspace({ email, logout }: { email: string; logout: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [order, setOrder] = useState('');
  const [notification, setNotification] = useState('');
  const [browserNotify, setBrowserNotify] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const previous = useRef<Set<string> | undefined>(undefined);
  const { value, error } = usePanel<DashboardData>('/dashboard', 20000);

  useEffect(() => {
    setBrowserNotify(typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('chiappetta-notify') === 'true');
  }, []);
  useEffect(() => {
    if (!value) return;
    const current = new Set(value.recent.map(item => item.id));
    const incoming = previous.current ? value.recent.filter(item => !previous.current?.has(item.id)) : [];
    previous.current = current;
    if (!incoming.length) return;
    const text = incoming.length === 1 ? `Nuovo ordine #${incoming[0].number}` : `${incoming.length} nuovi ordini`;
    setNotification(text);
    if (browserNotify && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { new Notification('Macelleria Chiappetta', { body: text, tag: incoming[0].id }); } catch { /* The in-app notice is sufficient. */ }
    }
  }, [value, browserNotify]);

  async function changeBrowserNotify() {
    if (browserNotify) {
      localStorage.removeItem('chiappetta-notify');
      setBrowserNotify(false);
      return;
    }
    if (typeof Notification === 'undefined' || await Notification.requestPermission() !== 'granted') {
      throw new Error('Le notifiche del browser non sono disponibili o non sono state consentite.');
    }
    localStorage.setItem('chiappetta-notify', 'true');
    setBrowserNotify(true);
  }

  const open = (id: string) => { setTab('orders'); setOrder(id); window.scrollTo(0, 0); };
  const currentTab = tabs.find(item => item.id === tab)!;
  const initials = email.split('@')[0].split(/[._-]/).map(part => part[0]).join('').slice(0, 2).toUpperCase() || 'A';
  function goTo(next: Tab) { setTab(next); setOrder(''); window.scrollTo(0, 0); }
  return <div className="appShell">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Sezioni del pannello">{tabs.map(({ id, title, icon: Icon }) => <button key={id} className={id === tab ? 'current' : ''}
        aria-current={id === tab ? 'page' : undefined} onClick={() => goTo(id)}>
        <Icon size={17} aria-hidden="true" />{title}
        {id === 'orders' && Boolean(value?.preparing) && <span className="navCount" aria-label={`${value?.preparing} ordini da preparare`}>{value?.preparing}</span>}
      </button>)}</nav>
      <div className="account">
        <a href="/shop" target="_blank" rel="noreferrer"><ShoppingBag size={17} /> Apri il negozio</a>
        <button onClick={() => {
          setLogoutError('');
          void logout().catch(failure => setLogoutError(message(failure)));
        }}><LogOut size={17} aria-hidden="true" /> Esci</button>
      </div>
    </aside>
    <main className="workspace">
      <header className="workspaceHeader">
        <div><h1>{currentTab.title}</h1><p>{currentTab.description}</p></div>
        <div className="accountBar">
          <button className="iconButton" aria-label="Notifiche e impostazioni" onClick={() => goTo('settings')}><Bell size={20} /></button>
          <button className="profileButton" aria-label={`Impostazioni account ${email}`} onClick={() => goTo('settings')}>
            <span className="avatar">{initials}</span><span className="profileText"><strong>{email.split('@')[0]}</strong><small>Amministratore</small></span><ChevronDown size={14} />
          </button>
        </div>
      </header>
      <Feedback error={logoutError} />
      {value?.demoMode && <p className="notice demoNotice">Modalità presentazione · ordini e incassi dimostrativi</p>}
      {notification && <div className="notice"><span role="status">{notification}</span>
        <button className="secondary" onClick={() => { setNotification(''); setTab('orders'); setOrder(''); }}>Vai agli ordini</button>
        <button className="secondary" onClick={() => setNotification('')} aria-label="Chiudi notifica">×</button>
      </div>}
      {tab === 'dashboard' && <><Feedback error={error} loading={!value} />
        {Boolean(value?.failedPayments) && <p className="error" role="status">Pagamenti falliti nelle ultime 24 ore: {value?.failedPayments}. Li trovi nel filtro Pagamenti falliti.</p>}
        <Dashboard data={value} open={open} viewOrders={() => goTo('orders')} /></>}
      {tab === 'orders' && (order ? <Detail key={order} id={order} close={() => setOrder('')} demoMode={value?.demoMode} /> : <OrderList open={open} />)}
      {tab === 'customers' && <Customers />}
      {tab === 'settings' && <Settings browserNotify={browserNotify} changeBrowserNotify={changeBrowserNotify} />}
      {(tab === 'products' || tab === 'categories' || tab === 'daily' || tab === 'promotions') && <CatalogPage key={tab} section={tab} />}
    </main>
  </div>;
}

export default function Page() {
  const [email, setEmail] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void panel<{ email: string }>('/session', 'GET', undefined, controller.signal).then(row => setEmail(row.email)).catch(failure => {
      if (!controller.signal.aborted && !(failure instanceof PanelError && failure.status === 401)) setError(message(failure));
    }).finally(() => { if (!controller.signal.aborted) setLoaded(true); });
    const expire = () => setEmail('');
    window.addEventListener('session-expired', expire);
    return () => { controller.abort(); window.removeEventListener('session-expired', expire); };
  }, []);
  if (!loaded) return <main className="login"><Feedback loading /></main>;
  if (email) return <Workspace email={email} logout={async () => { await panel('/session', 'DELETE'); setEmail(''); }} />;
  return <main className="login">
    <section className="surface section loginCard">
      <Brand />
      <h1>Accedi al pannello</h1>
      <Feedback error={error} />
      <Form saveLabel="Accedi" onSave={async form => {
        setError('');
        const data = await panel<{ email: string }>('/session', 'POST', { email: read(form, 'email'), password: String(form.get('password') ?? '') });
        setEmail(data.email);
      }}>
        <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
        <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
      </Form>
    </section>
  </main>;
}
