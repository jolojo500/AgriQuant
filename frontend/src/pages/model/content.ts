// Content + data layer for the Model page: candidate metadata (including all
// the education copy), method notes, offline fallbacks, and small pure helpers.
// Keeps the page component free of prose.
import type { JSX } from 'react'
import type { TrainingRun } from '../../types'
import {
  CANDIDATE_COLORS, LassoSketch, LGBMSketch, OLSSketch, RFSketch, XGBSketch,
} from '../../components/ModelSketches'

export type HistoryRun = Omit<TrainingRun, 'feature_importance'>
export type CandidateKey = keyof typeof CANDIDATE_COLORS

/* ---------------- candidate metadata ----------------
   name must match train.py / best_model strings exactly.
   config is a frontend lookup (the API doesn't serve hyperparams) —
   an unknown future winner just won't show a config line. */
export type Candidate = {
  key: CandidateKey
  name: string
  title: string
  family: string
  rmseKey: 'rmse_ols' | 'rmse_lasso' | 'rmse_rf' | 'rmse_xgb' | 'rmse_lgbm'
  config: string
  sparse?: boolean  // can switch features off entirely (worth reporting how many it kept)
  winsWhen: string
  caption: string
  Sketch: () => JSX.Element
  prose: string
}

export const CANDIDATES: Candidate[] = [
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
    sparse: true,
    winsWhen: 'many candidate features but few real signals',
    caption: 'Every coefficient is taxed, only what earns its keep survives.',
    Sketch: LassoSketch,
    prose:
      'Lasso is OLS with a tax: every non-zero coefficient costs the model, so a feature only survives if it earns more accuracy than the penalty it pays. How many survive is the model’s own opinion on how much true signal exists, and that opinion moves with the data. On the eight-stock universe of mid-2026, α = 3 kept about six features out of 233. It can also happen that every feature gets turned off: then nothing is left but the intercept, and Lasso predicts the average past return for every stock. That is a legitimate answer rather than a malfunction, it is the model saying that nothing in the data pays for itself on unseen quarters. When Lasso wins the bake-off in that state the champion is effectively an abstention, and the verdict at the top of this page says so (full story in The method).',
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
      'Random Forest builds hundreds of decision trees, each trained on a random slice of the data and only allowed to consider a random subset of features at each split. One tree alone is a noisy guesser that memorizes its slice; three hundred of them averaged together cancel each other’s mistakes out. Ours caps every tree at depth 3 — shallow on purpose, because with ~320 quarterly rows, deep trees stop learning patterns and start memorizing history. Among the candidates that put the features to work it has been the hardest to beat, because messy tabular data is where forests shine: they don’t need relationships to be linear, and they quietly ignore features that carry no signal.',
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

/* ---------------- the six method notes ---------------- */
export const NOTES: { title: string; body: string }[] = [
  {
    title: 'The predict-0 baseline',
    body: 'The dumbest possible forecaster predicts 0% for every stock, every quarter. It is scored exactly like the candidates, one RMSE per out-of-sample quarter and then the average, and it is the bar every candidate has to clear: score above it and the model is worse than saying nothing, which is where OLS lands every time. For months this page drew that bar in the wrong place. I had used the plain standard deviation of returns as the baseline, a number pooled over the whole dataset that sits several points higher than predict-0 scored on the folds, and against it Random Forest looked like it had a 3.5pp edge. Scored like for like that edge disappears, on the July 2026 data as much as on later runs. In the race chart the baseline steps down at run #16: before it, the bar is the old, too generous one.',
  },
  {
    title: 'Why the forecasts look conservative',
    body: 'The model predicts around ±5% while real quarters have swung as far as +97.8%. That is not timidity, it is arithmetic: RMSE punishes errors quadratically, so a bold call that is wrong costs far more than a shy call that is wrong. Any error-minimizing learner therefore shrinks its predictions toward the average — regression to the mean, working as intended. A model making dramatic calls on data this noisy would be the one to worry about.',
  },
  {
    title: 'How Lasso’s α was chosen, and why it is allowed to abstain',
    body: 'The regularization strength was scanned in July 2026 on a universe of eight stocks: too low and Lasso is just OLS with extra steps, at α = 5 it zeroed every coefficient and fell back to predicting the training mean. α = 3 was the strongest tax under which a real model survived, with about six features. The setting has not moved since, but the data has: the weekly Shariah screen changes which stocks are in the universe, and on a calmer set of stocks the same α = 3 can turn every feature off. I leave it that way on purpose. Lowering α until some features come back would be tuning the model to look busy, and when I tried, more active features meant a worse out-of-sample score, never a better one. Regularization is a dial between overfitting and abstaining, and a champion that abstains is the bake-off reporting that it found nothing worth betting on that quarter.',
  },
  {
    title: 'Why there is so little to find',
    body: 'The dataset has a few hundred rows, but far fewer independent observations than that. Weather and crop yields are the same for every stock in a given quarter, so for roughly 220 of the features the model does not see hundreds of examples, it sees one per quarter: under fifty in total, against more columns than that. Meanwhile a typical quarterly return in this universe moves by more than ten percentage points for reasons that have nothing to do with rain. A real weather effect of one or two points could exist and still be invisible at this sample size. In December 2026 I tested whether better tuning rescues it (dozens of hyperparameter settings, weather expressed as seasonal anomalies, the US corn belt alone, returns measured relative to the group) and nothing separated from predict-0. More quarters, or a more direct link such as crop futures prices, is what could change the verdict, not a cleverer model.',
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

/* ---------------- fallback data (real run history, so offline still demos) ---------------- */
export const FALLBACK_LATEST: TrainingRun = {
  id: 9, best_model: 'Random Forest',
  rmse_ols: 31.6082, rmse_lasso: 19.2369, rmse_rf: 19.0303, rmse_xgb: 20.9164, rmse_lgbm: 21.5711,
  best_rmse: 19.0303, baseline_rmse: 22.492,
  n_features: 233, n_rows: 321, start_year: 2015, train_quarters: 16,
  feature_importance: null, created_at: '2026-07-22T01:41:29+00:00',
}
export const FALLBACK_HISTORY: HistoryRun[] = [
  { id: 1, best_model: 'Random Forest', rmse_ols: 31.9209, rmse_lasso: null, rmse_rf: 19.3362, rmse_xgb: 23.4165, rmse_lgbm: null, best_rmse: 19.3362, baseline_rmse: null, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-05-07' },
  { id: 4, best_model: 'Random Forest', rmse_ols: 31.921, rmse_lasso: null, rmse_rf: 19.5629, rmse_xgb: 23.4141, rmse_lgbm: null, best_rmse: 19.5629, baseline_rmse: 22.4604, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-05-08' },
  { id: 5, best_model: 'Random Forest', rmse_ols: 31.921, rmse_lasso: null, rmse_rf: 19.5629, rmse_xgb: 23.4141, rmse_lgbm: 22.3604, best_rmse: 19.5629, baseline_rmse: 22.4604, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-06-19' },
  { id: 6, best_model: 'Random Forest', rmse_ols: 31.921, rmse_lasso: null, rmse_rf: 19.5629, rmse_xgb: 23.4141, rmse_lgbm: 22.3604, best_rmse: 19.5629, baseline_rmse: 22.4604, n_features: 233, n_rows: 305, start_year: 2015, train_quarters: 16, created_at: '2026-06-20' },
  { id: 7, best_model: 'Random Forest', rmse_ols: 31.6639, rmse_lasso: null, rmse_rf: 19.5756, rmse_xgb: 23.3719, rmse_lgbm: 22.8033, best_rmse: 19.5756, baseline_rmse: 22.542, n_features: 233, n_rows: 321, start_year: 2015, train_quarters: 16, created_at: '2026-06-21' },
  { id: 8, best_model: 'Random Forest', rmse_ols: 31.6082, rmse_lasso: null, rmse_rf: 19.707, rmse_xgb: 23.3677, rmse_lgbm: 22.6649, best_rmse: 19.707, baseline_rmse: 22.492, n_features: 233, n_rows: 321, start_year: 2015, train_quarters: 16, created_at: '2026-07-21' },
  FALLBACK_LATEST,
]

/* ---------------- what the latest run says ----------------
   Everything is derived from the run itself, so the page stays right whichever
   candidate wins and whether or not it kept any features. */
export type Verdict = {
  kind: 'abstains' | 'behind' | 'ahead'
  activeFeatures: number | null  // non-zero importances; null when the API sent none
  gap: number | null             // champion RMSE minus predict-0 (negative = better)
  nBeating: number               // candidates scoring under predict-0
  othersBeating: number          // same, champion excluded
  nCandidates: number
}

export function runVerdict(latest: TrainingRun): Verdict {
  const values = latest.feature_importance ? Object.values(latest.feature_importance) : []
  const activeFeatures = values.length ? values.filter(v => v !== 0).length : null
  const base = latest.baseline_rmse
  const scored = CANDIDATES
    .map(c => ({ name: c.name, rmse: latest[c.rmseKey] }))
    .filter((c): c is { name: string; rmse: number } => c.rmse != null)
  const beating = base != null ? scored.filter(c => c.rmse < base) : []
  const gap = base != null ? latest.best_rmse - base : null
  return {
    kind: activeFeatures === 0 ? 'abstains' : gap != null && gap < 0 ? 'ahead' : 'behind',
    activeFeatures,
    gap,
    nBeating: beating.length,
    othersBeating: beating.filter(c => c.name !== latest.best_model).length,
    nCandidates: scored.length,
  }
}

/* ---------------- helpers ---------------- */
export const pp = (v: number | null | undefined) => (v != null ? `${v.toFixed(2)}pp` : '—')

export function nextQuarterStart(): string {
  const now = new Date()
  const q = Math.floor(now.getMonth() / 3) + 1
  const y = now.getFullYear() + (q === 4 ? 1 : 0)
  return new Date(y, q === 4 ? 0 : q * 3, 1).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// Feature anatomy: classify every feature_importance key into its family
const MARKET_COLS = new Set(['price_start', 'price_end', 'volume_avg', 'stock_return', 'stock_return_lag1q'])
export function classify(k: string): 'weather' | 'yields' | 'market' | 'ticker' {
  if (k.startsWith('ticker_')) return 'ticker'
  if (k.startsWith('yield_')) return 'yields'
  if (MARKET_COLS.has(k)) return 'market'
  return 'weather'
}

export type Anatomy = {
  groups: Record<'weather' | 'yields' | 'market' | 'ticker', { n: number; mass: number }>
  total: number
  totalMass: number
}

export const GROUP_META = [
  { key: 'weather' as const, label: 'Weather', cls: 'bg-cyan' },
  { key: 'yields' as const, label: 'Crop yields', cls: 'bg-accent' },
  { key: 'market' as const, label: 'Market', cls: 'bg-warn' },
  { key: 'ticker' as const, label: 'Stock identity', cls: 'bg-ink-faint' },
]
