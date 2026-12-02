import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { CalendarDays, ChevronDown, MapPin, PackageCheck, Plus, RefreshCw, Search, ShoppingCart, Truck, Wallet } from 'lucide-react'
import { Button, Badge, PageContainer, StateBlock } from '../components/shared'
import { formatPKR } from '../business/utils/formatters'
import { getPakistanBusinessDate } from '../business/utils/date'
import { useAuthStore } from '../features/auth/auth.store'
import { useRegions } from '../features/regions/regionalInventory.api'
import { AddPurchaseModal } from '../features/purchases/components/AddPurchaseModal'
import { usePurchases, useInvalidatePurchases, writePurchase } from '../features/purchases/purchase.api'
import type { PurchaseDto } from '../features/purchases/types/purchaseApi'
import '../features/sales/sales.css'
import '../features/regions/regions.css'
import '../features/customers/customers.css'
import '../features/purchases/purchases.css'

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'received', label: 'Received' },
  { value: 'pending', label: 'Not received' },
  { value: 'in_transit', label: 'In transit' },
  { value: 'voided', label: 'Reversed' },
] as const
const STATUS_LABEL: Record<PurchaseDto['status'], string> = { received: 'Received', pending: 'Not received', in_transit: 'In transit', voided: 'Reversed' }
const TIME_FORMAT = new Intl.DateTimeFormat('en-PK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' })
const kg = (value: number) => `${value.toLocaleString('en-PK', { maximumFractionDigits: 3 })} kg`

export function PurchasesPage({ historyOnly = false }: { historyOnly?: boolean }) {
  const location = useLocation()
  const recordId = new URLSearchParams(location.search).get('record')
  const recordRef = useRef<HTMLElement>(null)
  const [region, setRegion] = useState(''), [search, setSearch] = useState(''), [status, setStatus] = useState('')
  const [from, setFrom] = useState(''), [to, setTo] = useState('')
  useEffect(() => { if (recordId) { setRegion(''); setSearch(''); setStatus(''); setFrom(''); setTo('') } }, [recordId, location.key])
  const [adding, setAdding] = useState(false)
  const [selected, setSelected] = useState<PurchaseDto | null>(null)
  const [action, setAction] = useState<'receive' | 'void' | 'payments'>('receive')
  const [reason, setReason] = useState(''), [amount, setAmount] = useState(''), [method, setMethod] = useState('cash')
  const frozen = useRef<{ path: string; body: object } | null>(null)
  const query = usePurchases(region), regions = useRegions(), invalidate = useInvalidatePurchases()
  const role = useAuthStore(state => state.session?.user.role)
  const canManage = role === 'owner' || role === 'admin'
  useEffect(() => { if (!historyOnly && new URLSearchParams(location.search).get('action') === 'add') setAdding(true) }, [location.search, historyOnly])
  const mutation = useMutation({ mutationFn: ({ path, body }: { path: string; body: object }) => writePurchase(path, body), retry: false, onSuccess: async () => { frozen.current = null; setSelected(null); await invalidate() } })
  const rows = useMemo(() => (query.data ?? []).filter(row => (!status || row.status === status) && (!from || row.businessDate >= from) && (!to || row.businessDate <= to) && [row.supplierName, row.productName, row.reference, row.regionName, row._id].join(' ').toLowerCase().includes(search.trim().toLowerCase())), [query.data, status, from, to, search])
  useEffect(() => { recordRef.current?.scrollIntoView?.({ block: 'center' }); recordRef.current?.focus() }, [rows, recordId])
  const active = rows.filter(row => row.status !== 'voided')
  const totalValue = active.reduce((sum, row) => sum + row.totalAmount, 0)
  const receivedKg = active.filter(row => row.status === 'received').reduce((sum, row) => sum + Math.round(row.quantityKg * 1000), 0) / 1000
  const paidTotal = active.reduce((sum, row) => sum + row.paidAmount, 0)
  const dueTotal = active.filter(row => row.receivingRegion).reduce((sum, row) => sum + Math.max(0, row.totalAmount - row.paidAmount), 0)
  const hasFilters = Boolean(search || region || status || from || to)
  function open(row: PurchaseDto, next: typeof action) { frozen.current = null; mutation.reset(); setSelected(row); setAction(next); setReason(''); setAmount(''); setMethod('cash') }
  async function confirm() {
    if (!selected || mutation.isPending) return
    frozen.current ??= { path: '/' + selected._id + '/' + action, body: action === 'void' ? { reason } : action === 'payments' ? { amountPkr: Number(amount), method, businessDate: getPakistanBusinessDate(), idempotencyKey: crypto.randomUUID() } : {} }
    try { await mutation.mutateAsync(frozen.current) } catch { /* Frozen intent is kept for retries. */ }
  }

  return <PageContainer className="sales-page purchases-page purchases-v2">
    <div className="page-heading purchases-heading">
      <div><div className="eyebrow">Procurement</div><h1>{historyOnly ? 'Purchase History' : 'Purchases'}</h1><p>Everything you buy from suppliers: what, how much, from whom and when.</p></div>
      <div className="page-actions">
        <Button aria-label="Refresh purchases" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={16} className={query.isFetching ? 'is-spinning' : ''} /> Refresh</Button>
        {canManage && !historyOnly && <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} /> Add Purchase</Button>}
      </div>
    </div>

    <div className="purchase-kpis">
      <Kpi icon={<ShoppingCart size={18} />} tone="blue" label="Total purchased" value={formatPKR(totalValue)} detail={`${active.length} purchase${active.length === 1 ? '' : 's'}${hasFilters ? ' · filtered' : ''}`} />
      <Kpi icon={<PackageCheck size={18} />} tone="green" label="Stock received" value={kg(receivedKg)} detail="Added to regional stock" />
      <Kpi icon={<Wallet size={18} />} tone="violet" label="Paid to suppliers" value={formatPKR(paidTotal)} detail="Payments recorded" />
      <Kpi icon={<Truck size={18} />} tone="orange" label="Still to pay" value={formatPKR(dueTotal)} detail="Outstanding supplier dues" />
    </div>

    <section className="purchase-toolbar" aria-label="Filter purchases">
      <label className="purchase-v2-search"><Search size={16} aria-hidden="true" /><span className="sr-only">Search purchases</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search supplier, product or invoice" /></label>
      <label className="purchase-filter"><span>Region</span><select value={region} onChange={event => setRegion(event.target.value)} aria-label="Receiving region"><option value="">All regions</option>{(regions.data ?? []).map(row => <option key={row._id} value={row._id}>{row.name}</option>)}</select></label>
      <label className="purchase-filter"><span>From</span><input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
      <label className="purchase-filter"><span>To</span><input type="date" min={from || undefined} value={to} onChange={event => setTo(event.target.value)} /></label>
      <div className="purchase-status-chips" role="group" aria-label="Status">
        {STATUS_FILTERS.map(option => <button key={option.value || 'all'} type="button" aria-pressed={status === option.value} className={status === option.value ? 'is-active' : ''} onClick={() => setStatus(option.value)}>{option.label}</button>)}
        {hasFilters && <button type="button" className="purchase-clear" onClick={() => { setSearch(''); setRegion(''); setStatus(''); setFrom(''); setTo('') }}>Clear filters</button>}
      </div>
    </section>

    {selected && <section className="purchase-action-panel" role="region" aria-label="Confirm purchase action">
      <div><h2>{action === 'receive' ? 'Mark as received' : action === 'void' ? 'Reverse this purchase' : 'Record supplier payment'}</h2><p>{selected.productName} · {kg(selected.quantityKg)} · {selected.supplierName} · {selected.regionName}</p></div>
      <fieldset disabled={mutation.isPending || Boolean(frozen.current)}>{action === 'void' ? <label>Reason<input maxLength={240} value={reason} onChange={event => setReason(event.target.value)} placeholder="Why is it being reversed?" /></label> : action === 'payments' ? <><label>Payment amount (PKR)<input type="number" inputMode="numeric" min="1" step="1" max={selected.totalAmount - selected.paidAmount} value={amount} onChange={event => setAmount(event.target.value)} placeholder={`Up to ${formatPKR(selected.totalAmount - selected.paidAmount)}`} /></label><label>Payment method<select value={method} onChange={event => setMethod(event.target.value)}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option></select></label></> : <p>{kg(selected.quantityKg)} will be added to {selected.regionName}. This is recorded once.</p>}</fieldset>
      {mutation.isError && <p className="customer-form-error" role="alert">{mutation.error.message} Retry uses the same request.</p>}
      <div className="page-actions"><Button disabled={mutation.isPending} onClick={() => setSelected(null)}>Cancel</Button><Button variant="primary" loading={mutation.isPending} disabled={mutation.isPending || (action === 'void' && !reason.trim()) || (action === 'payments' && (!Number.isSafeInteger(Number(amount)) || Number(amount) <= 0 || Number(amount) > selected.totalAmount - selected.paidAmount))} onClick={() => void confirm()}>{mutation.isError ? 'Retry same action' : action === 'receive' ? 'Mark received' : action === 'void' ? 'Reverse purchase' : 'Save payment'}</Button></div>
    </section>}

    {query.isPending ? <StateBlock variant="loading" title="Loading purchases" message="" />
      : query.isError ? <StateBlock variant="error" title="Purchases unavailable" message={query.error.message} action={<Button onClick={() => void query.refetch()}>Retry</Button>} />
        : rows.length === 0 ? <StateBlock icon={<ShoppingCart size={22} />} title={hasFilters ? 'No purchases match these filters' : 'No purchases yet'} message={hasFilters ? 'Try clearing the filters.' : 'Record what you buy from your suppliers.'} action={!hasFilters && canManage && !historyOnly ? <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} /> Add Purchase</Button> : undefined} />
          : <ul className="purchase-list" aria-label="Purchases">{rows.map(row => {
            const legacy = !row.receivingRegion
            const due = Math.max(0, row.totalAmount - row.paidAmount)
            const paidShare = row.totalAmount > 0 ? Math.min(100, Math.round(row.paidAmount / row.totalAmount * 100)) : 100
            const highlighted = row._id === recordId
            return <li key={row._id} ref={highlighted ? recordRef as React.Ref<HTMLLIElement> : undefined} tabIndex={highlighted ? -1 : undefined} className={`purchase-card ${row.status === 'voided' ? 'is-voided' : ''} ${highlighted ? 'is-highlighted' : ''}`}>
              <div className="purchase-card-main">
                <div className="purchase-card-product">
                  <h3>{row.productName || 'Historical product'}</h3>
                  <p>{kg(row.quantityKg)}{row.unitCost !== undefined && <> @ {formatPKR(row.unitCost)}/kg</>}</p>
                </div>
                <ul className="purchase-card-meta">
                  <li><Truck size={14} aria-hidden="true" />{row.supplierName || 'Historical supplier'}</li>
                  <li><MapPin size={14} aria-hidden="true" />{row.regionName || 'Legacy unallocated'}</li>
                  <li><CalendarDays size={14} aria-hidden="true" />{row.businessDate}{row.createdAt && <> · {TIME_FORMAT.format(new Date(row.createdAt))}</>}</li>
                </ul>
              </div>
              <div className="purchase-card-money">
                <div className="purchase-card-total"><span>Total</span><strong>{formatPKR(row.totalAmount)}</strong></div>
                {legacy ? <small className="purchase-muted">Legacy payments not recorded</small>
                  : <div className="purchase-paid"><div className="purchase-paid-bar" aria-hidden="true"><i style={{ width: `${paidShare}%` }} /></div><small>{formatPKR(row.paidAmount)} paid · {row.status === 'voided' ? 'Reversed' : due > 0 ? `${formatPKR(due)} due` : 'Fully paid'}</small></div>}
                <Badge tone={row.status === 'received' ? 'success' : row.status === 'voided' ? 'danger' : 'warning'}>{STATUS_LABEL[row.status]}</Badge>
              </div>
              <details className="purchase-card-details" open={highlighted || undefined}>
                <summary><ChevronDown size={14} aria-hidden="true" /> Details</summary>
                <dl>
                  <div><dt>Invoice / reference</dt><dd>{row.reference || 'None'}</dd></div>
                  <div><dt>Tax · shipping · discount</dt><dd>{formatPKR(row.taxAmount ?? 0)} · {formatPKR(row.shippingAmount ?? 0)} · {formatPKR(row.discountAmount ?? 0)}</dd></div>
                  <div><dt>Notes</dt><dd>{row.notes || 'No notes'}</dd></div>
                  {row.voidReason && <div><dt>Reversal reason</dt><dd>{row.voidReason}</dd></div>}
                  <div><dt>Payments</dt><dd>{row.payments?.length ? row.payments.map((payment, index) => <span key={index} className="purchase-payment-line">{payment.businessDate}: {formatPKR(payment.amountPkr)} ({payment.method.replaceAll('_', ' ')})</span>) : 'No payments yet'}</dd></div>
                  <div><dt>Record ID</dt><dd className="purchase-id">{row._id}</dd></div>
                </dl>
              </details>
              {canManage && !legacy && row.status !== 'voided' && <div className="purchase-card-actions">
                {row.status !== 'received' && <Button onClick={() => open(row, 'receive')}>Receive</Button>}
                {row.paidAmount < row.totalAmount && <Button variant="primary" onClick={() => open(row, 'payments')}>Record payment</Button>}
                <Button variant="ghost" onClick={() => open(row, 'void')}>Reverse</Button>
              </div>}
            </li>
          })}</ul>}

    {adding && <AddPurchaseModal onClose={() => setAdding(false)} onSaved={() => setAdding(false)} />}
  </PageContainer>
}

function Kpi({ icon, label, value, detail, tone }: { icon: React.ReactNode; label: string; value: string; detail: string; tone: 'blue' | 'green' | 'violet' | 'orange' }) {
  return <div className={`purchase-kpi tone-${tone}`}><span className="purchase-kpi-icon" aria-hidden="true">{icon}</span><div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div></div>
}
