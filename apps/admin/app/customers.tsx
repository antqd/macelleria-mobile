'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { Feedback, usePanel } from './components';
import { time } from './data';

type Customer = { name: string; phone: string; orders: number; lastOrder: string | null };

export function Customers() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page), search });
  const { value, error } = usePanel<{ customers: Customer[]; hasMore: boolean }>(`/customers?${query}`);
  return <section className="surface section">
    <form className="toolbar" onSubmit={event => { event.preventDefault(); setSearch(input.trim()); setPage(1); }}>
      <label className="searchBox"><Search size={16} aria-hidden="true" /><input aria-label="Cerca cliente" placeholder="Nome o telefono" value={input} onChange={event => setInput(event.target.value)} maxLength={100} /></label>
      <button>Cerca</button>
    </form>
    <Feedback error={error} loading={!value} />
    {value && (value.customers.length ? <div className="tableScroll"><table>
      <thead><tr><th>Cliente</th><th>Telefono</th><th>Ordini</th><th>Ultimo ordine</th></tr></thead>
      <tbody>{value.customers.map(customer => <tr key={JSON.stringify([customer.name, customer.phone])}>
        <td><strong>{customer.name}</strong></td><td><a href={`tel:${customer.phone.replace(/[^\d+]/g, '')}`}>{customer.phone}</a></td>
        <td>{customer.orders}</td><td>{customer.lastOrder ? time(customer.lastOrder) : '—'}</td>
      </tr>)}</tbody>
    </table></div> : <p className="empty">Nessun cliente corrispondente.</p>)}
    {(page > 1 || value?.hasMore) && <div className="actions">
      <button className="secondary" disabled={page === 1} onClick={() => setPage(current => current - 1)}>Precedente</button>
      <span>Pagina {page}</span>
      <button className="secondary" disabled={!value?.hasMore} onClick={() => setPage(current => current + 1)}>Successiva</button>
    </div>}
  </section>;
}
