import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type DashboardMetrics = {
  today_sales: number
  today_cash_sales: number
  today_cost_of_goods_sold: number
  today_gross_profit: number
  today_expenses: number
  today_net_operating_profit: number
  month_sales: number
  month_cash_sales: number
  month_cost_of_goods_sold: number
  month_gross_profit: number
  month_expenses: number
  month_net_operating_profit: number
  pending_bank_transfers: number
}

const emptyMetrics: DashboardMetrics = {
  today_sales: 0,
  today_cash_sales: 0,
  today_cost_of_goods_sold: 0,
  today_gross_profit: 0,
  today_expenses: 0,
  today_net_operating_profit: 0,
  month_sales: 0,
  month_cash_sales: 0,
  month_cost_of_goods_sold: 0,
  month_gross_profit: 0,
  month_expenses: 0,
  month_net_operating_profit: 0,
  pending_bank_transfers: 0,
}

function formatETB(value: number) {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
}

function MetricCard({
  title,
  value,
  description,
  variant = 'default',
}: {
  title: string
  value: number
  description?: string
  variant?: 'default' | 'positive' | 'negative' | 'primary'
}) {
  return (
    <article className={`metric-card metric-card-${variant}`}>
      <div className="metric-card-top">
        <span className="metric-card-label">{title}</span>
        <span className="metric-card-indicator" aria-hidden="true" />
      </div>

      <strong className="metric-card-value">
        {formatETB(value)}
      </strong>

      {description && (
        <span className="metric-card-description">{description}</span>
      )}
    </article>
  )
}

function PerformanceSection({
  title,
  metrics,
  period,
}: {
  title: string
  metrics: DashboardMetrics
  period: 'today' | 'month'
}) {
  const sales =
    period === 'today' ? metrics.today_sales : metrics.month_sales

  const costs =
    period === 'today'
      ? metrics.today_cost_of_goods_sold
      : metrics.month_cost_of_goods_sold

  const grossProfit =
    period === 'today'
      ? metrics.today_gross_profit
      : metrics.month_gross_profit

  const expenses =
    period === 'today'
      ? metrics.today_expenses
      : metrics.month_expenses

  const netProfit =
    period === 'today'
      ? metrics.today_net_operating_profit
      : metrics.month_net_operating_profit

  const cashSales =
    period === 'today'
      ? metrics.today_cash_sales
      : metrics.month_cash_sales

  return (
    <section className="dashboard-section">
      <div className="dashboard-section-heading">
        <div>
          <h2>{title}</h2>
          <p>Your sales and profitability at a glance.</p>
        </div>
      </div>

      <div className="metrics-grid">
        <MetricCard
          title="Total sales"
          value={sales}
          description="Recorded sales revenue"
          variant="primary"
        />

        <MetricCard
          title="Cost of goods sold"
          value={costs}
          description="Cost of products sold"
        />

        <MetricCard
          title="Gross profit"
          value={grossProfit}
          description="Sales minus product costs"
          variant={grossProfit >= 0 ? 'positive' : 'negative'}
        />

        <MetricCard
          title="Expenses"
          value={expenses}
          description="Recorded business expenses"
          variant="negative"
        />

        <MetricCard
          title="Net operating profit"
          value={netProfit}
          description="Gross profit minus expenses"
          variant={netProfit >= 0 ? 'positive' : 'negative'}
        />

        <MetricCard
          title="Cash sales"
          value={cashSales}
          description="Sales paid in cash"
        />
      </div>
    </section>
  )
}

export default function Dashboard() {
  const [connection, setConnection] = useState('Checking connection...')
  const [isOwner, setIsOwner] = useState(false)
  const [metrics, setMetrics] = useState<DashboardMetrics>(emptyMetrics)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()

      if (authError || !user) {
        setConnection('Please sign in to continue.')
        setIsOwner(false)
        return
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      if (profileError) {
        throw new Error(
          `Could not verify account role: ${profileError.message}`,
        )
      }

      if (profile.role !== 'owner') {
        setIsOwner(false)
        setConnection('Owner access is required.')
        return
      }

      setIsOwner(true)

      const { data, error: dashboardError } = await supabase.rpc(
        'get_owner_dashboard',
      )

      if (dashboardError) {
        throw new Error(dashboardError.message)
      }

      if (data) {
        setMetrics({ ...emptyMetrics, ...data })
      }

      setConnection('Your business data is up to date.')
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred.'

      console.error('Dashboard error:', message)
      setError(message)
      setConnection('Unable to refresh business data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  return (
    <main className="dashboard-page">
      <section className="dashboard-welcome">
        <div>
          <span className="dashboard-eyebrow">
            YOUR BUSINESS OVERVIEW
          </span>

          <h1>Good business starts with clear numbers.</h1>

          <p>
            Monitor sales, costs, and profitability from one place.
          </p>
        </div>

        <button
          type="button"
          className="dashboard-refresh"
          onClick={() => void loadDashboard()}
          disabled={loading}
        >
          <span aria-hidden="true">↻</span>
          {loading ? 'Refreshing...' : 'Refresh figures'}
        </button>
      </section>

      <div
        className={`dashboard-connection ${
          error ? 'dashboard-connection-error' : ''
        }`}
      >
        <span className="status-dot" />
        <span>{connection}</span>
      </div>

      {error && (
        <section className="dashboard-error" role="alert">
          <strong>Dashboard could not be refreshed</strong>
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void loadDashboard()}
          >
            Try again
          </button>
        </section>
      )}

      {!loading && !error && !isOwner && (
        <section className="dashboard-panel">
          <h2>Owner access required</h2>
          <p>
            This financial dashboard is available to the shop owner only.
          </p>
        </section>
      )}

      {isOwner && (
        <>
          <PerformanceSection
            title="Today's performance"
            metrics={metrics}
            period="today"
          />

          <PerformanceSection
            title="Monthly performance"
            metrics={metrics}
            period="month"
          />

          <section className="pending-transfer-card">
            <div className="pending-transfer-icon" aria-hidden="true">
              ⇄
            </div>

            <div className="pending-transfer-content">
              <span className="metric-card-label">
                Payment verification
              </span>

              <h2>Pending bank transfers</h2>

              <p>
                Transfers waiting for the owner to verify them against
                the bank records.
              </p>
            </div>

            <strong className="pending-transfer-value">
              {formatETB(metrics.pending_bank_transfers)}
            </strong>
          </section>

          <footer className="dashboard-footer">
            <span>Cosmetics OS</span>
            <span>Business overview · Financial figures in ETB</span>
          </footer>
        </>
      )}
    </main>
  )
}