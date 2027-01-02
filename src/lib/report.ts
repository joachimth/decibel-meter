import type { SavedSession } from './sessions'
import { deliverFile, formatElapsed, formatLength, formatTimestampForFile } from './export'
import { fmt, locale, t } from './i18n'
import { byPeriod, findEvents, PERIOD_LABELS } from './analysis'
import { toSeries } from './series'

const W = 1080
const H = 1350
const LINE = 44
const MAX_LINES = 6
const M = 72
const FONT = 'system-ui, -apple-system, sans-serif'

export type ReportData = Pick<
  SavedSession,
  'name' | 'note' | 'startTs' | 'endTs' | 'elapsedMs' | 'samples' | 'min' | 'max' | 'avg' | 'peak' | 'stats' | 'settings' | 'markers'
>

/** One picture with the result, easy to send to a landlord, a neighbour or a boss. */
export function drawReport(canvas: HTMLCanvasElement, s: ReportData): void {
  const loudest = findEvents(s.samples)
    .sort((a, b) => b.max - a.max)
    .slice(0, MAX_LINES)
    .sort((a, b) => a.start - b.start)
  const notes = (s.markers ?? []).filter((m) => m.text).slice(0, MAX_LINES)
  const periods = byPeriod(s.samples)
  const sections = [loudest.length, notes.length, periods.length > 1 ? periods.length : 0].filter((n) => n > 0)
  const extra = sections.reduce((sum, n) => sum + n * LINE + 90, 0)
  canvas.width = W
  canvas.height = H + extra
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No canvas')
  const text = (str: string, x: number, y: number, size: number, color: string, weight = 400, maxWidth = W - M - x) => {
    ctx.font = `${weight} ${size}px ${FONT}`
    ctx.fillStyle = color
    ctx.fillText(str, x, y, maxWidth)
  }
  const ink = '#0f172a'
  const grey = '#475569'
  const w = s.settings.weighting

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H + extra)
  text(s.name, M, 120, 52, ink, 700)
  const time = (ms: number) => new Date(ms).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  const date = new Date(s.startTs).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })
  text(`${date}, ${time(s.startTs)}–${time(s.endTs)} · ${t('measured {time}', { time: formatElapsed(s.elapsedMs) })}`, M, 172, 30, grey)
  if (s.note) text(s.note, M, 218, 30, grey)

  text(`${fmt(s.avg)} dB(${w})`, M, 370, 120, ink, 700)
  text(t('Average level (L{w}eq)', { w }), M, 420, 30, grey)

  const cells: [string, string][] = [
    [t('Min'), fmt(s.min)],
    [t('Max'), fmt(s.max)],
  ]
  if (s.stats) cells.push(['L10', fmt(s.stats.l10)], ['L90', fmt(s.stats.l90)], ['LCpeak', fmt(s.peak)])
  cells.forEach(([label, value], i) => {
    const x = M + i * 190
    text(value, x, 520, 48, ink, 700, 175)
    text(label, x, 558, 26, grey, 400, 175)
  })

  // Graph
  const [gx, gy, gw, gh] = [M + 60, 620, W - 2 * M - 60, 440]
  const { minDisplay: lo, maxDisplay: hi } = s.settings
  const span = Math.max(1, s.endTs - s.startTs)
  const px = (ms: number) => gx + Math.max(0, Math.min(1, (ms - s.startTs) / span)) * gw
  const py = (db: number) => gy + gh - ((Math.max(lo, Math.min(hi, db)) - lo) / (hi - lo)) * gh
  for (let i = 0; i <= 4; i++) {
    const db = lo + ((hi - lo) * i) / 4
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(gx, py(db), gw, 2)
    text(String(Math.round(db)), M, py(db) + 9, 26, grey, 400, 56)
  }
  for (const stretch of toSeries(s.samples, 600)) {
    ctx.beginPath()
    stretch.forEach((p) => ctx.lineTo(px(p.t), py(p.max)))
    ;[...stretch].reverse().forEach((p) => ctx.lineTo(px(p.t), py(p.db)))
    ctx.fillStyle = '#bae6fd'
    ctx.fill()
    ctx.beginPath()
    stretch.forEach((p) => ctx.lineTo(px(p.t), py(p.db)))
    ctx.strokeStyle = '#0369a1'
    ctx.lineWidth = 3
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
  text(time(s.startTs), gx, gy + gh + 40, 26, grey)
  ctx.textAlign = 'right'
  text(time(s.endTs), gx + gw, gy + gh + 40, 26, grey, 400, 300)
  ctx.textAlign = 'left'

  let top = 1180
  const section = (title: string, lines: [string, string][]) => {
    if (lines.length === 0) return
    text(title, M, top, 30, ink, 700)
    lines.forEach(([left, right], i) => {
      text(left, M, top + (i + 1) * LINE, 28, ink, 400, 260)
      text(right, M + 280, top + (i + 1) * LINE, 28, grey)
    })
    top += lines.length * LINE + 90
  }
  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  section(
    t('Sounds that stood out'),
    loudest.map((e) => [
      clock(e.start),
      `${t('max {db}', { db: fmt(e.max) })} dB · ${formatLength(e.end - e.start)}`,
    ]),
  )
  section(t('Notes'), notes.map((m) => [clock(m.t), m.text]))
  if (periods.length > 1) {
    section(
      t('Through the day'),
      periods.map((p) => [
        t(PERIOD_LABELS[p.name]),
        t('Average {avg} · max {max} · background {bg} dB', { avg: fmt(p.avg), max: fmt(p.max), bg: fmt(p.background) }),
      ]),
    )
  }

  const { calibrationOffset: offset, responseTime } = s.settings
  text(
    `${t('Weighting {w}', { w })} · ${t('response {r}', { r: t(responseTime) })} · ${
      offset === 0 ? t('not calibrated') : t('calibrated {db} dB', { db: `${offset > 0 ? '+' : ''}${fmt(offset)}` })
    }`,
    M,
    1190 + extra,
    28,
    ink,
  )
  text(t('Measured with a phone or computer, not an approved sound level meter.'), M, 1234 + extra, 28, grey)
  text(t('The result is a guide and can be several dB off.'), M, 1272 + extra, 28, grey)
}

export async function shareReport(s: ReportData): Promise<void> {
  const canvas = document.createElement('canvas')
  drawReport(canvas, s)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (blob) await deliverFile(blob, `decibel_${formatTimestampForFile(s.startTs)}.png`, 'image/png')
}
