import { useState } from 'react'
import { Button } from '../../../components/shared'
import { ROUTES } from '../../../constants/routes'
import { formatPKR } from '../../../business/utils/formatters'
import type { useSaleEntryOptions } from '../useSales'
import type { SaleStockItem } from '../types/salesApi'
import './regionalSaleSelectors.css'

type InventoryQuery = Pick<ReturnType<typeof useSaleEntryOptions>, 'data' | 'isPending' | 'isError' | 'isFetching' | 'refetch'>

export { RegionSelector as SellingRegionSelector } from '../../regions/components/RegionSelector'

export function regionalSaleItems(items: SaleStockItem[], region: string, legacy = false) {
  return legacy ? items : region ? items.filter(item => item.regionId === region) : []
}

export function RegionalProductSelector({ region, value, onChange, catalog, legacy = false, error }: {
  region: string
  value: string
  onChange: (item: SaleStockItem | undefined) => void
  catalog: InventoryQuery
  legacy?: boolean
  error?: string
}) {
  const items = regionalSaleItems(catalog.data?.items ?? [], region, legacy)
  const enabled = Boolean(region || legacy)
  const hasStock = items.some(item => item.availableKg > 0)
  return <div className="regional-sale-field">
    <span>Product name <b aria-hidden="true">*</b></span>
    <ProductNameInput key={`${region}:${legacy}`} items={items} value={value} onChange={onChange} disabled={!enabled || catalog.isPending || catalog.isError || items.length === 0} />
    {!enabled ? <small role="status">Select a selling region to view its inventory.</small> : catalog.isPending ? <small role="status">Loading regional inventory...</small> : catalog.isError ? <div role="alert">Unable to load inventory. <Button type="button" onClick={() => void catalog.refetch()}>Retry inventory</Button></div> : <>
      {items.length === 0 ? <small role="status">No active regional products are assigned here. <a href={`${ROUTES.regions}?region=${region}`}>Manage regional inventory</a></small> : !hasStock ? <small role="status">All active products in this region are out of stock. <a href={`${ROUTES.regions}?region=${region}`}>Manage regional inventory</a></small> : null}
      <Button type="button" variant="ghost" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>Refresh inventory</Button>
    </>}
    {error && <small className="field-error" role="alert">{error}</small>}
  </div>
}

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
const stockLabel = (item: SaleStockItem) => `${item.availableKg.toLocaleString('en-PK')} kg in stock · ${item.sellingPrice === null ? 'price not set' : `${formatPKR(item.sellingPrice)}/kg`}`

// Type the product name; suggestions come from this region's stock. Only products with stock can be sold.
export function ProductNameInput({ items, value, onChange, disabled }: { items: SaleStockItem[]; value: string; onChange: (item: SaleStockItem | undefined) => void; disabled?: boolean }) {
  const selected = items.find(item => item.id === value)
  const [text, setText] = useState(selected?.name ?? '')
  const typed = normalize(text)
  const match = typed ? items.find(item => normalize(item.name) === typed) : undefined
  const listId = 'sale-product-names'
  function change(next: string) {
    setText(next)
    const found = items.find(item => normalize(item.name) === normalize(next))
    onChange(found && found.availableKg > 0 ? found : undefined)
  }
  return <div className="sale-product-name">
    <input list={listId} aria-label="Product name" autoComplete="off" maxLength={160} placeholder="Type the product name" value={text} disabled={disabled} onChange={event => change(event.target.value)} />
    <datalist id={listId}>{items.filter(item => item.availableKg > 0).map(item => <option key={item.id} value={item.name}>{stockLabel(item)}</option>)}</datalist>
    {match && match.availableKg > 0 && <small className="sale-product-hint is-ok" role="status">{stockLabel(match)}</small>}
    {match && match.availableKg <= 0 && <small className="field-error" role="alert">{match.name} is out of stock in this region. Record a purchase first.</small>}
    {!match && typed && <small className="field-error" role="alert">No product named "{text.trim()}" in stock in this region. Check the spelling, or record a purchase first.</small>}
  </div>
}
