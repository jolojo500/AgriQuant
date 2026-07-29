export const CANDIDATE_COLORS = {
  ols:   'var(--color-danger)',
  lasso: 'var(--color-cyan)',
  rf:    'var(--color-accent)',
  xgb:   'var(--color-warn)',
  lgbm:  '#8A7BFF', // violet is the one data color with no theme token
} as const

/* OLS — one straight line through a noisy cloud */
export function OLSSketch() {
  const pts = [
    [16, 86], [28, 74], [40, 82], [54, 60], [66, 68], [80, 46],
    [94, 56], [108, 34], [122, 44], [138, 24], [152, 34], [168, 16],
  ]
  return (
    <svg viewBox="0 0 200 110" className="w-full">
      <line x1="10" y1="100" x2="192" y2="100" stroke="var(--color-line-strong)" />
      <line x1="10" y1="100" x2="10" y2="6" stroke="var(--color-line-strong)" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3" fill="var(--color-ink-faint)" />
      ))}
      <line x1="14" y1="94" x2="182" y2="12" stroke={CANDIDATE_COLORS.ols} strokeWidth="2" />
    </svg>
  )
}

/* Lasso — a field of coefficients taxed to zero, a handful survive */
export function LassoSketch() {
  const survivors = new Set([4, 11, 19, 26, 31, 37])
  return (
    <svg viewBox="0 0 200 110" className="w-full">
      <line x1="8" y1="94" x2="192" y2="94" stroke="var(--color-line-strong)" />
      {Array.from({ length: 40 }, (_, i) => {
        const alive = survivors.has(i)
        return (
          <rect
            key={i}
            x={10 + i * 4.5}
            y={alive ? 22 : 86}
            width="2.5"
            height={alive ? 72 : 8}
            fill={alive ? CANDIDATE_COLORS.lasso : 'var(--color-ink-faint)'}
            opacity={alive ? 1 : 0.85}
          />
        )
      })}
    </svg>
  )
}

/* Random Forest — a row of shallow trees, their votes averaged */
export function RFSketch() {
  const roots = [28, 62, 96, 130, 164]
  return (
    <svg viewBox="0 0 200 110" className="w-full">
      {roots.map(x => (
        <g key={x}>
          <circle cx={x} cy={16} r="3" fill={CANDIDATE_COLORS.rf} />
          <line x1={x} y1={18} x2={x - 8} y2={32} stroke="var(--color-ink-muted)" />
          <line x1={x} y1={18} x2={x + 8} y2={32} stroke="var(--color-ink-muted)" />
          <circle cx={x - 8} cy={34} r="2.5" fill="var(--color-ink-muted)" />
          <circle cx={x + 8} cy={34} r="2.5" fill="var(--color-ink-muted)" />
          <line x1={x - 8} y1={36} x2={x - 13} y2={48} stroke="var(--color-ink-faint)" />
          <line x1={x - 8} y1={36} x2={x - 3} y2={48} stroke="var(--color-ink-faint)" />
          <line x1={x + 8} y1={36} x2={x + 3} y2={48} stroke="var(--color-ink-faint)" />
          <line x1={x + 8} y1={36} x2={x + 13} y2={48} stroke="var(--color-ink-faint)" />
          {[x - 13, x - 3, x + 3, x + 13].map(lx => (
            <circle key={lx} cx={lx} cy={50} r="2" fill="var(--color-ink-faint)" />
          ))}
          <line x1={x} y1={56} x2={100} y2={84} stroke="var(--color-line-strong)" strokeDasharray="2 3" />
        </g>
      ))}
      <rect x="58" y="86" width="84" height="12" rx="2" fill={CANDIDATE_COLORS.rf} />
      <text x="100" y="95" textAnchor="middle" fontSize="7.5" fontFamily="Space Mono" fill="var(--color-canvas)">
        average
      </text>
    </svg>
  )
}

/* XGBoost — each new tree shrinks the remaining error */
export function XGBSketch() {
  const bars = [72, 48, 32, 21, 14, 9]
  return (
    <svg viewBox="0 0 200 110" className="w-full">
      <line x1="12" y1="96" x2="190" y2="96" stroke="var(--color-line-strong)" />
      {bars.map((h, i) => (
        <rect
          key={i}
          x={18 + i * 28}
          y={96 - h}
          width="16"
          height={h}
          rx="2"
          fill={CANDIDATE_COLORS.xgb}
          opacity={1 - i * 0.12}
        />
      ))}
      <text x="100" y="108" textAnchor="middle" fontSize="7.5" fontFamily="Space Mono" fill="var(--color-ink-faint)">
        error left after each tree →
      </text>
    </svg>
  )
}

/* LightGBM — leaf-wise growth: always split where the error is largest */
export function LGBMSketch() {
  const splits: [number, number][] = [[100, 14], [70, 34], [50, 54], [36, 74]]
  const leaves: [number, number][] = [[130, 34], [90, 54], [64, 74], [26, 94], [46, 94]]
  return (
    <svg viewBox="0 0 200 110" className="w-full">
      <g stroke="var(--color-ink-muted)" fill="none">
        <path d="M100 14 L70 34 M100 14 L130 34" />
        <path d="M70 34 L50 54 M70 34 L90 54" />
        <path d="M50 54 L36 74 M50 54 L64 74" />
        <path d="M36 74 L26 94 M36 74 L46 94" />
      </g>
      {splits.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" fill={CANDIDATE_COLORS.lgbm} />
      ))}
      {leaves.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" fill="var(--color-ink-faint)" />
      ))}
    </svg>
  )
}

/* Walk-forward — the training window grows, the next quarter is predicted blind */
export function WalkForwardSketch() {
  const rows = [4, 5, 6, 7]
  const cell = 19
  const gap = 3.5
  return (
    <svg viewBox="0 0 200 110" className="w-full">
      {rows.map((n, r) => (
        <g key={r} transform={`translate(10 ${6 + r * 26})`}>
          {Array.from({ length: 8 }, (_, c) => (
            <rect
              key={c}
              x={c * (cell + gap)}
              width={cell}
              height="16"
              rx="2"
              fill={c < n ? 'var(--color-accent)' : c === n ? 'var(--color-cyan)' : 'var(--color-line)'}
              opacity={c < n ? 0.5 : 1}
            />
          ))}
        </g>
      ))}
    </svg>
  )
}
