import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import Login from './pages/Login'
import Products from './pages/Products'
import Purchases from './pages/Purchase'
import Sales from './pages/Sales'
import Expenses from './pages/Expenses'
import Dashboard from './pages/Dashboard'
import PaymentVerification from './pages/PaymentVerification'
import CashReconciliation from './pages/CashReconciliation'
import './App.css'

type UserRole = 'owner' | 'employee'

type Page =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'sales'
  | 'expenses'
  | 'payments'
  | 'cash'

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<UserRole | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activePage, setActivePage] = useState<Page>('products')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    let active = true

    async function loadUser(currentSession: Session | null) {
      if (!active) return

      setSession(currentSession)
      setError('')

      if (!currentSession) {
        setRole(null)
        setActivePage('products')
        setLoading(false)
        return
      }

      setLoading(true)

      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', currentSession.user.id)
        .single()

      if (!active) return

      if (
        profileError ||
        !data ||
        !['owner', 'employee'].includes(data.role)
      ) {
        setRole(null)
        setError(
          'Your account has no valid business role. Contact the owner.',
        )
      } else {
        const userRole = data.role as UserRole

        setRole(userRole)
        setActivePage(userRole === 'owner' ? 'dashboard' : 'products')
      }

      setLoading(false)
    }

    async function initialize() {
      const { data, error: sessionError } =
        await supabase.auth.getSession()

      if (!active) return

      if (sessionError) {
        setError('Unable to check your session. Please refresh the page.')
        setLoading(false)
        return
      }

      await loadUser(data.session)
    }

    void initialize()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      void loadUser(newSession)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  async function handleSignOut() {
    const { error: signOutError } = await supabase.auth.signOut()

    if (signOutError) {
      setError('Could not sign out. Please try again.')
    }
  }

  function navigate(page: Page) {
    const ownerOnlyPages: Page[] = [
      'dashboard',
      'expenses',
      'payments',
      'cash',
    ]

    if (role !== 'owner' && ownerOnlyPages.includes(page)) {
      return
    }

    setActivePage(page)
    setMobileMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (loading) {
    return (
      <main className="app-loading">
        <h2>Cosmetics OS</h2>
        <p>Loading your workspace...</p>
      </main>
    )
  }

  if (!session) {
    return <Login />
  }

  if (error || !role) {
    return (
      <main className="app-loading">
        <h2>Access unavailable</h2>
        <p role="alert">{error || 'Access denied.'}</p>
        <button onClick={() => void handleSignOut()}>
          Sign out
        </button>
      </main>
    )
  }

  const navigation: { id: Page; label: string; icon: string }[] = [
    ...(role === 'owner'
      ? [
          { id: 'dashboard' as Page, label: 'Dashboard', icon: '▦' },
        ]
      : []),

    { id: 'products', label: 'Products', icon: '□' },

    {
      id: 'inventory',
      label: 'Purchases & Inventory',
      icon: '▤',
    },

    { id: 'sales', label: 'Sales', icon: '↗' },

    ...(role === 'owner'
      ? [
          { id: 'expenses' as Page, label: 'Expenses', icon: '−' },
          {
            id: 'payments' as Page,
            label: 'Payment Verification',
            icon: '✓',
          },
          {
            id: 'cash' as Page,
            label: 'Cash Reconciliation',
            icon: '₿',
          },
        ]
      : []),
  ]

  const pageTitles: Record<Page, string> = {
    dashboard: 'Dashboard',
    products: 'Products',
    inventory: 'Purchases & Inventory',
    sales: 'Sales',
    expenses: 'Expenses',
    payments: 'Payment Verification',
    cash: 'Cash Reconciliation',
  }

  return (
    <div className="app-shell">
      {mobileMenuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`app-sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}
      >
        <div className="sidebar-brand">
          <div className="brand-mark">C</div>
          <div>
            <strong>Cosmetics OS</strong>
            <span>Shop management</span>
          </div>
        </div>

        <div className="sidebar-section-label">WORKSPACE</div>

        <nav className="sidebar-navigation" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`nav-item ${
                activePage === item.id ? 'nav-item-active' : ''
              }`}
              onClick={() => navigate(item.id)}
              aria-current={activePage === item.id ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>

              <span>{item.label}</span>

              {activePage === item.id && (
                <span className="nav-indicator" aria-hidden="true" />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-avatar">
            {role === 'owner' ? 'O' : 'E'}
          </div>

          <div className="user-details">
            <strong>
              {role === 'owner' ? 'Shop Owner' : 'Shop Employee'}
            </strong>
            <span>
              {role === 'owner' ? 'Owner access' : 'Employee access'}
            </span>
          </div>

          <button
            type="button"
            className="sign-out-button"
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            title="Sign out"
          >
            ↗
          </button>
        </div>
      </aside>

      <main className="app-main">
        <header className="topbar">
          <button
            type="button"
            className="mobile-menu-button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label="Toggle navigation"
          >
            ☰
          </button>

          <div className="topbar-title">
            <span className="topbar-eyebrow">
              COSMETICS OS / WORKSPACE
            </span>
            <h1>{pageTitles[activePage]}</h1>
          </div>

          <div className="topbar-status">
            <span className="status-dot" />
            {role === 'owner' ? 'Owner workspace' : 'Employee workspace'}
          </div>
        </header>

        <div className="page-content" key={activePage}>
          {activePage === 'dashboard' && role === 'owner' && (
            <Dashboard />
          )}

          {activePage === 'products' && <Products />}

          {activePage === 'inventory' && <Purchases />}

          {activePage === 'sales' && <Sales />}

          {activePage === 'expenses' && role === 'owner' && (
            <Expenses />
          )}

          {activePage === 'payments' && role === 'owner' && (
            <PaymentVerification />
          )}

          {activePage === 'cash' && role === 'owner' && (
            <CashReconciliation />
          )}
        </div>
      </main>
    </div>
  )
}

export default App