// The three tab panels of the Model page. Purely presentational — every piece
// of data arrives via props, computed once in Model.tsx.
import type { TrainingRun } from '../../types'
import { CANDIDATE_COLORS, WalkForwardSketch } from '../../components/ModelSketches'
import { CANDIDATES, GROUP_META, NOTES, pp, type Anatomy, type Candidate, type CandidateKey, type Verdict } from './content'
import { ImportanceChart } from './charts'

export function CandidatesTab({ latest, nCandidates, rankOf, verdict }: {
  latest: TrainingRun
  nCandidates: number
  rankOf: (key: CandidateKey) => number | null
  verdict: Verdict | null
}) {
  return (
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
                  {rank != null && <span className="text-ink-faint"> · #{rank} of {nCandidates}</span>}
                </p>
                {/* Only the champion's importances are stored, so only it can report this */}
                {isChamp && c.sparse && verdict?.activeFeatures != null && (
                  <p className="m-0">
                    <span className="text-ink-faint">THIS RUN&nbsp;&nbsp;&nbsp;</span>
                    <span className="text-ink-muted">
                      {verdict.activeFeatures === 0
                        ? `all ${latest.n_features} features turned off, predicts the average`
                        : `${verdict.activeFeatures} of ${latest.n_features} features kept`}
                    </span>
                  </p>
                )}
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
  )
}

export function FeaturesTab({ latest, anatomy, top15, nTickers, quartersEach, champion }: {
  latest: TrainingRun
  anatomy: Anatomy | null
  top15: { name: string; value: number }[]
  nTickers: number | null
  quartersEach: number | null
  champion: Candidate | undefined
}) {
  // No importance at all = the champion kept no feature (see the verdict at the top of the page)
  const noImportance = anatomy != null && anatomy.groups.weather.mass + anatomy.groups.yields.mass
    + anatomy.groups.market.mass + anatomy.groups.ticker.mass === 0
  const share = (keys: ('weather' | 'yields' | 'market' | 'ticker')[], by: 'n' | 'mass') =>
    anatomy
      ? Math.round((keys.reduce((s, k) => s + anatomy.groups[k][by], 0) / (by === 'n' ? anatomy.total : anatomy.totalMass)) * 100)
      : 0
  const linear = champion?.family.includes('linear') ?? false
  // Real identity columns of this run, so the example never names a stock that left the universe
  const idCols = Object.keys(latest.feature_importance ?? {}).filter(k => k.startsWith('ticker_')).sort().slice(0, 2)
  const idExample = idCols.length === 2 ? `${idCols[0]}, ${idCols[1]}` : 'ticker_CALM, ticker_LNN'
  return (
    <section className="flex flex-col gap-8">
      <p className="font-display text-[0.85rem] text-ink-muted leading-relaxed m-0 max-w-[720px]">
        The model sees each stock-quarter as a row of {latest.n_features} numbers. Most describe
        the physical world: a full quarter of weather over ten growing regions from Iowa to
        Punjab, and how each country's crops yielded. The rest describe the market: price
        level, volume and last quarter's return. How much of all that the champion actually
        uses changes from run to run, and the charts below show it for the latest one.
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
            per stock — {idExample}, and so on — so it can tell stocks apart. The
            shared model learns weather-to-market relationships from everyone's history at once,
            while the identity columns let it carve out per-stock behavior where a stock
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
            ] as const).filter(([label]) => !(noImportance && label !== 'By count')).map(([label, frac, fmt]) => (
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
              {noImportance
                ? `There is no importance bar for this run: ${latest.best_model} turned every one of these features off, so none of them carries any weight in the current forecasts. It can happen, and the verdict at the top of the page explains what it means.`
                : `Weather and yields are ${share(['weather', 'yields'], 'n')}% of the columns and carry ${share(['weather', 'yields'], 'mass')}% of the importance in ${latest.best_model}; market history and stock identity carry the other ${share(['market', 'ticker'], 'mass')}%. When the two bars disagree, the second one is the champion's own opinion of where the usable signal is.`}
            </p>
          </div>
        </div>
      ) : (
        <p className="font-mono text-[0.72rem] text-ink-faint m-0">
          Feature anatomy and importance need the live API — the offline sample carries no importance data.
        </p>
      )}

      {top15.length > 0 && !noImportance && (
        <div>
          <p className="font-mono text-[0.7rem] text-accent tracking-[0.12em] m-0 mb-2">What the champion actually looks at</p>
          <p className="font-display text-[0.78rem] text-ink-muted leading-relaxed mt-0 mb-3 max-w-[720px]">
            Top 15 of {latest.n_features} features by importance — {linear
              ? 'the size of the coefficient each one kept after standardizing.'
              : 'the share of the trees\' decisions each one participates in.'} "Important" means
            used by the model, not causal.
          </p>
          <ImportanceChart data={top15} />
        </div>
      )}
    </section>
  )
}

export function MethodTab({ verdict }: { verdict: Verdict | null }) {
  // The closing line of the hypothesis follows the latest run instead of a fixed claim
  const outcome = !verdict || (verdict.kind !== 'abstains' && verdict.gap == null)
    ? 'The notes below spell out how much the evidence can carry.'
    : verdict.kind === 'ahead'
      ? `On the latest run the champion finishes ${Math.abs(verdict.gap ?? 0).toFixed(2)}pp ahead of that do-nothing model, and the notes below spell out how much weight a lead of that size can carry.`
      : 'On the latest run nothing separates from that do-nothing model, and the notes below spell out why, and what would have to change.'
  return (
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
          and there is signal. {outcome}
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
  )
}
