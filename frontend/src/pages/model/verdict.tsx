// The plain-language reading of the latest training run, shown above the charts.
// Three states, all derived from the run (see runVerdict in content.ts):
//   abstains - the champion kept no feature and predicts the average for every stock
//   behind   - the champion uses features but does not beat predict-0
//   ahead    - the champion beats predict-0
import type { TrainingRun } from '../../types'
import { pp, type Verdict } from './content'

export function RunVerdict({ latest, verdict }: { latest: TrainingRun; verdict: Verdict }) {
  const { kind, gap, nBeating, othersBeating, nCandidates } = verdict
  if (kind !== 'abstains' && gap == null) return null // old runs without a baseline: nothing to compare to

  const best = latest.best_model
  const absGap = gap != null ? Math.abs(gap).toFixed(2) : null
  const body = 'font-display text-[0.85rem] text-ink-muted leading-relaxed max-w-[760px]'

  return (
    <section className={`border rounded-lg bg-surface/40 p-6 mb-10 ${kind === 'ahead' ? 'border-line' : 'border-warn/40'}`}>
      <p className={`font-mono text-[0.7rem] tracking-[0.12em] m-0 mb-2 ${kind === 'ahead' ? 'text-accent' : 'text-warn'}`}>
        What run #{latest.id} says
      </p>

      {kind === 'abstains' && (
        <>
          <h3 className="font-display font-semibold text-[1.05rem] text-ink mt-0 mb-3">
            {best} won this run with every feature switched off
          </h3>
          <p className={`${body} mt-0 mb-3`}>
            {best} drops any feature that does not earn its place on unseen quarters. Usually a
            handful survive. On this run none of the {latest.n_features} did, so what is left
            predicts the average past return, the same number for every stock. That is why the
            Stocks page shows identical forecasts right now. Nothing is broken, and it can change
            at the next retrain if a feature starts paying for itself.
          </p>
          <p className={`${body} m-0`}>
            It still took the title because the bake-off rewards the lowest error, and "about
            average" was the lowest{gap != null && (
              <>: {pp(latest.best_rmse)} against {pp(latest.baseline_rmse)} for always predicting
              0%, a gap of {absGap}pp that is small enough to be luck</>
            )}. {othersBeating === 0
              ? 'None of the candidates that do use the features beats that baseline.'
              : `${othersBeating} of the candidates that do use the features also ${othersBeating === 1 ? 'scores' : 'score'} under that baseline.`}{' '}
            Read together, this run found no weather or yield signal strong enough to bet on, and
            the champion reports that instead of dressing noise up as a forecast. The method tab
            explains why the data makes this hard.
          </p>
        </>
      )}

      {kind === 'behind' && (
        <>
          <h3 className="font-display font-semibold text-[1.05rem] text-ink mt-0 mb-3">
            {best} won the bake-off but does not beat predicting nothing
          </h3>
          <p className={`${body} m-0`}>
            {best} had the lowest error of the {nCandidates} candidates at {pp(latest.best_rmse)},
            yet always predicting 0% scores {pp(latest.baseline_rmse)} on the same quarters. Its
            forecasts are the best the candidates can offer this run, not evidence of an edge.
            The method tab explains why the data makes this hard.
          </p>
        </>
      )}

      {kind === 'ahead' && (
        <>
          <h3 className="font-display font-semibold text-[1.05rem] text-ink mt-0 mb-3">
            {best} finishes {absGap}pp ahead of predicting nothing
          </h3>
          <p className={`${body} m-0`}>
            {best} scored {pp(latest.best_rmse)} against {pp(latest.baseline_rmse)} for always
            predicting 0%, and {nBeating} of {nCandidates} candidates finished under that bar.
            On a test this short, gaps under about one point have been indistinguishable from
            luck, so the size of the lead matters more than its existence.
          </p>
        </>
      )}
    </section>
  )
}
