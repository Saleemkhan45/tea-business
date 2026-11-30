import { useId, useMemo, useRef, useState } from 'react'
import { BellRing, Check, PackagePlus, Plus, Search, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '../../../components/shared'
import { saveCatalogProduct } from '../../regions/catalogProduct.api'
import type { NotificationSettings } from '../types'

type Threshold = NotificationSettings['lowStockThresholds'][number]
type Product = NonNullable<NotificationSettings['lowStockProducts']>[number]

type Props = {
  thresholds: Threshold[]
  products: Product[]
  onChange: (next: Threshold[]) => void
  onProductCreated: (product: Product, threshold: number) => void
}

const TEA_TYPES = ['Green Tea', 'Black Tea', 'Jasmine Tea', 'Herbal Blend', 'Other'] as const
const kg = (value: number) => `${value.toLocaleString('en-PK', { maximumFractionDigits: 3 })} kg`
const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase()

export function LowStockAlertsEditor({ thresholds, products, onChange, onProductCreated }: Props) {
  const listId = useId()
  const client = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Product | null>(null)
  const [threshold, setThreshold] = useState('')
  const [teaType, setTeaType] = useState<(typeof TEA_TYPES)[number]>('Green Tea')
  const [price, setPrice] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  const withAlert = useMemo(() => new Set(thresholds.map(row => row.itemId)), [thresholds])
  const matches = useMemo(() => {
    const term = normalize(query)
    // Products that still need an alert come first; every match is listed (the menu scrolls).
    return products
      .filter(product => !term || normalize(product.itemName).includes(term))
      .sort((a, b) => Number(withAlert.has(a.itemId)) - Number(withAlert.has(b.itemId)) || a.itemName.localeCompare(b.itemName))
  }, [products, query, withAlert])
  const exact = products.find(product => normalize(product.itemName) === normalize(query))
  const isNew = Boolean(query.trim()) && !exact && !selected
  const canCreate = isNew && query.trim().length <= 160

  function choose(product: Product) {
    if (withAlert.has(product.itemId)) { setError(`${product.itemName} already has an alert. Change its level in the list below.`); return }
    setSelected(product)
    setQuery(product.itemName)
    setOpen(false)
    setError('')
  }

  function reset() {
    setQuery(''); setSelected(null); setThreshold(''); setPrice(''); setTeaType('Green Tea'); setError('')
  }

  async function addAlert() {
    const level = Number(threshold)
    if (threshold.trim() === '' || !Number.isFinite(level) || level < 0) { setError('Enter the stock level in kg that should trigger the alert.'); return }
    const product = selected ?? exact
    if (product) {
      if (withAlert.has(product.itemId)) { setError(`${product.itemName} already has an alert.`); return }
      onChange([...thresholds, { itemId: product.itemId, itemName: product.itemName, stockKg: product.stockKg, threshold: level }]
        .sort((a, b) => a.itemName.localeCompare(b.itemName)))
      reset()
      return
    }
    if (!query.trim()) { setError('Type a product name.'); inputRef.current?.focus(); return }
    const sellingPrice = price.trim() === '' ? undefined : Number(price)
    if (teaType === 'Other' && !(sellingPrice && Number.isSafeInteger(sellingPrice) && sellingPrice > 0)) { setError('Enter a whole-rupee selling price for a custom product.'); return }
    if (sellingPrice !== undefined && (!Number.isSafeInteger(sellingPrice) || sellingPrice < 0)) { setError('Selling price must be a whole PKR amount.'); return }
    setCreating(true)
    setError('')
    try {
      const created = await saveCatalogProduct({
        name: query.trim().replace(/\s+/g, ' '),
        teaType,
        lowStockThreshold: level,
        ...(sellingPrice !== undefined ? { sellingPrice } : {}),
        idempotencyKey: crypto.randomUUID(),
      })
      onProductCreated({ itemId: created._id, itemName: created.name, teaType: created.teaType, stockKg: 0 }, level)
      void client.invalidateQueries({ queryKey: ['regional', 'products'] })
      reset()
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'The product could not be created.')
    } finally {
      setCreating(false)
    }
  }

  function updateThreshold(itemId: string, value: string) {
    onChange(thresholds.map(row => row.itemId === itemId ? { ...row, threshold: Math.max(Number(value) || 0, 0) } : row))
  }

  return <section className="low-stock-editor" aria-labelledby={`${listId}-title`}>
    <header className="low-stock-header">
      <span className="low-stock-header-icon"><BellRing size={16} aria-hidden="true" /></span>
      <div>
        <h3 id={`${listId}-title`}>Low-stock alerts</h3>
        <p>Get a notification when a product's total stock across all regions falls to the level you set.</p>
      </div>
    </header>

    <div className="low-stock-add">
      <div className="low-stock-field low-stock-field-product">
        <label htmlFor={`${listId}-product`}>Product</label>
        <div className="low-stock-combobox">
          <Search size={15} aria-hidden="true" />
          <input
            ref={inputRef}
            id={`${listId}-product`}
            role="combobox"
            aria-expanded={open}
            aria-controls={`${listId}-options`}
            aria-autocomplete="list"
            autoComplete="off"
            placeholder="Search or type a new product, e.g. Indian Green Tea"
            value={query}
            maxLength={160}
            disabled={creating}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 120)}
            onChange={event => { setQuery(event.target.value); setSelected(null); setOpen(true); setError('') }}
            onKeyDown={event => {
              if (event.key === 'Escape') setOpen(false)
              if (event.key === 'Enter') { event.preventDefault(); if (open && matches.length === 1 && !isNew) choose(matches[0]); else void addAlert() }
            }}
          />
          {open && (matches.length > 0 || canCreate) && <ul className="low-stock-options" id={`${listId}-options`} role="listbox">
            {matches.map(product => {
              const taken = withAlert.has(product.itemId)
              return <li key={product.itemId} role="option" aria-selected={selected?.itemId === product.itemId} aria-disabled={taken}
                className={taken ? 'is-taken' : ''} onMouseDown={event => { event.preventDefault(); choose(product) }}>
                <span><strong>{product.itemName}</strong><small>{product.teaType} · {kg(product.stockKg)} in stock</small></span>
                {taken ? <em><Check size={13} aria-hidden="true" /> Has alert</em> : null}
              </li>
            })}
            {canCreate && <li role="option" aria-selected={false} className="low-stock-create" onMouseDown={event => { event.preventDefault(); setOpen(false) }}>
              <Plus size={15} aria-hidden="true" /><span><strong>Create “{query.trim()}”</strong><small>New product, starts with 0 kg stock</small></span>
            </li>}
          </ul>}
        </div>
      </div>

      {isNew && <>
        <div className="low-stock-field">
          <label htmlFor={`${listId}-type`}>Tea type</label>
          <select id={`${listId}-type`} value={teaType} disabled={creating} onChange={event => setTeaType(event.target.value as (typeof TEA_TYPES)[number])}>
            {TEA_TYPES.map(type => <option key={type}>{type}</option>)}
          </select>
        </div>
        <div className="low-stock-field">
          <label htmlFor={`${listId}-price`}>Price (PKR/kg){teaType !== 'Other' && <small> optional</small>}</label>
          <input id={`${listId}-price`} type="number" inputMode="numeric" min="0" step="1" placeholder="e.g. 1800" value={price} disabled={creating} onChange={event => { setPrice(event.target.value); setError('') }} />
        </div>
      </>}

      <div className="low-stock-field low-stock-field-level">
        <label htmlFor={`${listId}-level`}>Alert at</label>
        <div className="low-stock-unit"><input id={`${listId}-level`} type="number" inputMode="decimal" min="0" step="0.001" placeholder="20" value={threshold} disabled={creating}
          onChange={event => { setThreshold(event.target.value); setError('') }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void addAlert() } }} /><span>kg</span></div>
      </div>

      <Button type="button" variant="primary" className="low-stock-add-button" loading={creating} disabled={creating} onClick={() => void addAlert()}>
        {isNew ? <><PackagePlus size={15} aria-hidden="true" /> Create product &amp; add alert</> : <><Plus size={15} aria-hidden="true" /> Add alert</>}
      </Button>
    </div>
    {isNew && !error && <p className="low-stock-hint">“{query.trim()}” isn't in your catalog yet. It will be created as a new product and added here.</p>}
    {error && <p className="low-stock-error" role="alert">{error}</p>}

    {!thresholds.length
      ? <p className="low-stock-empty">No low-stock alerts yet. Search for a product above to add one.</p>
      : <ul className="low-stock-list" aria-label="Products with low-stock alerts">
        {thresholds.map(row => {
          const low = row.stockKg <= row.threshold
          return <li key={row.itemId} className={low ? 'is-low' : ''}>
            <div className="low-stock-name">
              <strong>{row.itemName}</strong>
              <small>{kg(row.stockKg)} in stock</small>
            </div>
            <span className={`low-stock-badge ${low ? 'is-low' : 'is-ok'}`}>{low ? 'Low now' : 'OK'}</span>
            <div className="low-stock-unit low-stock-row-level">
              <input type="number" inputMode="decimal" min="0" step="0.001" value={row.threshold} onChange={event => updateThreshold(row.itemId, event.target.value)} aria-label={`Alert level for ${row.itemName}, in kg`} /><span>kg</span>
            </div>
            <button type="button" className="low-stock-remove" onClick={() => onChange(thresholds.filter(item => item.itemId !== row.itemId))} aria-label={`Remove low-stock alert for ${row.itemName}`} title="Remove alert"><Trash2 size={16} aria-hidden="true" /></button>
          </li>
        })}
      </ul>}
  </section>
}
