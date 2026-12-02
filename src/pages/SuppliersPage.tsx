import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FilePlus2, Globe2, History, MapPin, Package, Phone, RefreshCw, Search, ShoppingCart, Truck, Users, Wallet } from 'lucide-react'
import { Badge, Button, ConfirmDialog, PageContainer, SelectMenu } from '../components/shared'
import { AddSupplierModal } from '../features/suppliers/components/AddSupplierModal'
import { SupplierDetailsDrawer } from '../features/suppliers/components/SupplierDetailsDrawer'
import { SupplierActionsMenu } from '../features/suppliers/components/SupplierActionsMenu'
import { RegionalPurchaseForm } from '../features/purchases/components/RegionalPurchaseForm'
import { deleteSupplier, useSupplier, useSuppliers } from '../features/suppliers/supplier.api'
import { useAuthStore } from '../features/auth/auth.store'
import { useProducts, useRegions } from '../features/regions/regionalInventory.api'
import { getPakistanBusinessDate, shiftBusinessDate } from '../business/utils/date'
import '../features/sales/sales.css'
import '../features/sales/responsive.css'
import '../features/suppliers/suppliers.css'

const initial = { search: '', region: '', product: '', status: '', from: '', to: '' }
const money = (value: number) => `PKR ${value.toLocaleString('en-PK')}`
export function supplierPeriod(value: string, today = getPakistanBusinessDate()) {
  const first = `${today.slice(0, 7)}-01`
  if (value === 'today') return { from: today, to: today }
  if (value === 'week') return { from: shiftBusinessDate(today, -6), to: today }
  if (value === 'month') return { from: first, to: today }
  if (value === 'lastMonth') { const last = shiftBusinessDate(first, -1); return { from: `${last.slice(0, 7)}-01`, to: last } }
  return { from: '', to: '' }
}
export function SuppliersPage() {
  const role = useAuthStore(state => state.session?.user.role)
  const canManage = role === 'owner' || role === 'admin'
  const [filters, setFilters] = useState(initial), [period, setPeriod] = useState('all')
  const [action, setAction] = useState<{ id: string; mode: 'view' | 'edit' | 'purchases' | 'status' } | null>(null)
  const [adding, setAdding] = useState(false), [notice, setNotice] = useState('')
  const client = useQueryClient(), directory = useSuppliers(filters), lifetime = useSuppliers({})
  const edit = useSupplier(action?.mode === 'edit' || action?.mode === 'status' ? action.id : '')
  const regions = useRegions(), products = useProducts()
  const rows = directory.data?.suppliers ?? [], stats = directory.data?.stats
  function update(field: keyof typeof initial, value: string) { setFilters(current => ({ ...current, [field]: value })) }
  function reset() { setFilters(initial); setPeriod('all') }
  async function refresh() { await Promise.all([client.invalidateQueries({ queryKey: ['suppliers'] }), client.invalidateQueries({ queryKey: ['purchases', 'options'] })]) }
  function saved() { reset(); setAction(null); setAdding(false); setNotice('Supplier saved successfully.'); void refresh() }
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null)
  const [buyingFrom, setBuyingFrom] = useState<{ id: string; name: string } | null>(null)
  const deleteMutation = useMutation({
    mutationFn: deleteSupplier,
    retry: false,
    // Purchases from this supplier are removed too, so refresh every page's data.
    onSuccess: () => client.invalidateQueries(),
  })
  function closeDeleteDialog() { setPendingDelete(null); deleteMutation.reset() }
  function confirmDelete() {
    if (!pendingDelete) return
    const { id, name } = pendingDelete
    deleteMutation.mutate(id, { onSuccess: () => { closeDeleteDialog(); setNotice(`${name} was deleted.`) } })
  }
  function startAction(id: string, mode: 'view' | 'edit' | 'purchases' | 'status') {
    client.removeQueries({ queryKey: ['suppliers', 'detail', id] })
    setAction({ id, mode })
  }
  const allRows = lifetime.data?.suppliers ?? []
  const activeCount = allRows.filter(row => row.status === 'active').length
  const regionName = (id: string) => regions.data?.find(region => region._id === id)?.name ?? id
  const filtered = Boolean(filters.search || filters.region || filters.product || filters.status || filters.from || filters.to)
  return <PageContainer className="sales-page suppliers-page suppliers-v2">
    <div className="page-heading suppliers-v2-heading">
      <div><div className="eyebrow">Supplier network</div><h1>Suppliers</h1><p>The people you buy tea from, what you bought and what you still owe.</p></div>
      <div className="page-actions">
        <Button aria-label="Refresh suppliers" disabled={directory.isFetching || lifetime.isFetching} onClick={() => void refresh()}><RefreshCw size={16} /> Refresh</Button>
        {canManage && <Button variant="primary" onClick={() => { setNotice(''); setAdding(true) }}><FilePlus2 size={16} /> Add Supplier</Button>}
      </div>
    </div>
    {notice && <div className="supplier-toast" role="status">{notice}<button type="button" aria-label="Dismiss confirmation" onClick={() => setNotice('')}>×</button></div>}

    <div className="suppliers-v2-kpis">
      <SupplierKpi icon={<Users size={18} />} tone="blue" label="Suppliers" value={lifetime.data ? String(allRows.length) : '—'} detail={lifetime.data ? `${activeCount} active` : 'Loading…'} />
      <SupplierKpi icon={<Package size={18} />} tone="green" label="Purchased" value={stats ? `${stats.quantityKg.toLocaleString('en-PK')} kg` : '—'} detail={filters.from || filters.to ? 'Selected period' : 'All time'} />
      <SupplierKpi icon={<ShoppingCart size={18} />} tone="violet" label="Purchase value" value={stats ? money(stats.valuePkr) : '—'} detail={filters.from || filters.to ? 'Selected period' : 'All time'} />
      <SupplierKpi icon={<Wallet size={18} />} tone="orange" label="You still owe" value={lifetime.data ? money(lifetime.data.stats.outstandingPkr) : '—'} detail="Unpaid supplier invoices" />
    </div>
    {Boolean(lifetime.data?.stats.unknownPayableCount) && <p className="suppliers-v2-note">{lifetime.data?.stats.unknownPayableCount} older invoices have no payment record and are not counted in "You still owe".</p>}
    {lifetime.isError && <p role="alert" className="suppliers-v2-note">Supplier totals are unavailable. <Button onClick={() => void lifetime.refetch()}>Retry totals</Button></p>}

    <section className="suppliers-v2-toolbar" aria-label="Filter suppliers">
      <label className="suppliers-v2-search"><Search size={16} aria-hidden="true" /><span className="sr-only">Search suppliers</span><input aria-label="Search suppliers" placeholder="Search name, contact or phone" value={filters.search} onChange={event => update('search', event.target.value)} /></label>
      <SelectMenu value={filters.region} onChange={value => update('region', value)} options={[{ value: '', label: 'All regions' }, ...(regions.data ?? []).map(row => ({ value: row._id, label: row.name }))]} ariaLabel="Filter suppliers by region" searchable floating />
      <SelectMenu value={filters.product} onChange={value => update('product', value)} options={[{ value: '', label: 'All products' }, ...(products.data ?? []).map(row => ({ value: row._id, label: row.name }))]} ariaLabel="Filter suppliers by product" searchable floating />
      <label className="suppliers-v2-period"><span className="sr-only">Purchase period</span><select aria-label="Purchase period" value={period} onChange={event => { const value = event.target.value; setPeriod(value); setFilters(current => ({ ...current, ...supplierPeriod(value) })) }}><option value="all">All time</option><option value="today">Today</option><option value="week">Last 7 days</option><option value="month">This month</option><option value="lastMonth">Last month</option><option value="custom">Custom dates</option></select></label>
      {period === 'custom' && <div className="suppliers-v2-dates"><label>From<input type="date" value={filters.from} onChange={event => update('from', event.target.value)} /></label><label>To<input type="date" min={filters.from} value={filters.to} onChange={event => update('to', event.target.value)} /></label></div>}
      <div className="suppliers-v2-chips" role="group" aria-label="Status">
        {([['', 'All'], ['active', 'Active'], ['inactive', 'Inactive']] as const).map(([value, label]) => <button key={value || 'all'} type="button" aria-pressed={filters.status === value} className={filters.status === value ? 'is-active' : ''} onClick={() => update('status', value)}>{label}</button>)}
        {filtered && <button type="button" className="suppliers-v2-clear" onClick={reset}>Clear filters</button>}
      </div>
    </section>
    {(regions.isError || products.isError) && <p role="alert" className="suppliers-v2-note">Filter options unavailable. <Button onClick={() => { void regions.refetch(); void products.refetch() }}>Retry options</Button></p>}

    {directory.isPending && <div className="supplier-skeleton" role="status">Loading suppliers...</div>}
    {directory.isError && <div className="supplier-state" role="alert"><p>{directory.error.message}</p><Button onClick={() => void directory.refetch()}>Retry suppliers</Button></div>}
    {directory.data && !directory.isError && (!rows.length
      ? <div className="supplier-state suppliers-v2-empty"><Truck size={26} aria-hidden="true" /><h3>No suppliers found</h3><p>{filtered ? 'Try clearing the filters.' : 'Add the suppliers you buy tea from.'}</p>{filtered ? <Button onClick={reset}>Clear filters</Button> : canManage && <Button variant="primary" onClick={() => setAdding(true)}><FilePlus2 size={16} /> Add Supplier</Button>}</div>
      : <ul className="suppliers-v2-grid" aria-label="Suppliers">{rows.map(row => {
        const place = [row.city, row.country].filter(Boolean).join(', ')
        return <li key={row._id} className={`suppliers-v2-card ${row.status === 'inactive' ? 'is-inactive' : ''}`}>
          <div className="suppliers-v2-card-head">
            <span className="suppliers-v2-avatar" aria-hidden="true">{row.name.slice(0, 2).toUpperCase()}</span>
            <div className="suppliers-v2-identity">
              <button type="button" className="suppliers-v2-name" onClick={() => startAction(row._id, 'view')}>{row.name}</button>
              <span>{row.phone ? <><Phone size={13} aria-hidden="true" /> {row.phone}</> : row.contactPerson || 'No phone saved'}</span>
            </div>
            <Badge tone={row.status === 'active' ? 'success' : 'warning'}>{row.status === 'active' ? 'Active' : 'Inactive'}</Badge>
            <SupplierActionsMenu status={row.status} canManage={canManage} name={row.name} onAction={mode => mode === 'delete' ? setPendingDelete({ id: row._id, name: row.name }) : mode === 'buy' ? setBuyingFrom({ id: row._id, name: row.name }) : startAction(row._id, mode)} />
          </div>
          <ul className="suppliers-v2-meta">
            {place && <li><Globe2 size={14} aria-hidden="true" />{place}</li>}
            {row.regions.length > 0 && <li><MapPin size={14} aria-hidden="true" />{row.regions.map(regionName).join(', ')}</li>}
          </ul>
          <dl className="suppliers-v2-stats">
            <div><dt>Bought</dt><dd>{row.stats.quantityKg.toLocaleString('en-PK')} kg</dd></div>
            <div><dt>Value</dt><dd>{money(row.stats.valuePkr)}</dd></div>
            <div><dt>Last purchase</dt><dd>{row.stats.lastPurchase ?? 'None yet'}</dd></div>
          </dl>
          <div className="suppliers-v2-card-actions">
            <Button onClick={() => startAction(row._id, 'purchases')}><History size={15} /> History</Button>
            {canManage && row.status === 'active' && <Button variant="primary" onClick={() => setBuyingFrom({ id: row._id, name: row.name })}><ShoppingCart size={15} /> Buy</Button>}
          </div>
        </li>
      })}</ul>)}
    {directory.data && rows.length > 0 && <p className="suppliers-v2-footer">Showing {rows.length} supplier{rows.length === 1 ? '' : 's'} · totals exclude reversed purchases</p>}
    {adding && <AddSupplierModal onClose={() => setAdding(false)} onSave={saved} onViewExisting={id => { setAdding(false); startAction(id, 'view'); void refresh() }} />}
    {action && (action.mode === 'view' || action.mode === 'purchases') && <SupplierDetailsDrawer key={action.id} onViewExisting={id => startAction(id, 'view')} canManage={canManage} id={action.id} from={filters.from} to={filters.to} purchasesOnly={action.mode === 'purchases'} onClose={() => setAction(null)} />}
    {action && (action.mode === 'edit' || action.mode === 'status') && (!edit.data ? <div className="modal-backdrop"><section className="sale-modal supplier-loading" role="dialog" aria-modal="true" aria-label="Load supplier for editing"><p role={edit.isError ? 'alert' : 'status'}>{edit.isError ? edit.error.message : 'Loading current supplier record...'}</p>{edit.isError && <Button onClick={() => void edit.refetch()}>Retry</Button>}<Button onClick={() => setAction(null)}>Close</Button></section></div> : <AddSupplierModal key={`${action.id}-${action.mode}`} supplier={action.mode === 'status' ? { ...edit.data.supplier, status: edit.data.supplier.status === 'active' ? 'inactive' : 'active' } : edit.data.supplier} onClose={() => setAction(null)} onSave={saved} onViewExisting={id => { setAdding(false); startAction(id, 'view'); void refresh() }} />)}
    {buyingFrom && <RegionalPurchaseForm initialSupplierId={buyingFrom.id} onClose={() => setBuyingFrom(null)} onSaved={() => {
      const name = buyingFrom.name
      setBuyingFrom(null)
      setNotice(`Purchase from ${name} saved. It now appears in the supplier's purchase history.`)
      // Supplier totals, purchases, stock and dashboard all change after a purchase.
      void client.invalidateQueries()
    }} />}
    {pendingDelete && <ConfirmDialog
      title="Delete supplier?"
      message={<p>Permanently delete <strong>{pendingDelete.name}</strong> and all purchases recorded from them? They will be removed from the dashboard and reports. Stock already received stays in your regions. This cannot be undone.</p>}
      confirmLabel="Delete Supplier"
      busy={deleteMutation.isPending}
      error={deleteMutation.error?.message}
      onConfirm={confirmDelete}
      onCancel={closeDeleteDialog}
    />}
  </PageContainer>
}




function SupplierKpi({ icon, label, value, detail, tone }: { icon: React.ReactNode; label: string; value: string; detail: string; tone: 'blue' | 'green' | 'violet' | 'orange' }) {
  return <div className={`suppliers-v2-kpi tone-${tone}`}><span className="suppliers-v2-kpi-icon" aria-hidden="true">{icon}</span><div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div></div>
}
