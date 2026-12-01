import { useMemo, useState } from 'react'
import { Boxes, RefreshCw, Search } from 'lucide-react'
import { Badge, Button, PageContainer, Panel, StateBlock, SummaryCard, Table, TableBody, TableHead } from '../components/shared'
import { formatPKR } from '../business/utils/formatters'
import { filterRegionalInventory, useProducts, useRegionalInventory, useRegions } from '../features/regions/regionalInventory.api'
import { RegionSelector } from '../features/regions/components/RegionSelector'
import '../features/sales/sales.css'
import '../features/sales/responsive.css'
import '../features/inventory/inventory.css'

export function InventoryPage({ initialView = 'product' }: { initialView?: 'product' | 'region' } = {}) {
  const inventory = useRegionalInventory()
  const regions = useRegions()
  const catalog = useProducts()
  const [view, setView] = useState<'product' | 'region'>(initialView)
  const [search, setSearch] = useState('')
  const [region, setRegion] = useState('')
  const [status, setStatus] = useState('')
  const rows = useMemo(() => filterRegionalInventory(inventory.data ?? [], search, region, status), [inventory.data, search, region, status])
  const available = rows.filter(row => row.status === 'available')
  // Real stock per product: every active catalog product, summed across all regions.
  const productRows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (catalog.data ?? []).filter(product => product.status === 'active').map(product => {
      const balances = (inventory.data ?? []).filter(row => row.itemId === product._id && (!region || row.regionId === region))
      const totalKg = balances.reduce((sum, row) => sum + Math.round(row.availableKg * 1000), 0) / 1000
      const threshold = product.lowStockThreshold ?? null
      const state = totalKg <= 0 ? 'out' : threshold !== null && totalKg <= threshold ? 'low' : 'in'
      return { id: product._id, name: product.name, teaType: product.teaType, price: product.sellingPrice ?? null, totalKg, threshold, state, balances: balances.filter(row => row.availableKg > 0) }
    })
      .filter(row => !term || row.name.toLowerCase().includes(term))
      .filter(row => !status || (status === 'available' ? row.state !== 'out' : status === 'out_of_stock' ? row.state === 'out' : false))
      .sort((a, b) => b.totalKg - a.totalKg || a.name.localeCompare(b.name))
  }, [catalog.data, inventory.data, search, region, status])
  const totalStockKg = productRows.reduce((sum, row) => sum + Math.round(row.totalKg * 1000), 0) / 1000
  const totalGrams = available.reduce((sum, row) => sum + Math.round(row.availableKg * 1000), 0)
  return <PageContainer className="sales-page inventory-page">
    <div className="page-heading sales-page-heading">
      <div>
        <div className="eyebrow">
          <span className="pulse" /> Stock control</div>
        <h1>Inventory</h1>
        <p>Independent stock balances for each region and tea product.</p>
      </div>
      <div className="page-actions">
        <a className="text-link" href="/regions">Manage region stock</a>
        <Button aria-label="Refresh inventory" disabled={inventory.isFetching} onClick={() => { void inventory.refetch(); void regions.refetch() }}>
          <RefreshCw size={17} /> Refresh</Button>
      </div>
    </div>
    <div className="summary-grid">
      <SummaryCard title="Total Stock" value={`${(view === 'product' ? totalStockKg : totalGrams / 1000).toLocaleString('en-PK')} kg`} detail={region ? 'In the selected region' : 'All products, all regions'} tone="blue" />
      <SummaryCard title="Products In Stock" value={String(productRows.filter(row => row.state !== 'out').length)} detail={`${productRows.filter(row => row.state === 'low').length} running low`} tone="green" />
      <SummaryCard title="Out of Stock" value={String(productRows.filter(row => row.state === 'out').length)} detail="Buy more in Purchases" tone="orange" />
    </div>
    <Panel className="sales-table-panel inventory-table-panel">
      <div className="sales-panel-heading">
        <div>
          <h2>{view === 'product' ? 'Stock by Product' : 'Stock by Region'}</h2>
          <p>{view === 'product' ? 'Every product with its total stock across regions. Updated by received purchases and sales.' : 'Each product balance in each region.'}</p>
        </div>
        <div className="inventory-view-toggle" role="tablist" aria-label="Inventory view">
          <button type="button" role="tab" aria-selected={view === 'product'} className={view === 'product' ? 'is-active' : ''} onClick={() => setView('product')}>By product</button>
          <button type="button" role="tab" aria-selected={view === 'region'} className={view === 'region' ? 'is-active' : ''} onClick={() => setView('region')}>By region</button>
        </div>
      </div>
      <div className="sales-filter-bar inventory-filter-bar">
        <label className="search-input">
          <Search size={16} />
          <input aria-label="Search inventory" placeholder="Search product name" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <RegionSelector label="Inventory Region" regions={regions} value={region} onChange={setRegion} required={false} floating placeholder="All Regions" description="" />
        <select aria-label="Filter inventory by availability" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">All availability</option>
          <option value="available">Available</option>
          <option value="out_of_stock">Out of stock</option>
          {view === 'region' && <option value="inactive">Inactive</option>}
        </select>
        <Button onClick={() => { setSearch(''); setRegion(''); setStatus('') }}>Reset filters</Button>
      </div>
      {view === 'product' && (inventory.isPending || catalog.isPending ? <StateBlock variant="loading" title="Loading stock" message="Fetching every product's stock." /> : inventory.isError || catalog.isError ? <StateBlock variant="error" title="Stock unavailable" message={(inventory.error ?? catalog.error)?.message ?? 'Try again.'} action={<Button onClick={() => { void inventory.refetch(); void catalog.refetch() }}>Retry</Button>} /> : <>
        <Table className="inventory-product-table">
          <TableHead>
            <tr>
              <th>Product</th>
              <th>Total Stock</th>
              <th>Where</th>
              <th>Low-stock level</th>
              <th>Selling Price</th>
              <th>Status</th>
            </tr>
          </TableHead>
          <TableBody>{productRows.map(row => <tr key={row.id}>
            <td><strong>{row.name}</strong><small className="regional-cell-detail">{row.teaType}</small></td>
            <td><strong className="inventory-total">{row.totalKg.toLocaleString('en-PK')} kg</strong></td>
            <td>{row.balances.length ? row.balances.map(balance => <span className="inventory-region-chip" key={balance.id}>{balance.regionName}: {balance.availableKg.toLocaleString('en-PK')} kg</span>) : <span className="inventory-muted">No stock yet</span>}</td>
            <td>{row.threshold === null ? '-' : `${row.threshold.toLocaleString('en-PK')} kg`}</td>
            <td>{row.price === null ? 'Not set' : formatPKR(row.price)}</td>
            <td><Badge tone={row.state === 'in' ? 'success' : row.state === 'low' ? 'warning' : 'danger'}>{row.state === 'in' ? 'In stock' : row.state === 'low' ? 'Low stock' : 'Out of stock'}</Badge></td>
          </tr>)}</TableBody>
        </Table>{productRows.length === 0 && <StateBlock title="No products found" message="Add products by recording a purchase, or adjust your filters." icon={<Boxes size={21} />} />}</>)}
      {view === 'region' && (inventory.isPending ? <StateBlock variant="loading" title="Loading regional inventory" message="Fetching stock balances." /> : inventory.isError ? <StateBlock variant="error" title="Inventory unavailable" message={inventory.error.message} action={<Button onClick={() => void inventory.refetch()}>Retry</Button>} /> : <>
        <Table>
          <TableHead>
            <tr>
              <th>Product Name</th>
              <th>Tea Type</th>
              <th>Region</th>
              <th>Available Stock (kg)</th>
              <th>Selling Price</th>
              <th>Stock Status</th>
              <th>Last Updated</th>
            </tr>
          </TableHead>
          <TableBody>{rows.map(row => <tr key={row.id}>
            <td>
              <strong>{row.name}</strong>
            </td>
            <td>{row.teaType}</td>
            <td>
              <a href={`/regions?region=${row.regionId}`}>{row.regionName}</a>
            </td>
            <td>{row.availableKg.toLocaleString('en-PK')} kg</td>
            <td>{row.sellingPrice === null ? 'Not configured' : formatPKR(row.sellingPrice)}</td>
            <td>
              <Badge tone={row.status === 'available' && !(row.lowStockThreshold != null && row.availableKg <= row.lowStockThreshold) ? 'success' : 'warning'}>{row.status === 'available' && row.lowStockThreshold != null && row.availableKg <= row.lowStockThreshold ? 'Low stock' : row.status.replaceAll('_', ' ')}</Badge>
            </td>
            <td>{new Date(row.updatedAt).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })}</td>
          </tr>)}</TableBody>
        </Table>{rows.length === 0 && <StateBlock title="No regional inventory found" message="Assign a catalog product to a region and record genuine stock in Regions, or adjust your filters." icon={<Boxes size={21} />} />}</>)}
      {regions.isError && <p role="alert">Region filters unavailable. <Button onClick={() => void regions.refetch()}>Retry regions</Button>
      </p>}
    </Panel>
  </PageContainer>
}
