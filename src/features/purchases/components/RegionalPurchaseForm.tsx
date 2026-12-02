import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Banknote, Boxes, CalendarDays, Check, MapPin, PackagePlus, Plus, Truck, X } from 'lucide-react'
import { Button, useCloseOnEscape } from '../../../components/shared'
import { formatPKR } from '../../../business/utils/formatters'
import { getPakistanBusinessDate } from '../../../business/utils/date'
import { useAuthStore } from '../../auth/auth.store'
import { useProducts, useRegions, useRegionalInventory } from '../../regions/regionalInventory.api'
import { purchaseRequest, useInvalidatePurchases, usePurchaseOptions, writePurchase } from '../purchase.api'
import { saveCatalogProduct } from '../../regions/catalogProduct.api'
import { purchaseFormSchema, purchasePreview } from '../purchaseForm'
import type { PurchaseWriteInput } from '../types/purchaseApi'
import { useUnsavedEntryGuard } from '../../../components/shared/useUnsavedEntryGuard'
// The form opens from Purchases and from Suppliers, so it loads its own styles.
import '../../sales/sales.css'
import '../../regions/regions.css'
import '../../customers/customers.css'
import '../purchases.css'

const PLACEHOLDER_ITEM = '000000000000000000000000' // validated shape only; replaced by the created product's id
const normalizeName = (value: string) => value.trim().replace(/\s+/g, ' ')

type NewProduct = { name: string; key: string }

export function RegionalPurchaseForm({ onClose, onSaved, initialSupplierId = '' }: { onClose: () => void; onSaved: () => void; initialSupplierId?: string }) {
  const [form, setForm] = useState({ supplier: initialSupplierId, item: '', productName: '', receivingRegion: '', businessDate: getPakistanBusinessDate(), quantity: '', unitCost: '', tax: '0', shipping: '0', discount: '0', amountPaid: '0', method: 'cash' as 'cash' | 'bank_transfer' | 'cheque', status: 'received' as PurchaseWriteInput['status'], reference: '', notes: '' })
  const [error, setError] = useState('')
  const [review, setReview] = useState<PurchaseWriteInput | null>(null)
  const [supplierName, setSupplierName] = useState('')
  const [addingSupplier, setAddingSupplier] = useState(false)
  const frozen = useRef<PurchaseWriteInput | null>(null)
  const newProductRef = useRef<NewProduct | null>(null)
  const guard = useRef(false)
  const dialog = useRef<HTMLElement>(null)
  const listId = 'purchase-form'
  const regions = useRegions(), stock = useRegionalInventory(form.receivingRegion), suppliers = usePurchaseOptions(), catalog = useProducts()
  const operator = useAuthStore(state => state.session?.user.name)
  const invalidate = useInvalidatePurchases()
  const save = useMutation({
    mutationFn: async (request: PurchaseWriteInput) => {
      // A typed product that is not in the catalog yet is created first (once, even on retry).
      let payload = request
      const pending = newProductRef.current
      if (pending && (!payload.item || payload.item === PLACEHOLDER_ITEM)) {
        const product = await saveCatalogProduct({ name: pending.name, idempotencyKey: pending.key })
        payload = { ...payload, item: product._id }
        frozen.current = payload
        newProductRef.current = null
      }
      return writePurchase('', payload)
    },
    retry: false,
    onSuccess: async () => { await invalidate(); onSaved() },
  })
  const initialValues = useRef(form)
  const confirmLeave = useUnsavedEntryGuard(JSON.stringify(form) !== JSON.stringify(initialValues.current) || Boolean(supplierName), save.isPending, save.isError && Boolean(frozen.current))
  const addSupplier = useMutation({ mutationFn: () => purchaseRequest('/suppliers', { name: supplierName }), retry: false, onSuccess: async () => { setSupplierName(''); setAddingSupplier(false); await suppliers.refetch() } })
  const close = () => { if (!save.isPending && !dialog.current?.querySelector('.select-menu.is-open') && confirmLeave()) onClose() }
  useCloseOnEscape(close)
  // With a single active region there is nothing to choose: preselect it.
  useEffect(() => {
    const active = (regions.data ?? []).filter(region => region.status === 'active')
    if (active.length === 1 && !form.receivingRegion) setForm(current => ({ ...current, receivingRegion: active[0]._id }))
  }, [regions.data, form.receivingRegion])
  useEffect(() => {
    const overflow = document.body.style.overflow, focus = document.activeElement
    document.body.style.overflow = 'hidden'; dialog.current?.querySelector('input')?.focus()
    return () => { document.body.style.overflow = overflow; if (focus instanceof HTMLElement) focus.focus() }
  }, [])

  const products = (catalog.data ?? []).filter(product => product.status === 'active')
  const activeRegions = (regions.data ?? []).filter(region => region.status === 'active')
  const matched = form.item ? products.find(product => product._id === form.item) : products.find(product => normalizeName(product.name).toLowerCase() === normalizeName(form.productName).toLowerCase())
  const itemId = form.item || matched?._id || ''
  const isNewProduct = !itemId && Boolean(normalizeName(form.productName ?? ''))
  const regionStockKg = (stock.data ?? []).find(row => row.regionId === form.receivingRegion && row.itemId === itemId)?.availableKg

  const request = { supplier: form.supplier, item: itemId || (isNewProduct ? PLACEHOLDER_ITEM : ''), receivingRegion: form.receivingRegion, businessDate: form.businessDate, quantityKg: Number(form.quantity), unitCost: Number(form.unitCost), taxAmount: Number(form.tax), shippingAmount: Number(form.shipping), discountAmount: Number(form.discount), status: form.status, reference: form.reference, notes: form.notes }
  const total = purchasePreview(request)
  const subtotal = Number.isFinite(request.quantityKg) && Number.isFinite(request.unitCost) ? Math.round(Math.round(request.quantityKg * 1000) * request.unitCost / 1000) : undefined
  const paid = Number(form.amountPaid) || 0
  function update(field: keyof typeof form, value: string) { setForm(current => ({ ...current, [field]: value })); setError('') }
  function updateProductName(value: string) {
    const match = products.find(product => normalizeName(product.name).toLowerCase() === normalizeName(value).toLowerCase())
    setForm(current => ({ ...current, productName: value, item: match?._id ?? '' }))
    setError('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (guard.current || save.isPending) return
    if (!review && !frozen.current) {
      const result = purchaseFormSchema.safeParse(request)
      const amountPaid = Number(form.amountPaid)
      if (!form.supplier) { setError('Choose the supplier you bought from.'); return }
      if (!request.item) { setError('Type the product name.'); return }
      if (!form.receivingRegion) { setError('Choose the region that receives this stock.'); return }
      if (!result.success || !form.quantity.trim() || !form.unitCost.trim() || total === undefined) { setError('Enter a positive quantity in kg (up to 3 decimals) and whole-rupee prices.'); return }
      if (!Number.isSafeInteger(amountPaid) || amountPaid < 0 || amountPaid > total) { setError('Payment must be a whole amount between 0 and the total.'); return }
      newProductRef.current = isNewProduct ? { name: normalizeName(form.productName), key: crypto.randomUUID() } : null
      const key = crypto.randomUUID()
      setReview({ ...result.data, idempotencyKey: key, ...(amountPaid ? { payment: { amountPkr: amountPaid, method: form.method, businessDate: form.businessDate, idempotencyKey: `${key}:payment` } } : {}) })
      return
    }
    frozen.current ??= review
    if (!frozen.current) return
    guard.current = true
    try { await save.mutateAsync(frozen.current) } catch { /* The same request remains available for retry. */ } finally { guard.current = false }
  }

  const locked = save.isPending || Boolean(review)
  const supplierLabel = (suppliers.data ?? []).find(row => row._id === form.supplier)?.name
  return <div className="customer-modal-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && close()}>
    <section ref={dialog} className="customer-modal customer-add-modal purchase-v2-modal" role="dialog" aria-modal="true" aria-labelledby="regional-purchase-title" aria-busy={save.isPending} onKeyDown={event => {
      if (event.key !== 'Tab') return
      const controls = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled)')
      if (!controls?.length) return
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }}>
      <header className="customer-modal-header"><div><span>Supplier purchase</span><h2 id="regional-purchase-title">{review ? 'Review Purchase' : 'Add Purchase'}</h2></div><button type="button" aria-label="Close purchase form" onClick={close} disabled={save.isPending}><X size={18} /></button></header>
      <form onSubmit={submit} noValidate>
        <fieldset className="purchase-form" disabled={locked}>
          <Section icon={<Truck size={16} />} title="Supplier & date">
            <div className="purchase-field purchase-field-wide"><span>Supplier *</span><select aria-label="Purchase supplier" value={form.supplier} onChange={event => update('supplier', event.target.value)}><option value="">{suppliers.isPending ? 'Loading suppliers…' : 'Select supplier'}</option>{(suppliers.data ?? []).map(row => <option key={row._id} value={row._id}>{row.name}</option>)}</select>
              {suppliers.isError && <small role="alert">Suppliers unavailable. <button type="button" className="purchase-link" onClick={() => void suppliers.refetch()}>Retry</button></small>}
              {!addingSupplier ? <button type="button" className="purchase-link" onClick={() => setAddingSupplier(true)}><Plus size={14} /> New supplier</button>
                : <div className="purchase-inline-add"><input aria-label="New supplier name" placeholder="Supplier name" maxLength={160} value={supplierName} onChange={event => setSupplierName(event.target.value)} /><Button type="button" disabled={!supplierName.trim() || addSupplier.isPending} onClick={() => addSupplier.mutate()}>Add</Button><Button type="button" onClick={() => { setAddingSupplier(false); setSupplierName('') }}>Cancel</Button>{addSupplier.isError && <small role="alert">{addSupplier.error.message}</small>}</div>}
            </div>
            <label className="purchase-field"><span>Purchase date *</span><input type="date" value={form.businessDate} max={getPakistanBusinessDate()} onChange={event => update('businessDate', event.target.value)} /></label>
            <div className="purchase-field purchase-field-wide"><span id={`${listId}-region`}>Receiving region *</span>
              {regions.isPending ? <small className="purchase-hint">Loading regions…</small> : regions.isError ? <small role="alert">Regions unavailable. <button type="button" className="purchase-link" onClick={() => void regions.refetch()}>Retry</button></small>
                : activeRegions.length === 0 ? <small className="purchase-hint">Add a region in Regions first.</small>
                  : <div className="purchase-region-options" role="radiogroup" aria-labelledby={`${listId}-region`}>{activeRegions.map(region => <button key={region._id} type="button" role="radio" aria-checked={form.receivingRegion === region._id} className={form.receivingRegion === region._id ? 'is-active' : ''} onClick={() => update('receivingRegion', region._id)}><MapPin size={14} aria-hidden="true" /><span>{region.name}</span>{form.receivingRegion === region._id && <Check size={14} aria-hidden="true" />}</button>)}</div>}
              <small className="purchase-hint">Stock is added to this region when the purchase is received.</small>
            </div>
          </Section>

          <Section icon={<Boxes size={16} />} title="Product">
            <label className="purchase-field purchase-field-wide"><span>Product name *</span>
              <input list={`${listId}-products`} autoComplete="off" maxLength={160} placeholder="e.g. Herbal Tea, Palandu Tea" value={form.productName ?? matched?.name ?? ''} onChange={event => updateProductName(event.target.value)} />
              <datalist id={`${listId}-products`}>{products.map(product => <option key={product._id} value={product.name} />)}</datalist>
              <small className="purchase-hint">{itemId ? <>Existing product{regionStockKg !== undefined ? ` · ${regionStockKg.toLocaleString('en-PK')} kg in stock here` : ' · new in this region'}</> : isNewProduct ? <><PackagePlus size={13} /> New product. It will be added to your catalog when you save.</> : 'Start typing to see your products.'}</small>
            </label>
          </Section>

          <Section icon={<Banknote size={16} />} title="Quantity & cost">
            <label className="purchase-field"><span>Quantity (kg) *</span><input type="number" inputMode="decimal" min="0.001" step="0.001" placeholder="0" value={form.quantity} onChange={event => update('quantity', event.target.value)} /></label>
            <label className="purchase-field"><span>Price per kg (PKR) *</span><input type="number" inputMode="numeric" min="0" step="1" placeholder="0" value={form.unitCost} onChange={event => update('unitCost', event.target.value)} /></label>
            <div className="purchase-row-3">
              {(['tax', 'shipping', 'discount'] as const).map(field => <label className="purchase-field" key={field}><span>{field === 'tax' ? 'Tax' : field === 'shipping' ? 'Shipping' : 'Discount'} (PKR)</span><input type="number" inputMode="numeric" min="0" step="1" value={form[field]} onChange={event => update(field, event.target.value)} /></label>)}
            </div>
          </Section>

          <Section icon={<CalendarDays size={16} />} title="Receipt & payment">
            <div className="purchase-field purchase-field-wide"><span>Stock received?</span>
              <div className="purchase-segmented" role="radiogroup" aria-label="Receipt status">
                {([['received', 'Received', 'Adds to stock now'], ['pending', 'Not received', 'No stock change yet'], ['in_transit', 'In transit', 'On the way']] as const).map(([value, label, hint]) => <button key={value} type="button" role="radio" aria-checked={form.status === value} className={form.status === value ? 'is-active' : ''} onClick={() => update('status', value)}><strong>{label}</strong><small>{hint}</small></button>)}
              </div>
            </div>
            <label className="purchase-field"><span>Amount paid now (PKR)</span><input type="number" inputMode="numeric" min="0" step="1" value={form.amountPaid} onChange={event => update('amountPaid', event.target.value)} /></label>
            <label className="purchase-field"><span>Payment method</span><select value={form.method} onChange={event => update('method', event.target.value)}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option></select></label>
            <label className="purchase-field"><span>Invoice / reference</span><input maxLength={160} value={form.reference} onChange={event => update('reference', event.target.value)} /></label>
            <label className="purchase-field"><span>Entered by</span><input readOnly value={operator ?? 'Authenticated operator'} /></label>
            <label className="purchase-field purchase-field-wide"><span>Notes</span><textarea rows={2} maxLength={1000} value={form.notes} onChange={event => update('notes', event.target.value)} /></label>
          </Section>
        </fieldset>

        <div className="purchase-summary" aria-live="polite">
          {review && <p className="purchase-review-note">Check the details, then confirm. {supplierLabel ? `Supplier: ${supplierLabel}. ` : ''}{form.status === 'received' ? `${review.quantityKg} kg will be added to stock in the receiving region.` : 'Stock will not change until this purchase is received.'}{isNewProduct || newProductRef.current ? ` "${normalizeName(form.productName)}" will be added to your catalog.` : ''}</p>}
          <dl>
            <div><dt>Subtotal</dt><dd>{subtotal === undefined || !form.quantity || !form.unitCost ? '—' : formatPKR(subtotal)}</dd></div>
            <div><dt>Tax + shipping − discount</dt><dd>{formatPKR((Number(form.tax) || 0) + (Number(form.shipping) || 0) - (Number(form.discount) || 0))}</dd></div>
            <div className="purchase-total"><dt>Total</dt><dd>{total === undefined || !form.quantity || !form.unitCost ? '—' : formatPKR(total)}</dd></div>
            <div><dt>Paid / Due</dt><dd>{formatPKR(paid)} / {total === undefined ? '—' : formatPKR(Math.max(0, total - paid))}</dd></div>
          </dl>
          {error && <p className="customer-form-error" role="alert">{error}</p>}
          {save.isError && <p className="customer-form-error" role="alert">{save.error.message} Your details are kept; press confirm to try again.</p>}
        </div>
        <footer className="customer-modal-footer">
          <Button type="button" onClick={close} disabled={save.isPending}>Cancel</Button>
          {review && !frozen.current && <Button type="button" onClick={() => { setReview(null); newProductRef.current = null }}>Back to edit</Button>}
          <Button type="submit" variant="primary" loading={save.isPending} disabled={save.isPending}>{save.isPending ? 'Saving…' : review || frozen.current ? 'Confirm & save purchase' : 'Review purchase'}</Button>
        </footer>
      </form>
    </section>
  </div>
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return <section className="purchase-section"><h3><span aria-hidden="true">{icon}</span>{title}</h3><div className="purchase-grid">{children}</div></section>
}
