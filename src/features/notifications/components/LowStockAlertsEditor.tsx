import { useState } from 'react'
import { BellRing, PackagePlus, Trash2 } from 'lucide-react'
import { Button, SelectMenu } from '../../../components/shared'
import type { NotificationSettings } from '../types'

type Threshold = NotificationSettings['lowStockThresholds'][number]
type Product = NonNullable<NotificationSettings['lowStockProducts']>[number]

type Props = {
  thresholds: Threshold[]
  products: Product[]
  onChange: (next: Threshold[]) => void
}

const kg = (value: number) => `${value.toLocaleString('en-PK', { maximumFractionDigits: 3 })} kg`

export function LowStockAlertsEditor({ thresholds, products, onChange }: Props) {
  const available = products.filter(product => !thresholds.some(row => row.itemId === product.itemId))
  const [productId, setProductId] = useState('')
  const [threshold, setThreshold] = useState('')
  const [error, setError] = useState('')

  function addAlert() {
    const product = available.find(row => row.itemId === productId)
    const value = Number(threshold)
    if (!product) { setError('Choose a product.'); return }
    if (threshold.trim() === '' || !Number.isFinite(value) || value < 0) { setError('Enter the stock level (kg) that should trigger the alert.'); return }
    onChange([...thresholds, { itemId: product.itemId, itemName: product.itemName, stockKg: product.stockKg, threshold: value }]
      .sort((a, b) => a.itemName.localeCompare(b.itemName)))
    setProductId('')
    setThreshold('')
    setError('')
  }

  function updateThreshold(itemId: string, value: string) {
    onChange(thresholds.map(row => row.itemId === itemId ? { ...row, threshold: Math.max(Number(value) || 0, 0) } : row))
  }

  return <div className="notification-thresholds low-stock-editor">
    <div className="notification-thresholds-heading">
      <BellRing size={15} aria-hidden="true" />
      <span><strong>Low-stock alerts</strong><small>Get a notification when a product's total stock (all regions) falls to this level or below.</small></span>
    </div>

    <div className="low-stock-add" role="group" aria-label="Add a low-stock alert">
      <div className="low-stock-add-product">
        <span>Product</span>
        <SelectMenu
          value={productId}
          onChange={value => { setProductId(value); setError('') }}
          options={[{ value: '', label: available.length ? 'Choose a product…' : 'All products already have an alert' }, ...available.map(product => ({ value: product.itemId, label: `${product.itemName} · ${kg(product.stockKg)} in stock` }))]}
          ariaLabel="Product for new low-stock alert"
          searchable
          floating
          disabled={!available.length}
        />
      </div>
      <label className="low-stock-add-threshold">Alert at (kg)
        <input type="number" inputMode="decimal" min="0" step="0.001" placeholder="e.g. 20" value={threshold} disabled={!available.length} onChange={event => { setThreshold(event.target.value); setError('') }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addAlert() } }} />
      </label>
      <Button type="button" onClick={addAlert} disabled={!available.length}><PackagePlus size={15} aria-hidden="true" /> Add alert</Button>
    </div>
    {error && <p className="low-stock-error" role="alert">{error}</p>}

    {!thresholds.length
      ? <p className="low-stock-empty">No low-stock alerts yet. Choose a product above to add one.</p>
      : <ul className="low-stock-list">
        {thresholds.map(row => {
          const low = row.stockKg <= row.threshold
          return <li key={row.itemId} className={low ? 'is-low' : ''}>
            <span className="low-stock-name"><strong>{row.itemName}</strong><small>{kg(row.stockKg)} in stock{low && <b> · Low now</b>}</small></span>
            <label className="low-stock-threshold"><span>Alert at (kg)</span>
              <input type="number" inputMode="decimal" min="0" step="0.001" value={row.threshold} onChange={event => updateThreshold(row.itemId, event.target.value)} aria-label={`Low-stock alert level for ${row.itemName} in kg`} />
            </label>
            <button type="button" className="text-button-danger" onClick={() => onChange(thresholds.filter(item => item.itemId !== row.itemId))} aria-label={`Remove low-stock alert for ${row.itemName}`}><Trash2 size={14} aria-hidden="true" /> Remove</button>
          </li>
        })}
      </ul>}
  </div>
}
