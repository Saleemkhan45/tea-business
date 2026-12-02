import { ArrowLeft, Bell, Check, CheckCheck, Clock, CircleAlert, ExternalLink, HandCoins, KeyRound, Mail, MessageCircle, PackagePlus, PackageX, Receipt, RefreshCw, ShoppingCart, TrendingUp, Truck } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications, useUnreadCount } from '../hooks/useNotifications'
import { useNotificationSocket } from '../context/NotificationSocketContext'
import type { AppNotification, NotificationType } from '../types'

type NotificationTab = 'all' | 'unread'

const TYPE_LABELS: Record<NotificationType, string> = {
  SALE_ADDED: 'Sale',
  SUPPLIER_ADDED: 'Supplier',
  KHATA_RECEIVED: 'Khata received',
  PASSWORD_CHANGED: 'Security',
  EMAIL_CHANGED: 'Security',
  KHATA_COLLECTION: 'Khata collection',
  LOW_STOCK: 'Stock',
  PURCHASE_ADDED: 'Purchase',
  SALES_UP: 'Sales',
  NO_PAYMENT_TODAY: 'Payment',
}

function formatRelativeTime(value: string) {
  const elapsedSeconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000))
  if (elapsedSeconds < 60) return 'just now'
  const elapsedMinutes = Math.round(elapsedSeconds / 60)
  if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`
  const elapsedHours = Math.round(elapsedMinutes / 60)
  if (elapsedHours < 24) return `${elapsedHours} hr ago`
  const elapsedDays = Math.round(elapsedHours / 24)
  return `${elapsedDays} day${elapsedDays === 1 ? '' : 's'} ago`
}

function getBucket(value: string) {
  const date = new Date(value)
  const startToday = new Date()
  startToday.setHours(0, 0, 0, 0)
  const startYesterday = new Date(startToday)
  startYesterday.setDate(startYesterday.getDate() - 1)
  if (date >= startToday) return 'Today'
  if (date >= startYesterday) return 'Yesterday'
  return 'Earlier'
}

function groupNotifications(notifications: AppNotification[]) {
  return notifications.reduce<Record<string, AppNotification[]>>((groups, notification) => {
    const bucket = getBucket(notification.createdAt)
    return { ...groups, [bucket]: [...(groups[bucket] ?? []), notification] }
  }, {})
}

function getIcon(type: NotificationType) {
  if (type === 'SALE_ADDED') return <Receipt size={16} />
  if (type === 'SUPPLIER_ADDED') return <Truck size={16} />
  if (type === 'KHATA_RECEIVED') return <HandCoins size={16} />
  if (type === 'PASSWORD_CHANGED') return <KeyRound size={16} />
  if (type === 'EMAIL_CHANGED') return <Mail size={16} />
  if (type === 'LOW_STOCK') return <PackageX size={16} />
  if (type === 'PURCHASE_ADDED') return <ShoppingCart size={16} />
  if (type === 'SALES_UP') return <TrendingUp size={16} />
  return <MessageCircle size={16} />
}

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<NotificationTab>('all')
  const [selected, setSelected] = useState<AppNotification | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const { hasNewNotification } = useNotificationSocket()
  const unreadCountQuery = useUnreadCount()
  const notificationsQuery = useNotifications({ unread: tab === 'unread', limit: 8 })
  const markRead = useMarkNotificationRead()
  const markAllRead = useMarkAllNotificationsRead()
  const unreadCount = unreadCountQuery.data?.count ?? 0
  const badge = unreadCount > 9 ? '9+' : String(unreadCount)
  function openNotification(notification: AppNotification) {
    setSelected(notification)
    if (!notification.read) markRead.mutate(notification.id)
  }
  const grouped = useMemo(() => groupNotifications(notificationsQuery.data?.data ?? []), [notificationsQuery.data?.data])

  useEffect(() => {
    if (!open) return undefined

    function handlePointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      // Escape steps back from a message to the list first, then closes the menu.
      setSelected(current => { if (!current) setOpen(false); return null })
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return <div className="notification-bell-wrap" ref={wrapRef}>
    <button
      type="button"
      className={`icon-button notification-bell ${open ? 'is-active' : ''} ${hasNewNotification ? 'has-new' : ''}`}
      title="Notifications"
      aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls="notification-panel"
      onClick={() => { setSelected(null); setOpen(current => !current) }}
    >
      <Bell size={18} />
      <span className="sr-only">Notifications</span>
      {unreadCount > 0 && <span className="notification-badge" aria-hidden="true">{badge}</span>}
    </button>

    {open && selected && <section id="notification-panel" className="notification-panel notification-detail-panel" role="dialog" aria-label="Notification details">
      <NotificationDetail notification={selected} onBack={() => setSelected(null)} onClose={() => { setSelected(null); setOpen(false) }} />
    </section>}

    {open && !selected && <section id="notification-panel" className="notification-panel" role="dialog" aria-label="Notifications">
      <div className="notification-panel-heading">
        <div>
          <strong>Notifications</strong>
          <span>{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</span>
        </div>
        <button type="button" className="notification-text-button" disabled={unreadCount === 0 || markAllRead.isPending} onClick={() => markAllRead.mutate()}>
          <CheckCheck size={14} /> Mark all
        </button>
      </div>

      <div className="notification-tabs" role="tablist" aria-label="Notification filters">
        <button type="button" role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>All</button>
        <button type="button" role="tab" aria-selected={tab === 'unread'} className={tab === 'unread' ? 'active' : ''} onClick={() => setTab('unread')}>Unread</button>
      </div>

      {notificationsQuery.isLoading && <NotificationPanelState icon={<RefreshCw size={16} className="spin" />} title="Loading notifications" />}
      {notificationsQuery.isError && <NotificationPanelState icon={<CircleAlert size={16} />} title="Notifications unavailable" action={<button type="button" onClick={() => notificationsQuery.refetch()}>Retry</button>} />}
      {!notificationsQuery.isLoading && !notificationsQuery.isError && notificationsQuery.data?.data.length === 0 && <NotificationPanelState icon={<Check size={16} />} title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'} />}

      {!notificationsQuery.isLoading && !notificationsQuery.isError && <div className="notification-groups">
        {(['Today', 'Yesterday', 'Earlier'] as const).map(bucket => grouped[bucket]?.length ? <div className="notification-group" key={bucket}>
          <span className="notification-group-label">{bucket}</span>
          {grouped[bucket].map(notification => <NotificationRow
            key={notification.id}
            notification={notification}
            onClose={() => setOpen(false)}
            onOpen={() => openNotification(notification)}
            onMarkRead={() => markRead.mutate(notification.id)}
            markingRead={markRead.isPending}
          />)}
        </div> : null)}
      </div>}

      <div className="notification-panel-footer">
        <Link to={ROUTES.notifications} onClick={() => setOpen(false)}>View all <ExternalLink size={13} /></Link>
      </div>
    </section>}
  </div>
}

function NotificationPanelState({ icon, title, action }: { icon: ReactNode; title: string; action?: ReactNode }) {
  return <div className="notification-panel-state">{icon}<span>{title}</span>{action}</div>
}

function NotificationRow({ notification, onClose, onOpen, onMarkRead, markingRead }: { notification: AppNotification; onClose: () => void; onOpen: () => void; onMarkRead: () => void; markingRead: boolean }) {
  return <article className={`notification-row severity-${notification.severity} ${notification.read ? 'is-read' : 'is-unread'}`}>
    <span className="notification-row-icon" aria-hidden="true">{getIcon(notification.type)}</span>
    <div className="notification-row-body">
      <button type="button" className="notification-row-open" onClick={onOpen} aria-label={`Open notification: ${notification.title}`}>
        <span className="notification-row-title">
          <strong>{notification.title}</strong>
          {!notification.read && <span className="unread-dot" aria-hidden="true" />}
        </span>
        <span className="notification-row-message">{notification.message}</span>
        <span className="notification-row-meta">
          <span>{TYPE_LABELS[notification.type]}</span>
          <time dateTime={notification.createdAt}>{formatRelativeTime(notification.createdAt)}</time>
        </span>
      </button>
      <div className="notification-row-actions">
        <NotificationLinks notification={notification} onClose={onClose} />
        {!notification.read && <button type="button" disabled={markingRead} onClick={onMarkRead}><Check size={13} /> Mark read</button>}
      </div>
    </div>
  </article>
}

function NotificationLinks({ notification, onClose }: { notification: AppNotification; onClose: () => void }) {
  return <>
        {notification.type === 'KHATA_COLLECTION' && <Link to={`/customers/${notification.entityId}`} onClick={onClose}>View customer / Receive payment</Link>}
        {notification.type === 'LOW_STOCK' && <Link to={`${ROUTES.purchases}?restock=${notification.entityId}`} onClick={onClose}><PackagePlus size={13} /> Restock</Link>}
        {notification.type === 'NO_PAYMENT_TODAY' && <>
          <Link to={`${ROUTES.sales}?customer=${encodeURIComponent(notification.meta.customerName ?? '')}`} onClick={onClose}>View customer</Link>
        </>}
        {notification.type === 'SALES_UP' && <Link to={ROUTES.reports} onClick={onClose}><TrendingUp size={13} /> View report</Link>}
        {notification.type === 'PURCHASE_ADDED' && <Link to={ROUTES.purchases} onClick={onClose}><ShoppingCart size={13} /> View purchase</Link>}
        {notification.type === 'SALE_ADDED' && <Link to={ROUTES.sales} onClick={onClose}><Receipt size={13} /> View sales</Link>}
        {notification.type === 'SUPPLIER_ADDED' && <Link to={ROUTES.suppliers} onClick={onClose}><Truck size={13} /> View suppliers</Link>}
        {notification.type === 'KHATA_RECEIVED' && <Link to={`${ROUTES.customers}/${notification.entityId}`} onClick={onClose}><HandCoins size={13} /> View khata</Link>}
        {(notification.type === 'PASSWORD_CHANGED' || notification.type === 'EMAIL_CHANGED') && <Link to={`${ROUTES.settings}#security`} onClick={onClose}><KeyRound size={13} /> Review security</Link>}
  </>
}

const FULL_TIME = new Intl.DateTimeFormat('en-PK', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Karachi' })
const SEVERITY_LABEL: Record<AppNotification['severity'], string> = { info: 'Information', success: 'Good news', warning: 'Needs attention', danger: 'Urgent' }
const kgText = (value?: number) => value === undefined ? undefined : `${Number(value).toLocaleString('en-PK', { maximumFractionDigits: 3 })} kg`
const pkrText = (value?: number) => value === undefined ? undefined : `PKR ${Number(value).toLocaleString('en-PK')}`

// Everything stored with a notification, in plain words; empty fields are skipped.
function notificationFacts(notification: AppNotification): Array<[string, string]> {
  const meta = notification.meta ?? {}
  const amountLabel = notification.type === 'KHATA_RECEIVED' ? 'Amount received' : notification.type === 'PURCHASE_ADDED' ? 'Purchase total' : 'Amount'
  const rows: Array<[string, string | undefined]> = [
    ['Customer', meta.customerName],
    ['Phone', meta.phone],
    ['Supplier', meta.supplierName],
    ['Product', meta.itemName],
    ['Quantity', kgText(meta.quantityKg)],
    [amountLabel, pkrText(meta.totalAmount)],
    ['Stock left', kgText(meta.stockKg)],
    ['Alert level', kgText(meta.thresholdKg)],
    ['Khata due', pkrText(meta.balanceDue)],
    ['Days since last payment', meta.idleDays === undefined || meta.idleDays === null ? undefined : String(meta.idleDays)],
    ["Today's sales", pkrText(meta.todayTotal)],
    ["Yesterday's sales", pkrText(meta.yesterdayTotal)],
    ['Change', meta.increasePercent === undefined ? undefined : `${meta.increasePercent > 0 ? '+' : ''}${meta.increasePercent}%`],
    ['Business date', meta.businessDate],
  ]
  return rows.filter((row): row is [string, string] => Boolean(row[1]))
}

function NotificationDetail({ notification, onBack, onClose }: { notification: AppNotification; onBack: () => void; onClose: () => void }) {
  const facts = notificationFacts(notification)
  return <div className="notification-detail">
    <div className="notification-detail-top">
      <button type="button" className="notification-text-button" onClick={onBack}><ArrowLeft size={14} /> All notifications</button>
    </div>
    <div className={`notification-detail-hero severity-${notification.severity}`}>
      <span className="notification-row-icon" aria-hidden="true">{getIcon(notification.type)}</span>
      <div>
        <span className="notification-detail-type">{TYPE_LABELS[notification.type]} · {SEVERITY_LABEL[notification.severity]}</span>
        <h3>{notification.title}</h3>
      </div>
    </div>
    <p className="notification-detail-message">{notification.message}</p>
    <dl className="notification-detail-facts">
      <div><dt><Clock size={13} aria-hidden="true" /> Received</dt><dd><time dateTime={notification.createdAt}>{FULL_TIME.format(new Date(notification.createdAt))}</time> <small>({formatRelativeTime(notification.createdAt)})</small></dd></div>
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      <div><dt>Status</dt><dd>Read</dd></div>
    </dl>
    <div className="notification-row-actions notification-detail-actions"><NotificationLinks notification={notification} onClose={onClose} /></div>
  </div>
}
