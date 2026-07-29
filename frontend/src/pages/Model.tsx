import { useEffect, useMemo, useState, type JSX } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api } from '../api/client'
import StatTile from '../components/StatTile'
import type { ModelAccuracyResponse, TrainingRun } from '../types'
import {
  CANDIDATE_COLORS, LassoSketch, LGBMSketch, OLSSketch, RFSketch, WalkForwardSketch, XGBSketch,
} from '../components/ModelSketches'

type HistoryRun = Omit<TrainingRun, 'feature_importance'>
type TabKey = 'candidates' | 'features' | 'method'
type CandidateKey = keyof typeof CANDIDATE_COLORS

const AXIS_TICK = { fill: 'var(--color-ink-muted)', fontSize: 10, fontFamily: 'Space Mono' }

/* ---------------- candidate metadata ----------------
   name must match train.py / best_model strings exactly.
   config is a frontend lookup (the API doesn't serve hyperparams) —
   an unknown future winner just won't show a config line. */
const CANDIDATES: {
  key: CandidateKey
  name: string
  title: string
  family: string
  rmseKey: 'rmse_ols' | 'rmse_lasso' | 'rmse_rf' | 'rmse_xgb' | 'rmse_lgbm'
  config: string
  winsWhen: string
  caption: string
  Sketch: () => JSX.Element
  prose: string
}[] = [
  {
    key: 'ols',
    name: 'OLS',
    title: 'Ordinary Least Squares',
    family: 'linear',
    rmseKey: 'rmse_ols',
    config: 'plain least squares, no regularization',
    winsWhen: 'abundant data and truly linear relationships',
    caption: 'One straight-line formula through the cloud.',
    Sketch: OLSSketch,
    prose:
      'Ordinary Least Squares is the oldest trick in prediction: fit one linear formula through the data, choosing the coefficients that minimize squared error. It has no defenses — all 233 features get a coefficient whether they deserve one or not, and with only ~320 rows to learn from, it fits the noise as eagerly as the signal. Its score (worse than predicting nothing at all) is the textbook picture of overfitting. I keep it in the race anyway: it is the classic every other candidate descends from, and its failure here is the clearest argument for regularization you could ask for.',
  },
  {
    key: 'lasso',
    name: 'Lasso',
    title: 'Lasso regression',
    family: 'regularized linear',
    rmseKey: 'rmse_lasso',
    config: 'α = 3 · standardized features',
    winsWhen: 'many candidate features but few real signals',
    caption: 'Every coefficient is taxed — of 233, about 6 survive.',
    Sketch: LassoSketch,
    prose:
      'Lasso is OLS with a tax: every non-zero coefficient costs the model, so a feature only survives if it earns more accuracy than the penalty it pays. On this dataset at α = 3 it zeroes out roughly 227 of the 233 features and keeps about six — a brutally honest opinion on how much true signal exists. That tiny surviving formula nearly won the whole bake-off, a reminder that on small noisy datasets, simple and disciplined is hard to beat. Push the tax higher and it zeroes everything, degenerating into a model that just predicts the average — the reason α was chosen as the strongest setting that still keeps a real model (full story in The method).',
  },
  {
    key: 'rf',
    name: 'Random Forest',
    title: 'Random Forest',
    family: 'bagged trees',
    rmseKey: 'rmse_rf',
    config: '300 trees · depth 3 · 1/3 of features per split',
    winsWhen: 'messy tabular data, small samples, non-linear effects',
    caption: 'Many shallow trees, each seeing part of the data, averaged.',
    Sketch: RFSketch,
    prose:
      'Random Forest builds hundreds of decision trees, each trained on a random slice of the data and only allowed to consider a random subset of features at each split. One tree alone is a noisy guesser that memorizes its slice; three hundred of them averaged together cancel each other\u2019s mistakes out. Ours caps every tree at depth 3 — shallow on purpose, because with ~320 quarterly rows, deep trees stop learning patterns and start memorizing history. It keeps winning the bake-off because messy tabular data is where forests shine: they don\u2019t need relationships to be linear, and they quietly ignore features that carry no signal.',
  },
  {
    key: 'xgb',
    name: 'XGBoost',
    title: 'XGBoost',
    family: 'boosted trees',
    rmseKey: 'rmse_xgb',
    config: '200 rounds · depth 2 · learning rate 0.03 · half the rows & features per tree',
    winsWhen: 'large tabular datasets with strong signal',
    caption: 'Trees built in sequence, each one trained on the errors of the last.',
    Sketch: XGBSketch,
    prose:
      'Gradient boosting builds trees one after another, each new tree trained on the errors of everything before it — the ensemble literally studies its own mistakes. That focus makes boosting the dominant force in tabular machine-learning competitions, and also the easiest thing here to overfit: chase residuals on 320 rows and you end up memorizing them. This one is deliberately handbraked — trees only two levels deep, a slow learning rate, and each tree seeing half the rows and features. Tuning improved it substantially, but it still trails the forest here: not enough data for its aggression to pay off.',
  },
  {
    key: 'lgbm',
    name: 'LightGBM',
    title: 'LightGBM',
    family: 'boosted trees',
    rmseKey: 'rmse_lgbm',
    config: '7 leaves · learning rate 0.03 · 200 rounds · min 20 samples per leaf',
    winsWhen: 'very large datasets where training speed matters',
    caption: 'Grows leaf-by-leaf, always splitting where the error is largest.',
    Sketch: LGBMSketch,
    prose:
      'LightGBM is gradient boosting re-engineered for speed, with one behavioral twist: instead of growing trees level by level it grows them leaf by leaf, always splitting wherever the remaining error is largest. That greed makes it phenomenally effective on large datasets — and phenomenally good at memorizing small ones, the worst possible match for ~320 rows. Capped at 7 leaves with a minimum of 20 samples in each, it stays honest but unremarkable here. It stays in the race because the dataset grows every quarter, and greedy learners age well.',
  },
]

/* ---------------- fallback data (real run history, so offline still demos) ---------------- */
const FALLBACK_LATEST: TrainingRun = {
  id: 9, best_model: 'Random Forest',
  rmse_ols: 31.6082, rmse_lasso: 19.2369, rmse_rf: 19.0303, rmse_xgb: 20.9164, rmse_lgbm: 21.5711,
  best_rmse: 19.0303, baseline_rmse: 22.492,
  n_features: 233, n_rows: 321, start_year: 2015, train_quarters: 16,
  feature_importance: null, created_at: '2026-07-22T01:41:29+00:00',
}
const FALLBACK_HISTORY: HistoryRun[] = [
  { id: 1, best_model: 'Random Forest', rmse_ols: 31.9209, rmse_lasso: null, rmse_rf: 19.3362, rmse_xgb: 23.4165, rmse_lgbm: null, best_rmse: 19.3362, baseline_rmse: null, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-05-07' },
  { id: 4, best_model: 'Random Forest', rmse_ols: 31.921, rmse_lasso: null, rmse_rf: 19.5629, rmse_xgb: 23.4141, rmse_lgbm: null, best_rmse: 19.5629, baseline_rmse: 22.4604, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-05-08' },
  { id: 5, best_model: 'Random Forest', rmse_ols: 31.921, rmse_lasso: null, rmse_rf: 19.5629, rmse_xgb: 23.4141, rmse_lgbm: 22.3604, best_rmse: 19.5629, baseline_rmse: 22.4604, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-06-19' },
  { id: 6, best_model: 'Random Forest', rmse_ols: 31.921, rmse_lasso: null, rmse_rf: 19.5629, rmse_xgb: 23.4141, rmse_lgbm: 22.3604, best_rmse: 19.5629, baseline_rmse: 22.4604, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-06-20' },
  { id: 7, best_model: 'Random Forest', rmse_ols: 31.6639, rmse_lasso: null, rmse_rf: 19.5756, rmse_xgb: 23.3719, rmse_lgbm: 22.8033, best_rmse: 19.5756, baseline_rmse: 22.542, n_features: 233, n_rows: 321, start_year: 2015, train_quarters: 16, created_at: '2026-06-21' },
  { id: 8, best_model: 'Random Forest', rmse_ols: 31.6082, rmse_lasso: null, rmse_rf: 19.707, rmse_xgb: 23.3677, rmse_lgbm: 22.6649, best_rmse: 19.707, baseline_rmse: 22.492, n_features: 233, n_rows: 321, start_year: 2015, train_quarters: 16, created_at: '2026-07-21' },
  FALLBACK_LATEST,
]

/* ---------------- helpers ---------------- */
const pp = (v: number | null | undefined) => (v != null ? `${v.toFixed(2)}pp` : '—')

function nextQuarterStart(): string {
  const now = new Date()
  const q = Math.floor(now.getMonth() / 3) + 1
  const y = now.getFullYear() + (q === 4 ? 1 : 0)
  return new Date(y, q === 4 ? 0 : q * 3, 1).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// Feature anatomy: classify every feature_importance key into its family
const MARKET_COLS = new Set(['price_start', 'price_end', 'volume_avg', 'stock_return', 'stock_return_lag1q'])
function classify(k: string): 'weather' | 'yields' | 'market' | 'ticker' {
  if (k.startsWith('ticker_')) return 'ticker'
  if (k.startsWith('yield_')) return 'yields'
  if (MARKET_COLS.has(k)) return 'market'
  return 'weather'
}
const GROUP_META = [
  { key: 'weather' as const, label: 'Weather', cls: 'bg-cyan' },
  { key: 'yields' as const, label: 'Crop yields', cls: 'bg-accent' },
  { key: 'market' as const, label: 'Market', cls: 'bg-warn' },
  { key: 'ticker' as const, label: 'Stock identity', cls: 'bg-ink-faint' },
]

/* ---------------- chart tooltips ---------------- */
const NAME_BY_KEY: Record<string, string> = {
  ols: 'OLS', lasso: 'Lasso', rf: 'Random Forest', xgb: 'XGBoost', lgbm: 'LightGBM', base: 'predict-0 baseline',
}

function BakeTip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="bg-surface border border-line-strong rounded-md px-3 py-2 font-mono text-[0.7rem] leading-relaxed">
      <p className="m-0 text-ink">{row.name}</p>
      <p className="m-0 text-ink-muted">RMSE {pp(row.rmse)}</p>
      {row.vsBase != null && (
        <p className={`m-0 ${row.vsBase < 0 ? 'text-accent' : 'text-danger'}`}>
          {row.vsBase < 0 ? '' : '+'}{row.vsBase.toFixed(2)}pp vs baseline
        </p>
      )}
    </div>
  )
}

function RaceTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const rows = [...payload].filter(p => p.value != null).sort((a, b) => a.value - b.value)
  return (
    <div className="bg-surface border border-line-strong rounded-md px-3 py-2 font-mono text-[0.7rem] leading-relaxed">
      <p className="m-0 text-ink-faint">run {label}</p>
      {rows.map(r => (
        <p key={r.dataKey} className="m-0" style={{ color: r.stroke === 'var(--color-ink-faint)' ? 'var(--color-ink-muted)' : r.stroke }}>
          {NAME_BY_KEY[r.dataKey]} {Number(r.value).toFixed(2)}
        </p>
      ))}
    </div>
  )
}

function ImportanceTip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="bg-surface border border-line-strong rounded-md px-3 py-2 font-mono text-[0.7rem]">
      <p className="m-0 text-ink">{row.name}</p>
      <p className="m-0 text-ink-muted">importance {row.value.toFixed(3)}</p>
    </div>
  )
}

/* ---------------- the six method notes ---------------- */
const NOTES: { title: string; body: string }[] = [
  {
    title: 'The predict-0 baseline',
    body: 'The dumbest possible forecaster predicts 0% for every stock, every quarter. Its RMSE equals the natural volatility of the target (~22.5pp here), and it is the bar every candidate must clear: score above it and your model is actively worse than saying nothing — which is exactly where OLS lands. The champion beats it by about 3.5pp, and that gap, not the raw score, is the evidence of signal.',
  },
  {
    title: 'Why the forecasts look conservative',
    body: 'The model predicts around ±5% while real quarters have swung as far as +97.8%. That is not timidity, it is arithmetic: RMSE punishes errors quadratically, so a bold call that is wrong costs far more than a shy call that is wrong. Any error-minimizing learner therefore shrinks its predictions toward the average — regression to the mean, working as intended. A model making dramatic calls on data this noisy would be the one to worry about.',
  },
  {
    title: 'How Lasso\u2019s α was chosen',
    body: 'The regularization strength was scanned across a range: too low and Lasso is just OLS with extra steps; at α = 5 it zeroes every one of the 233 coefficients and degenerates into predicting the training mean — a model that technically scores fine and says absolutely nothing. α = 3 was the strongest tax under which a real model survives, keeping about six features. Regularization is a dial between overfitting and abstaining, and the right setting is an empirical question, not a default.',
  },
  {
    title: 'Regime dependence — the honest asterisk',
    body: 'Restrict scoring to the calm quarters of 2024 onward and predict-0 (18.3pp) beats every trained model. The champion\u2019s entire edge was earned in the volatile 2022–2023 stretch, when returns were extreme and weather-linked disruptions mattered most. So the honest claim is narrow: this system finds signal in turbulent regimes and roughly ties a zero-forecast in quiet ones. With only ~29 test quarters, that is as much as the data can prove either way.',
  },
  {
    title: 'The +97.8% that sat on the wrong quarter',
    body: 'Two code paths labeled predictions differently — the walk-forward backfill stamped each prediction with the quarter of its input features, the live predictor with the quarter being predicted — silently shifting the entire public track record by one quarter. It surfaced when a famous +97.8% VITL quarter did not match price data. The repair wiped the table, re-derived everything under one convention, and verified every stored return against returns recomputed independently from raw prices, to a difference of exactly 0.0. Lesson learned: conventions are contracts, and data you publish gets verified against ground truth.',
  },
  {
    title: 'Training inside 512MB',
    body: 'The scheduled July 1 retrain died silently: the pipeline loaded the full FAOSTAT crop-yield archive (a 70MB+ CSV expanding to several times that in memory) on a 512MB free-tier instance, at exactly the moment the quarterly job triggered. The fix reads the file in chunks, keeping only the nine crops and six countries the model actually uses — a fraction of the rows, loaded piecewise. Free-tier constraints are real engineering constraints; the pipeline now fits its budget with room to spare.',
  },
]

/* ================= page ================= */
export default function Model() {
  const [latest, setLatest] = useState<TrainingRun | null>(null)
  const [history, setHistory] = useState<HistoryRun[] | null>(null)
  const [accuracy, setAccuracy] = useState<ModelAccuracyResponse | null>(null)
  const [tickerCount, setTickerCount] = useState<number | null>(null)
  const [offline, setOffline] = useState(false)
  const [tab, setTab] = useState<TabKey>('candidates')

  useEffect(() => {
    api.getLatestModel()
      .then(setLatest)
      .catch(() => { setOffline(true); setLatest(FALLBACK_LATEST) })
    api.getModelHistory()
      .then(d => setHistory(d.runs))
      .catch(() => setHistory(FALLBACK_HISTORY))
    api.getModelAccuracy()
      .then(setAccuracy)
      .catch(() => setAccuracy(null))
    api.getTickers()
      .then(d => setTickerCount(d.tickers.length))
      .catch(() => {}) // falls back to counting ticker_ one-hots below
  }, [])

  /* ---- derived data (hooks must run before any early return) ---- */
  const bake = useMemo(() => {
    if (!latest) return []
    return CANDIDATES
      .map(c => ({ key: c.key, name: c.name, rmse: latest[c.rmseKey] ?? null, color: CANDIDATE_COLORS[c.key], isChamp: c.name === latest.best_model }))
      .filter((b): b is typeof b & { rmse: number } => b.rmse != null)
      .sort((a, b) => a.rmse - b.rmse)
      .map(b => ({
        ...b,
        vsBase: latest.baseline_rmse != null ? b.rmse - latest.baseline_rmse : null,
        label: `${b.rmse.toFixed(2)}${b.isChamp ? ' ★' : ''}`,
      }))
  }, [latest])

  const race = useMemo(() => {
    if (!history) return []
    return history
      .filter(r => r.start_year === 2015 && r.train_quarters === 16) // one early run used a smaller data window — not comparable
      .sort((a, b) => a.id - b.id)
      .map(r => ({
        run: `#${r.id}`,
        ols: r.rmse_ols ?? null, lasso: r.rmse_lasso ?? null, rf: r.rmse_rf ?? null,
        xgb: r.rmse_xgb ?? null, lgbm: r.rmse_lgbm ?? null, base: r.baseline_rmse ?? null,
      }))
  }, [history])

  const anatomy = useMemo(() => {
    const fi = latest?.feature_importance
    if (!fi) return null
    const groups = { weather: { n: 0, mass: 0 }, yields: { n: 0, mass: 0 }, market: { n: 0, mass: 0 }, ticker: { n: 0, mass: 0 } }
    for (const [k, v] of Object.entries(fi)) {
      const g = classify(k)
      groups[g].n += 1
      groups[g].mass += v
    }
    const total = Object.values(groups).reduce((s, g) => s + g.n, 0)
    const totalMass = Object.values(groups).reduce((s, g) => s + g.mass, 0) || 1
    return { groups, total, totalMass }
  }, [latest])

  const top15 = useMemo(() => {
    const fi = latest?.feature_importance
    if (!fi) return []
    return Object.entries(fi)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([k, v]) => ({ name: k.replace(/_/g, ' '), value: v }))
  }, [latest])

  const champion = latest ? CANDIDATES.find(c => c.name === latest.best_model) : undefined
  const rankOf = (key: CandidateKey) => {
    const i = bake.findIndex(b => b.key === key)
    return i === -1 ? null : i + 1
  }

  // Universe size, never hardcoded: /tickers first, else count ticker_ one-hots
  const nTickers = tickerCount ?? anatomy?.groups.ticker.n ?? null
  const quartersEach = nTickers && latest ? Math.round(latest.n_rows / nTickers) : null

  /* ---- loading skeleton ---- */
  if (!latest || !history) {
    return (
      <div className="mx-auto max-w-[1000px] px-8 py-12">
        <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] mb-2">Quarterly bake-off</p>
        <h2 className="font-display font-semibold text-[1.8rem] text-ink mt-0">The Model</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-px bg-line border border-line rounded-lg overflow-hidden mt-8 animate-pulse">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-28 bg-surface" />)}
        </div>
        <div className="grid md:grid-cols-2 gap-6 mt-8 animate-pulse">
          <div className="h-[280px] bg-surface rounded-lg" />
          <div className="h-[280px] bg-surface rounded-lg" />
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1000px] px-8 py-12">

      {/* ---------- header + lede ---------- */}
      <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] mb-2">Quarterly bake-off</p>
      <h2 className="font-display font-semibold text-[1.8rem] text-ink mt-0 mb-0">The Model</h2>
      {offline && (
        <p className="font-mono text-[0.7rem] text-warn mt-3 mb-0">Live API unreachable — showing the last known training data</p>
      )}
      <p className="font-display text-[0.9rem] text-ink-muted leading-relaxed mt-4 mb-0 max-w-[720px]">
        Every quarter, five algorithms are retrained from scratch and raced on the same walk-forward
        test — each one forced to predict quarters it has never seen. The lowest average error wins
        the quarter and earns the right to make the next forecasts. No model is grandfathered in;
        the champion re-wins its seat every three months. Right now, that champion
        is <span className="text-ink">{latest.best_model}</span>.
      </p>

      {/* ---------- hero tiles ---------- */}
      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-px bg-line border border-line rounded-lg overflow-hidden mt-8 mb-10">
        <StatTile
          label="Champion"
          value={latest.best_model}
          valueClass="text-accent"
          sub={champion ? champion.config : `won run #${latest.id}`}
        />
        <StatTile
          label="RMSE"
          value={pp(latest.best_rmse)}
          sub={latest.baseline_rmse != null ? `vs ${latest.baseline_rmse.toFixed(2)}pp predict-0` : 'walk-forward average'}
          tip="Root-mean-square error of next-quarter return, in percentage points. Averaged over every out-of-sample quarter of the walk-forward test. Lower is better — the baseline is what you'd score by always predicting 0%."
        />
        <StatTile
          label="Direction"
          value={accuracy?.direction_accuracy != null ? `${(accuracy.direction_accuracy * 100).toFixed(1)}%` : '—'}
          sub={accuracy ? `${accuracy.n_predictions} closed calls` : undefined}
          tip="Share of closed out-of-sample predictions where the up/down sign was right. Statistical noise alone moves this a few points either way at this sample size — and note the bake-off selects on RMSE (magnitude), not on sign."
        />
        <StatTile
          label="Features"
          value={String(latest.n_features)}
          sub={anatomy
            ? `${anatomy.groups.weather.n} weather · ${anatomy.groups.yields.n} yields · ${anatomy.groups.market.n + anatomy.groups.ticker.n} market & id`
            : 'weather · yields · market'}
        />
        <StatTile
          label="Dataset"
          value={`${latest.n_rows} rows`}
          sub={nTickers != null ? `${nTickers} tickers · since ${latest.start_year}` : `since ${latest.start_year}`}
        />
        <StatTile
          label="Next retrain"
          value={nextQuarterStart()}
          sub={`quarterly · last ${latest.created_at.slice(0, 10)}`}
        />
      </section>

      {/* ---------- dashboard row: bake-off + race ---------- */}
      <section className="grid md:grid-cols-2 gap-6">

        <div>
          <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-2">Latest bake-off</p>
          <p className="font-display text-[0.78rem] text-ink-muted leading-relaxed mt-0 mb-3">
            All five candidates on run #{latest.id}, scored on the same folds. The dashed line is the
            predict-0 baseline — anything to its right is worse than forecasting nothing.
          </p>
          <div className="border border-line rounded-lg bg-surface/40 p-4">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={bake} layout="vertical" margin={{ top: 4, right: 52, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--color-line)" horizontal={false} />
                <XAxis type="number" domain={[0, (max: number) => Math.ceil(max + 4)]} tick={AXIS_TICK}
                  tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tickFormatter={(v: number) => `${v}`} />
                <YAxis type="category" dataKey="name" width={98} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                {latest.baseline_rmse != null && (
                  <ReferenceLine x={latest.baseline_rmse} stroke="var(--color-ink-faint)" strokeDasharray="4 4" />
                )}
                <Tooltip content={<BakeTip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="rmse" maxBarSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {bake.map(b => (
                    <Cell key={b.key} fill={b.color} fillOpacity={b.isChamp ? 1 : 0.65} />
                  ))}
                  <LabelList dataKey="label" position="right"
                    style={{ fontFamily: 'Space Mono', fontSize: 10, fill: 'var(--color-ink-muted)' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div>
          <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-2">The race over time</p>
          <p className="font-display text-[0.78rem] text-ink-muted leading-relaxed mt-0 mb-3">
            Every candidate's RMSE across training runs. Lines start when a candidate joined the
            race — LightGBM at run #5, Lasso at run #9, the same run the tuning study landed.
          </p>
          <div className="border border-line rounded-lg bg-surface/40 p-4">
            <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[0.62rem] text-ink-muted mb-2">
              {CANDIDATES.map(c => (
                <span key={c.key} className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ background: CANDIDATE_COLORS[c.key] }} />
                  {c.name}
                </span>
              ))}
              <span className="flex items-center gap-1.5 text-ink-faint">┄ predict-0</span>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={race} margin={{ top: 4, right: 10, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="run" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} />
                <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={36}
                  domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]} />
                <Tooltip content={<RaceTip />} cursor={{ stroke: 'var(--color-line-strong)' }} />
                <Line dataKey="base" stroke="var(--color-ink-faint)" strokeDasharray="4 4" strokeWidth={1.5}
                  dot={false} connectNulls={false} isAnimationActive={false} />
                {(['ols', 'xgb', 'lgbm', 'lasso', 'rf'] as const).map(k => (
                  <Line key={k} dataKey={k} stroke={CANDIDATE_COLORS[k]} strokeWidth={k === 'rf' ? 2 : 1.5}
                    dot={{ r: 3, strokeWidth: 0, fill: CANDIDATE_COLORS[k] }}
                    connectNulls={false} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* ---------- tabs ---------- */}
      <div className="flex gap-1 mt-12 mb-6 border-b border-line">
        {([['candidates', 'The candidates'], ['features', 'The features'], ['method', 'The method']] as [TabKey, string][]).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`font-mono text-[0.72rem] tracking-[0.08em] uppercase px-4 py-2.5 bg-transparent cursor-pointer border-0 border-b-2 -mb-px transition-colors duration-150 ${
              tab === k ? 'text-accent border-accent' : 'text-ink-faint border-transparent hover:text-ink-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ---------- tab: the candidates ---------- */}
      {tab === 'candidates' && (
        <section className="flex flex-col gap-5">
          <p className="font-display text-[0.85rem] text-ink-muted leading-relaxed m-0 max-w-[720px]">
            Five algorithms, five different theories of how to learn from data. They span the classic
            spectrum of statistical learning — from a single linear formula to hundreds of trees
            correcting each other — and the quarterly contest is what keeps the choice honest.
            The sketches illustrate each method, not the live model.
          </p>
          {CANDIDATES.map(c => {
            const rmse = latest[c.rmseKey]
            const rank = rankOf(c.key)
            const isChamp = c.name === latest.best_model
            return (
              <article key={c.key} className={`grid md:grid-cols-[1fr_230px] gap-x-8 gap-y-4 border rounded-lg bg-surface/40 p-6 ${isChamp ? 'border-accent/40' : 'border-line'}`}>
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="font-display font-semibold text-[1.05rem] text-ink m-0">{c.title}</h3>
                    <span className="font-mono text-[0.6rem] text-ink-muted border border-line rounded px-2 py-0.5 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: CANDIDATE_COLORS[c.key] }} />
                      {c.family}
                    </span>
                    {isChamp && (
                      <span className="font-mono text-[0.6rem] text-accent border border-accent/40 rounded px-2 py-0.5">CHAMPION</span>
                    )}
                  </div>
                  <p className="font-display text-[0.85rem] text-ink-muted leading-relaxed mt-3 mb-4">{c.prose}</p>
                  <div className="font-mono text-[0.68rem] leading-relaxed">
                    <p className="m-0"><span className="text-ink-faint">WINS WHEN&nbsp;&nbsp;</span><span className="text-ink-muted">{c.winsWhen}</span></p>
                    <p className="m-0"><span className="text-ink-faint">CONFIG&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span><span className="text-ink-muted">{c.config}</span></p>
                    <p className="m-0">
                      <span className="text-ink-faint">SCORE&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
                      <span className={isChamp ? 'text-accent' : 'text-ink'}>{pp(rmse)}</span>
                      {rank != null && <span className="text-ink-faint"> · #{rank} of {bake.length}</span>}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col justify-center">
                  <c.Sketch />
                  <p className="font-mono text-[0.62rem] text-ink-faint mt-2 mb-0 text-center">{c.caption}</p>
                </div>
              </article>
            )
          })}
        </section>
      )}

      {/* ---------- tab: the features ---------- */}
      {tab === 'features' && (
        <section className="flex flex-col gap-8">
          <p className="font-display text-[0.85rem] text-ink-muted leading-relaxed m-0 max-w-[720px]">
            The model sees each stock-quarter as a row of {latest.n_features} numbers. Most describe
            the physical world: a full quarter of weather over ten growing regions from Iowa to
            Punjab, and how each country's crops yielded. The rest describe the market — and, as the
            importance chart admits, the market part does the heavy lifting.
          </p>

          <div className="grid md:grid-cols-2 gap-5">
            <div className="border border-line rounded-lg bg-surface/40 p-6">
              <h3 className="font-display font-semibold text-[0.95rem] text-ink mt-0 mb-3">Lag features — giving the model a memory</h3>
              <p className="font-display text-[0.82rem] text-ink-muted leading-relaxed m-0">
                A lag feature is yesterday's value served as today's input — the simplest way to give
                a memoryless model a sense of time. Each lag here encodes a small hypothesis about how
                effects travel: last quarter's rainfall matters because soil moisture and drought
                damage carry over — hydric stress doesn't reset on the first of January. Last
                quarter's return matters because momentum is among the most documented effects in
                markets. And yields lag a full year, because harvests compare to last year's harvest,
                not to last quarter's planting season.
              </p>
            </div>
            <div className="border border-line rounded-lg bg-surface/40 p-6">
              <h3 className="font-display font-semibold text-[0.95rem] text-ink mt-0 mb-3">One model, {nTickers ?? 'all'} stocks</h3>
              <p className="font-display text-[0.82rem] text-ink-muted leading-relaxed m-0">
                Rather than training {nTickers ?? 'several'} fragile models{quartersEach != null ? ` on ~${quartersEach} quarters each` : ''}, the
                system trains one model on all {latest.n_rows} rows and adds one 0/1 identity column
                per stock — ticker_VITL, ticker_CALM, and so on — so it can tell stocks apart. The
                shared model learns weather-to-market relationships from everyone's history at once,
                while the identity columns let the trees carve out per-stock behavior where a stock
                genuinely moves differently. Small datasets force this trade, and it's a good one.
              </p>
            </div>
          </div>

          {anatomy ? (
            <div>
              <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-3">Anatomy of {anatomy.total} features</p>
              <div className="border border-line rounded-lg bg-surface/40 p-5 flex flex-col gap-4">
                {([
                  ['By count', (g: { n: number; mass: number }) => g.n / anatomy.total, (g: { n: number }) => `${g.n}`],
                  ['By importance to the champion', (g: { n: number; mass: number }) => g.mass / anatomy.totalMass, (g: { mass: number }) => `${((g.mass / anatomy.totalMass) * 100).toFixed(0)}%`],
                ] as const).map(([label, frac, fmt]) => (
                  <div key={label}>
                    <p className="font-mono text-[0.65rem] text-ink-muted uppercase tracking-[0.1em] mt-0 mb-2">{label}</p>
                    <div className="flex h-3 rounded overflow-hidden">
                      {GROUP_META.map(g => (
                        <div key={g.key} className={g.cls} style={{ width: `${frac(anatomy.groups[g.key]) * 100}%` }} />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 font-mono text-[0.62rem] text-ink-muted">
                      {GROUP_META.map(g => (
                        <span key={g.key} className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-sm inline-block ${g.cls}`} />
                          {g.label} {fmt(anatomy.groups[g.key])}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="font-display text-[0.78rem] text-ink-muted leading-relaxed m-0">
                  The two bars disagree, and that disagreement is the honest headline: weather and
                  yield features dominate by count, but the champion pays most of its attention to a
                  handful of market features. Weather refines the forecast; it doesn't drive it.
                </p>
              </div>
            </div>
          ) : (
            <p className="font-mono text-[0.72rem] text-ink-faint m-0">
              Feature anatomy and importance need the live API — the offline sample carries no importance data.
            </p>
          )}

          {top15.length > 0 && (
            <div>
              <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-2">What the champion actually looks at</p>
              <p className="font-display text-[0.78rem] text-ink-muted leading-relaxed mt-0 mb-3 max-w-[720px]">
                Top 15 of {latest.n_features} features by importance — the share of the forest's
                decisions each one participates in. "Important" means used by the trees, not causal.
              </p>
              <div className="border border-line rounded-lg bg-surface/40 p-4">
                <ResponsiveContainer width="100%" height={15 * 24 + 20}>
                  <BarChart data={top15} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="var(--color-line)" horizontal={false} />
                    <XAxis type="number" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }}
                      tickFormatter={(v: number) => v.toFixed(2)} />
                    <YAxis type="category" dataKey="name" width={210}
                      tick={{ ...AXIS_TICK, fontSize: 9 }} tickLine={false} axisLine={false} />
                    <Tooltip content={<ImportanceTip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                    <Bar dataKey="value" fill="var(--color-accent)" fillOpacity={0.8} maxBarSize={12}
                      radius={[0, 3, 3, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

        </section>
      )}

      {/* ---------- tab: the method ---------- */}
      {tab === 'method' && (
        <section className="flex flex-col gap-8">

          <div className="border-l-2 border-accent pl-5 max-w-[760px]">
            <h3 className="font-display font-semibold text-[0.95rem] text-ink mt-0 mb-3">The hypothesis</h3>
            <p className="font-display text-[0.85rem] text-ink-muted leading-relaxed m-0">
              Weather moves harvests, and harvests move the revenues of agriculture-exposed
              companies — so some trace of next quarter's stock return might already be written in
              this quarter's weather. Nobody expects weather to explain the market; the question is
              whether it explains <em>anything at all</em> beyond what price history already says.
              Everything on this page is a controlled experiment against that doubt, which is why
              every score is measured against a model that predicts nothing. Beat it convincingly
              and there is signal. The verdict so far: a modest, regime-dependent edge — the notes
              below spell out exactly how modest, and where it comes from.
            </p>
          </div>

          <div className="grid md:grid-cols-[1fr_260px] gap-x-8 gap-y-4 border border-line rounded-lg bg-surface/40 p-6">
            <div>
              <h3 className="font-display font-semibold text-[0.95rem] text-ink mt-0 mb-3">Walk-forward testing — never read tomorrow's newspaper</h3>
              <p className="font-display text-[0.82rem] text-ink-muted leading-relaxed m-0">
                Financial data can't be shuffled into random train/test splits: a model trained on
                2025 and tested on 2023 is peeking at the future. Instead the test walks forward
                through time — train on the first 16 quarters, predict the 17th; absorb it, predict
                the 18th; and so on to the present. Every score on this page is the average over
                those out-of-sample quarters, and the track records on the Stocks pages are these
                very fold predictions. The model is never graded on a quarter it was allowed to see.
              </p>
            </div>
            <div className="flex flex-col justify-center">
              <WalkForwardSketch />
              <p className="font-mono text-[0.62rem] text-ink-faint mt-2 mb-0 text-center">
                <span className="text-accent">■</span> train grows · <span className="text-cyan">■</span> predicted blind
              </p>
            </div>
          </div>

          <div className="max-w-[760px]">
            <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-4">Notes from building it</p>
            <div className="flex flex-col gap-6">
              {NOTES.map(n => (
                <div key={n.title}>
                  <h3 className="font-display font-semibold text-[0.92rem] text-ink mt-0 mb-2">{n.title}</h3>
                  <p className="font-display text-[0.82rem] text-ink-muted leading-relaxed m-0">{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
