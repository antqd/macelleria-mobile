'use client';

import { ArrowRight, Boxes, CirclePercent, Euro, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Feedback, usePanel } from './components';
import { euro, labels, message, panel, time, weight, type DashboardData, type OrderDetail, type OrderRow, type Status } from './data';

const weekday = new Intl.DateTimeFormat('it-IT', { weekday: 'short', timeZone: 'Europe/Rome' });

function OrderChart({ days }: { days: DashboardData['days'] }) {
  const step = Math.max(1, Math.ceil(Math.max(0, ...days.map(day => day.count)) / 4));
  const x = (index: number) => 28 + index * 47;
  const y = (count: number) => 119 - count / (step * 4) * 102;
  const points = days.map((day, i) => `${x(i)},${y(day.count)}`);
  return <svg className="orderChart" viewBox="0 0 328 146" role="img" aria-label={days.map(day => `${day.date}: ${day.count} ordini`).join(', ')}>
    <defs><linearGradient id="chartFill" x2="0%" y2="100%"><stop offset="0%" stopColor="#ef333e" stopOpacity=".5" /><stop offset="100%" stopColor="#ef333e" stopOpacity=".04" /></linearGradient></defs>
    {[0, 1, 2, 3, 4].map(tick => <g key={tick}>
      <line x1="28" x2="310" y1={y(tick * step)} y2={y(tick * step)} className="chartGrid" />
      <text x="19" y={y(tick * step) + 4} textAnchor="end">{tick * step}</text>
    </g>)}
    <polygon points={`28,119 ${points.join(' ')} 310,119`} fill="url(#chartFill)" />
    <polyline points={points.join(' ')} fill="none" stroke="#ff525b" strokeWidth="2.5" strokeLinejoin="round" />
    {days.map((day, index) => <g key={day.date}>
      <circle cx={x(index)} cy={y(day.count)} r="2.7" fill="#ff525b"><title>{day.date} · {day.count} ordini</title></circle>
      <text x={x(index)} y="137" textAnchor="middle">{weekday.format(new Date(`${day.date}T12:00:00Z`))}</text>
    </g>)}
  </svg>;
}

export function Dashboard({ data, open, viewOrders }: { data?: DashboardData; open: (id: string) => void; viewOrders: () => void }) {
  if (!data) return null;
  const kpis = [
    { name: 'Ordini oggi', value: data.todayOrders, text: `${data.preparing} da preparare`, icon: ShoppingCart, tone: 'red' },
    { name: 'Incasso oggi', value: euro(data.revenueCents), icon: Euro, tone: 'green' },
    { name: 'Prodotti attivi', value: data.activeProducts, icon: Boxes, tone: 'neutral' },
    { name: 'Offerte attive', value: data.offers, icon: CirclePercent, tone: 'red' },
  ];
  return <>
    <div className="kpis">{kpis.map(({ name, value, text, icon: Icon, tone }) => <article key={name} className="surface kpi">
      <span className={`kpiIcon ${tone}`}><Icon size={22} strokeWidth={1.6} aria-hidden="true" /></span>
      <div><p>{name}</p><strong>{value}</strong>{text && <small>{text}</small>}</div>
    </article>)}</div>
    <div className="dashboardGrid">
      <section className="surface section recentOrders">
        <div className="sectionHeading"><h2>Ordini recenti</h2><button className="link" onClick={viewOrders}>Vedi tutti <ArrowRight size={15} aria-hidden="true" /></button></div>
        {data.recent.length ? <div className="tableScroll"><table>
          <thead><tr><th>Ordine</th><th>Cliente</th><th>Totale</th><th>Modalità</th><th>Stato</th></tr></thead>
          <tbody>{data.recent.map(order => <tr key={order.id}>
            <td><button className="link orderNumber" onClick={() => open(order.id)}>#{order.number}</button></td>
            <td>{order.customerName}</td><td className="money">{euro(order.totalCents)}</td>
            <td>{order.fulfillment === 'PICKUP' ? 'Ritiro' : 'Consegna'}</td>
            <td><span className="pill" data-status={order.status}>{labels[order.status]}</span></td>
          </tr>)}</tbody>
        </table></div> : <p className="empty">Gli ordini confermati compariranno qui.</p>}
      </section>
      <section className="surface section chartCard">
        <div><h2>Andamento ordini</h2><p>Ultimi 7 giorni</p></div>
        <OrderChart days={data.days} />
      </section>
    </div>
  </>;
}

export function OrderList({ open }: { open: (id: string) => void }) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page), ...(search ? { search } : {}) });
  if (status === 'FAILED') query.set('payment', status);
  else if (status) query.set('status', status);
  const { value, error } = usePanel<{ orders: OrderRow[]; count: number }>(`/orders?${query}`, 20000);
  return <section className="surface section">
    <form className="toolbar" onSubmit={event => { event.preventDefault(); setSearch(input.trim()); setPage(1); }}>
      <input aria-label="Cerca per numero, nome o telefono" value={input} onChange={event => setInput(event.target.value)} placeholder="Numero, nome o telefono" maxLength={100} />
      <select aria-label="Filtra per stato" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
        <option value="">Ordini confermati</option>
        <option value="FAILED">Pagamenti falliti</option>
        {Object.entries(labels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <button>Cerca</button>
    </form>
    <Feedback error={error} loading={!value} />
    {value && (value.orders.length ? <>
      <div className="tableScroll"><table><thead><tr><th>Ordine</th><th>Cliente</th><th>Prodotti</th><th>Ricezione</th><th>Stato</th><th>Totale</th><th>Data</th></tr></thead>
        <tbody>{value.orders.map(order => <tr key={order.id}>
          <td><button type="button" className="link" onClick={() => open(order.id)}>#{order.number}</button></td>
          <td>{order.customerName}<small>{order.phone}</small></td>
          <td>{order.items.map((item, index) => <small key={index}>{item.name} · {weight(item.grams)}</small>)}</td>
          <td>{order.fulfillment === 'PICKUP' ? 'Ritiro' : 'Consegna'}</td>
          <td><span className="pill" data-status={order.status}>{labels[order.status]}</span></td><td>{euro(order.totalCents)}</td><td>{time(order.createdAt)}</td>
        </tr>)}</tbody></table></div>
      <div className="actions"><button className="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Precedente</button>
        <span>Pagina {page}</span><button className="secondary" disabled={page * 25 >= value.count} onClick={() => setPage(page + 1)}>Successiva</button></div>
    </> : <p className="empty">Nessun ordine corrispondente.</p>)}
  </section>;
}

export function Detail({ id, close, demoMode }: { id: string; close: () => void; demoMode?: boolean }) {
  const { value: order, error, reload } = usePanel<OrderDetail>(`/orders/${id}`, 15000);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false);
  const payments = { PENDING: 'In attesa', PAID: demoMode ? 'Pagamento simulato' : 'Pagato', FAILED: 'Fallito', REFUNDED: 'Rimborsato' };

  async function change(status?: Status) {
    setBusy(true);
    setFeedback('');
    try {
      if (status) await panel(`/orders/${id}`, 'PATCH', { status });
      else {
        const result = await panel<{ pending: boolean; refundStatus: string | null }>(`/orders/${id}/cancel`, 'POST');
        if (result.pending) setFeedback(result.refundStatus === 'failed' ? 'Il rimborso è fallito. Verifica il pagamento nel pannello Stripe.' : 'Rimborso in attesa di conferma.');
      }
      setCancel(false);
      await reload();
    } catch (failure) {
      setFeedback(message(failure));
    } finally {
      setBusy(false);
    }
  }
  return <section className="surface section printOrder">
    <div className="actions noPrint"><button className="secondary" onClick={close}>Tutti gli ordini</button><button className="secondary" disabled={!order} onClick={() => window.print()}>Stampa</button></div>
    <Feedback error={error} loading={!order} />
    {order && <>
      <h2>Ordine #{order.number}</h2><p>{time(order.createdAt)} · {labels[order.status]} · {payments[order.paymentStatus]}</p>
      <div className="info">
        <section><h3>Cliente</h3><p>{order.customerName}</p><a href={`tel:${order.phone.replace(/[^\d+]/g, '')}`}>{order.phone}</a></section>
        <section><h3>{order.fulfillment === 'PICKUP' ? 'Ritiro in macelleria' : 'Consegna a domicilio'}</h3>
          {order.deliveryAddress && <><p>{order.deliveryAddress.street} {order.deliveryAddress.streetNumber}</p><p>{order.deliveryAddress.postalCode} {order.deliveryAddress.city}</p><p>{order.deliveryAddress.notes}</p></>}
          {order.pickupSnapshot && <><p>{order.pickupSnapshot.address}</p><p>{order.pickupSnapshot.hours}</p></>}
        </section>
      </div>
      <div className="tableScroll"><table><thead><tr><th>Prodotto</th><th>Peso</th><th>Importo</th></tr></thead>
        <tbody>{order.items.map((item, index) => <tr key={index}><td>{item.name}</td><td>{weight(item.grams)}</td><td>{euro(item.totalCents)}</td></tr>)}</tbody>
      </table></div>
      <p>Subtotale {euro(order.subtotalCents)} · Consegna {euro(order.deliveryFeeCents)}</p>
      <h3>Totale {euro(order.totalCents)}</h3>
      <div className="noPrint">
        <Feedback error={feedback} />
        {order.cancellationRequested && <p>Richiesta di rimborso in corso.</p>}
        <div className="actions">
          {!order.cancellationRequested && order.next.map(status => <button key={status} disabled={busy} onClick={() => void change(status)}>{labels[status]}</button>)}
          {order.canRefund &&
            <button className="secondary" disabled={busy} onClick={() => setCancel(true)}>{order.cancellationRequested ? 'Controlla il rimborso' : 'Annulla e rimborsa'}</button>}
        </div>
        {cancel && <div className="confirm"><p>Confermi la richiesta di rimborso di {euro(order.totalCents)}?</p>
          <div className="actions"><button disabled={busy} onClick={() => void change()}>Conferma rimborso</button><button className="secondary" disabled={busy} onClick={() => setCancel(false)}>Indietro</button></div>
        </div>}
      </div>
    </>}
  </section>;
}
