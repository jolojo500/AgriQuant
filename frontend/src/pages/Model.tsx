import { useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import StatTile from '../components/StatTile'
import { CANDIDATE_COLORS } from '../components/ModelSketches'
import type { ModelAccuracyResponse, TrainingRun } from '../types'
import {
  CANDIDATES, FALLBACK_HISTORY, FALLBACK_LATEST, classify, nextQuarterStart, pp, runVerdict,
  type Anatomy, type CandidateKey, type HistoryRun,
} from './model/content'
import { RunVerdict } from './model/verdict'
import { BakeOffChart, RaceChart, type BakeRow, type RaceRow } from './model/charts'
import { CandidatesTab, FeaturesTab, MethodTab } from './model/tabs'

type TabKey = 'candidates' | 'features' | 'method'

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
  const bake = useMemo<BakeRow[]>(() => {
    if (!latest) return []
    const rows: BakeRow[] = []
    for (const c of CANDIDATES) {
      const rmse = latest[c.rmseKey]
      if (rmse == null) continue
      rows.push({
        key: c.key,
        name: c.name,
        rmse,
        color: CANDIDATE_COLORS[c.key],
        isChamp: c.name === latest.best_model,
        vsBase: latest.baseline_rmse != null ? rmse - latest.baseline_rmse : null,
        label: '',
      })
    }
    rows.sort((a, b) => a.rmse - b.rmse)
    return rows.map(r => ({ ...r, label: `${r.rmse.toFixed(2)}${r.isChamp ? ' ★' : ''}` }))
  }, [latest])

  const race = useMemo<RaceRow[]>(() => {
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

  const anatomy = useMemo<Anatomy | null>(() => {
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

  // Plain-language reading of the run: abstains / behind / ahead of predict-0
  const verdict = useMemo(() => (latest ? runVerdict(latest) : null), [latest])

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
          sub={champion?.sparse && verdict?.activeFeatures != null
            ? `${verdict.activeFeatures} of ${latest.n_features} features active`
            : champion ? champion.config : `won run #${latest.id}`}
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

      {/* ---------- what this run says, in words ---------- */}
      {verdict && !offline && <RunVerdict latest={latest} verdict={verdict} />}

      {/* ---------- dashboard row: bake-off + race ---------- */}
      <section className="grid md:grid-cols-2 gap-6">
        <div>
          <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-2">Latest bake-off</p>
          <p className="font-display text-[0.78rem] text-ink-muted leading-relaxed mt-0 mb-3">
            All five candidates on run #{latest.id}, scored on the same folds. The dashed line is the
            predict-0 baseline — anything to its right is worse than forecasting nothing.
          </p>
          <BakeOffChart bake={bake} baseline={latest.baseline_rmse} />
        </div>
        <div>
          <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-2">The race over time</p>
          <p className="font-display text-[0.78rem] text-ink-muted leading-relaxed mt-0 mb-3">
            Every candidate's RMSE across training runs. Lines start when a candidate joined the
            race — LightGBM at run #5, Lasso at run #9, the same run the tuning study landed.
            The baseline steps down at run #16, when it started being scored like the candidates.
          </p>
          <RaceChart race={race} />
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

      {tab === 'candidates' && <CandidatesTab latest={latest} nCandidates={bake.length} rankOf={rankOf} verdict={verdict} />}
      {tab === 'features' && (
        <FeaturesTab latest={latest} anatomy={anatomy} top15={top15} nTickers={nTickers} quartersEach={quartersEach} champion={champion} />
      )}
      {tab === 'method' && <MethodTab verdict={offline ? null : verdict} />}
    </div>
  )
}
