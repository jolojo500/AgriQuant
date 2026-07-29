// Chart components for the Model page — Recharts wiring plus the site-styled
// tooltips. Each component renders its own bordered card; the page supplies
// the eyebrow/caption text around them.
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { CANDIDATE_COLORS } from '../../components/ModelSketches'
import { CANDIDATES, pp, type CandidateKey } from './content'

export const AXIS_TICK = { fill: 'var(--color-ink-muted)', fontSize: 10, fontFamily: 'Space Mono' }

export type BakeRow = {
  key: CandidateKey
  name: string
  rmse: number
  color: string
  isChamp: boolean
  vsBase: number | null
  label: string
}

export type RaceRow = {
  run: string
  ols: number | null
  lasso: number | null
  rf: number | null
  xgb: number | null
  lgbm: number | null
  base: number | null
}

const NAME_BY_KEY: Record<string, string> = {
  ols: 'OLS', lasso: 'Lasso', rf: 'Random Forest', xgb: 'XGBoost', lgbm: 'LightGBM', base: 'predict-0 baseline',
}

/* ---------------- tooltips (styled like the site's cards) ---------------- */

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

/* ---------------- charts ---------------- */

export function BakeOffChart({ bake, baseline }: { bake: BakeRow[]; baseline: number | null }) {
  return (
    <div className="border border-line rounded-lg bg-surface/40 p-4">
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={bake} layout="vertical" margin={{ top: 4, right: 52, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-line)" horizontal={false} />
          <XAxis type="number" domain={[0, (max: number) => Math.ceil(max + 4)]} tick={AXIS_TICK}
            tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tickFormatter={(v: number) => `${v}`} />
          <YAxis type="category" dataKey="name" width={98} tick={AXIS_TICK} tickLine={false} axisLine={false} />
          {baseline != null && (
            <ReferenceLine x={baseline} stroke="var(--color-ink-faint)" strokeDasharray="4 4" />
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
  )
}

export function RaceChart({ race }: { race: RaceRow[] }) {
  return (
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
  )
}

export function ImportanceChart({ data }: { data: { name: string; value: number }[] }) {
  return (
    <div className="border border-line rounded-lg bg-surface/40 p-4">
      <ResponsiveContainer width="100%" height={data.length * 24 + 20}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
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
  )
}
