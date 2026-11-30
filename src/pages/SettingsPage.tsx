import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react'
import { Bell, Building2, Check, ImagePlus, LockKeyhole, Moon, Palette, RotateCcw, Save, Sun, Trash2, UserRound } from 'lucide-react'
import { getPreferredTheme, useTheme } from '../app/theme'
import { Button, PageContainer, Panel } from '../components/shared'
import { NotificationSettingsSection } from '../features/notifications/components/NotificationSettingsSection'
import { PasswordSecuritySection } from '../features/auth/PasswordSecuritySection'
import { EmailSecuritySection } from '../features/auth/EmailSecuritySection'
import { SessionSecuritySection } from '../features/auth/SessionSecuritySection'
import { AccountSecuritySection } from '../features/auth/AccountSecuritySection'
import '../features/settings/settings.css'

type BusinessProfile = {
  businessName: string
  phone: string
  email: string
  address: string
  logoDataUrl: string
}

const PROFILE_STORAGE_KEY = 'tea-business.business-profile'
const MAX_LOGO_BYTES = 512 * 1024
const EMPTY_PROFILE: BusinessProfile = { businessName: '', phone: '', email: '', address: '', logoDataUrl: '' }

const SECTIONS = [
  { id: 'account', label: 'Account', icon: UserRound },
  { id: 'security', label: 'Sign-in & Security', icon: LockKeyhole },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'business-profile', label: 'Business Profile', icon: Building2 },
  { id: 'appearance', label: 'Appearance', icon: Palette },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

function loadProfile(): BusinessProfile {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? 'null') as Partial<BusinessProfile> | null
    return saved ? { ...EMPTY_PROFILE, ...saved } : { ...EMPTY_PROFILE }
  } catch {
    return { ...EMPTY_PROFILE }
  }
}

function useActiveSection() {
  const [active, setActive] = useState<SectionId>('account')
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (visible) setActive(visible.target.id as SectionId)
    }, { rootMargin: '-15% 0px -70% 0px' })
    for (const section of SECTIONS) {
      const element = document.getElementById(section.id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [])
  return [active, setActive] as const
}

export function SettingsPage() {
  const [theme, setTheme] = useTheme()
  const [active, setActive] = useActiveSection()
  const [savedProfile, setSavedProfile] = useState<BusinessProfile>(loadProfile)
  const [profile, setProfile] = useState<BusinessProfile>(savedProfile)
  const [profileError, setProfileError] = useState('')
  const [toast, setToast] = useState('')
  const profileDirty = JSON.stringify(profile) !== JSON.stringify(savedProfile)
  const currentTheme = theme ?? getPreferredTheme()

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  function updateProfile<K extends keyof BusinessProfile>(field: K, value: BusinessProfile[K]) {
    setProfile(current => ({ ...current, [field]: value }))
    setProfileError('')
  }

  function handleLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) { setProfileError('Choose a PNG or JPG image.'); return }
    if (file.size > MAX_LOGO_BYTES) { setProfileError('Logo must be 512 KB or smaller.'); return }
    const reader = new FileReader()
    reader.onload = () => updateProfile('logoDataUrl', String(reader.result ?? ''))
    reader.onerror = () => setProfileError('The logo could not be read. Try another image.')
    reader.readAsDataURL(file)
  }

  function saveProfile() {
    if (profile.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) { setProfileError('Enter a valid business email.'); return }
    const next = { ...profile, businessName: profile.businessName.trim(), phone: profile.phone.trim(), email: profile.email.trim(), address: profile.address.trim() }
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next))
    } catch {
      setProfileError('Could not save on this device. Try a smaller logo.')
      return
    }
    setSavedProfile(next)
    setProfile(next)
    setToast('Business profile saved.')
  }

  function changeTheme(next: 'light' | 'dark') {
    setTheme(next)
    setToast(`${next === 'dark' ? 'Dark' : 'Light'} mode turned on.`)
  }

  const initials = (profile.businessName.trim() || 'Tea Business').split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase() ?? '').join('')

  return <PageContainer className="settings-page">
    <div className="page-heading settings-page-heading">
      <div><div className="eyebrow">Workspace configuration</div><h1>Settings</h1><p>Manage your account, security, notifications and how the dashboard looks.</p></div>
    </div>

    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        {SECTIONS.map(({ id, label, icon: Icon }) => <a key={id} href={`#${id}`} className={`settings-nav-item ${active === id ? 'active' : ''}`} aria-current={active === id ? 'true' : undefined} onClick={() => setActive(id)}><Icon size={16} aria-hidden="true" /> {label}</a>)}
      </nav>

      <div className="settings-content">
        <section id="account" className="settings-section" aria-labelledby="settings-account-title">
          <SectionHeading id="settings-account-title" title="Account" detail="Your name, role and sign-in identity." />
          <AccountSecuritySection />
        </section>

        <section id="security" className="settings-section" aria-labelledby="settings-security-title">
          <SectionHeading id="settings-security-title" title="Sign-in & Security" detail="Change your email or password and manage signed-in devices. Every change sends a notification to your team." />
          <div className="settings-security-grid"><EmailSecuritySection /><PasswordSecuritySection /></div>
          <SessionSecuritySection />
        </section>

        <section id="notifications" className="settings-section" aria-labelledby="settings-notifications-title">
          <SectionHeading id="settings-notifications-title" title="Notifications" detail="Choose which activity appears in the dashboard bell." />
          <Panel className="settings-panel"><NotificationSettingsSection /></Panel>
        </section>

        <section id="business-profile" className="settings-section" aria-labelledby="settings-business-title">
          <SectionHeading id="settings-business-title" title="Business Profile" detail="Your shop details. Saved on this device." />
          <Panel className="settings-panel">
            <div className="settings-form-grid">
              <div className="settings-field settings-field-wide">
                <span>Logo</span>
                <div className="logo-upload">
                  <div className="logo-preview">{profile.logoDataUrl ? <img src={profile.logoDataUrl} alt="Business logo preview" /> : <span>{initials}</span>}</div>
                  <div>
                    <div className="logo-actions">
                      <label className="upload-button"><ImagePlus size={15} aria-hidden="true" /> {profile.logoDataUrl ? 'Change logo' : 'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogo} /></label>
                      {profile.logoDataUrl && <button type="button" className="text-button-danger" onClick={() => updateProfile('logoDataUrl', '')}><Trash2 size={14} aria-hidden="true" /> Remove</button>}
                    </div>
                    <small>PNG, JPG or WebP, up to 512 KB.</small>
                  </div>
                </div>
              </div>
              <Field label="Business name"><input value={profile.businessName} maxLength={120} placeholder="e.g. Khan Tea Traders" onChange={event => updateProfile('businessName', event.target.value)} /></Field>
              <Field label="Phone"><input type="tel" value={profile.phone} maxLength={40} placeholder="e.g. +92 300 1234567" onChange={event => updateProfile('phone', event.target.value)} /></Field>
              <Field label="Business email" wide><input type="email" value={profile.email} maxLength={254} placeholder="e.g. orders@yourshop.pk" onChange={event => updateProfile('email', event.target.value)} /></Field>
              <Field label="Address" wide><textarea rows={3} value={profile.address} maxLength={300} placeholder="Shop address" onChange={event => updateProfile('address', event.target.value)} /></Field>
            </div>
            {profileError && <p className="settings-error" role="alert">{profileError}</p>}
            <div className="settings-panel-actions">
              <Button disabled={!profileDirty} onClick={() => { setProfile(savedProfile); setProfileError('') }}><RotateCcw size={15} aria-hidden="true" /> Discard changes</Button>
              <Button variant="primary" disabled={!profileDirty} onClick={saveProfile}><Save size={15} aria-hidden="true" /> Save profile</Button>
            </div>
          </Panel>
        </section>

        <section id="appearance" className="settings-section" aria-labelledby="settings-appearance-title">
          <SectionHeading id="settings-appearance-title" title="Appearance" detail="Changes apply right away on this device." />
          <Panel className="settings-panel">
            <div className="appearance-options">
              <div>
                <span className="settings-label" id="theme-label">Theme</span>
                <div className="segmented-control" role="group" aria-labelledby="theme-label">
                  <button type="button" aria-pressed={currentTheme === 'light'} className={currentTheme === 'light' ? 'selected' : ''} onClick={() => changeTheme('light')}><Sun size={14} aria-hidden="true" /> Light</button>
                  <button type="button" aria-pressed={currentTheme === 'dark'} className={currentTheme === 'dark' ? 'selected' : ''} onClick={() => changeTheme('dark')}><Moon size={14} aria-hidden="true" /> Dark</button>
                </div>
              </div>
            </div>
          </Panel>
        </section>
      </div>
    </div>
    {toast && <div className="settings-toast" role="status"><Check size={15} aria-hidden="true" /> {toast}</div>}
  </PageContainer>
}

function SectionHeading({ id, title, detail }: { id: string; title: string; detail: string }) {
  return <div className="settings-section-title"><h2 id={id}>{title}</h2><p>{detail}</p></div>
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={`settings-field ${wide ? 'settings-field-wide' : ''}`}><span>{label}</span>{children}</label>
}
