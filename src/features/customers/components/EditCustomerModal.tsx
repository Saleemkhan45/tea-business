import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Save, X } from 'lucide-react'
import { Button, SelectMenu, useCloseOnEscape } from '../../../components/shared'
import {
  CustomerLedgerApiError,
  getCustomerLedgerErrorMessage,
  useUpdateCustomer,
  type CustomerDirectoryItem,
  type CustomerDirectoryStatus,
} from '../../customer-ledger'
import { useRegions } from '../../regions/regionalInventory.api'
import { CustomerFields } from './CustomerFields'
import { validateCustomerDraft, type CustomerDraft, type CustomerDraftErrors } from '../customerForm'

type Props = {
  customer: CustomerDirectoryItem
  onClose: () => void
  onSaved: (customerName: string) => void
}

const STATUS_OPTIONS: Array<{ value: CustomerDirectoryStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

const DRAFT_FIELDS = ['name', 'phone', 'city', 'region', 'address', 'notes'] as const

export function EditCustomerModal({ customer, onClose, onSaved }: Props) {
  const [draft, setDraft] = useState<CustomerDraft>({
    name: customer.name,
    phone: customer.phone ?? '',
    city: customer.city ?? '',
    region: customer.region ?? '',
    address: customer.address ?? '',
    notes: customer.notes ?? '',
  })
  const [status, setStatus] = useState<CustomerDirectoryStatus>(customer.status)
  const [errors, setErrors] = useState<CustomerDraftErrors>({})
  const [requestError, setRequestError] = useState('')
  const updateCustomer = useUpdateCustomer()
  const regions = useRegions()
  const dialogRef = useRef<HTMLElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const isSaving = updateCustomer.isPending

  useCloseOnEscape(() => { if (!dialogRef.current?.querySelector('.select-menu.is-open')) onClose() }, !isSaving)
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.style.overflow = 'hidden'
    nameInputRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  function update(field: keyof CustomerDraft, value: string) {
    setDraft(current => ({ ...current, [field]: value }))
    setErrors(current => ({ ...current, [field]: undefined }))
    setRequestError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) return
    const nextErrors = validateCustomerDraft(draft)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setRequestError('')
    try {
      const result = await updateCustomer.mutateAsync({
        customerId: customer.id,
        input: {
          name: draft.name.trim(),
          phone: draft.phone.trim(),
          city: draft.city.trim(),
          region: draft.region.trim(),
          address: draft.address.trim(),
          notes: draft.notes.trim(),
          status,
        },
      })
      onSaved(result.customer.name)
    } catch (error) {
      if (error instanceof CustomerLedgerApiError && error.issues?.length) {
        const fieldErrors: CustomerDraftErrors = {}
        for (const issue of error.issues) {
          const field = issue.path.split('.').at(-1)
          if (DRAFT_FIELDS.includes(field as typeof DRAFT_FIELDS[number])) fieldErrors[field as keyof CustomerDraft] = issue.message
        }
        setErrors(fieldErrors)
      }
      setRequestError(getCustomerLedgerErrorMessage(error))
    }
  }

  return <div className="customer-modal-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && !isSaving && onClose()}>
    <section ref={dialogRef} className="customer-modal customer-add-modal customer-edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-customer-title" aria-busy={isSaving}>
      <header className="customer-modal-header"><div><span>Customer directory</span><h2 id="edit-customer-title">Edit Customer</h2></div><button type="button" onClick={onClose} disabled={isSaving} aria-label="Close edit customer modal"><X size={18} /></button></header>
      <form onSubmit={submit} noValidate>
        <fieldset className="customer-onboarding-fields" disabled={isSaving}>
          <div className="customer-modal-fields">
            <CustomerFields regionOptions={regions.data} draft={draft} errors={errors} idPrefix="edit-customer" disabled={isSaving} nameInputRef={nameInputRef} onChange={update} />
            <div className="customer-modal-select"><span>Status</span><SelectMenu value={status} options={STATUS_OPTIONS} onChange={value => { setStatus(value); setRequestError('') }} ariaLabel="Customer status" /></div>
          </div>
          <p className="customer-edit-hint">Khata balance is not changed here. Use the customer ledger to record payments or adjustments.</p>
        </fieldset>
        {requestError && <p className="customer-form-error" role="alert">{requestError}</p>}
        <footer className="customer-modal-footer">
          <Button type="button" onClick={onClose} disabled={isSaving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={isSaving} disabled={isSaving}><Save size={16} /> {isSaving ? 'Saving...' : 'Save Changes'}</Button>
        </footer>
      </form>
    </section>
  </div>
}
