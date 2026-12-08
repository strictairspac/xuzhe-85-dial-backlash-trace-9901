import type { Item, Parameters, Result } from '../core/types'

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const range = (values: number[]) => Math.max(...values) - Math.min(...values)
const format = (value: number) => value.toFixed(1) + ' µm'

export function evaluate(items: Item[], parameters: Parameters): Result {
  const byPosition = new Map<number, Item[]>()
  for (const item of items) {
    const position = Number(item.values.position)
    const sample = byPosition.get(position) ?? []
    sample.push(item)
    byPosition.set(position, sample)
  }
  const paired = [...byPosition].sort(([a], [b]) => a - b).map(([position, samples]) => {
    const up = samples.map(item => Number(item.values.up))
    const down = samples.map(item => Number(item.values.down))
    return { position, count: samples.length, center: (mean(up) + mean(down)) / 2,
      difference: mean(down) - mean(up), upRange: range(up), downRange: range(down) }
  })
  const zero = paired.find(entry => entry.position === 0)?.center
  const limit = Number(parameters.backlash)
  const rows = paired.map(entry => {
    const { position, count, center, difference, upRange, downRange } = entry
    const residual = zero === undefined ? undefined : center - zero - position
    const issues = [
      Math.abs(difference) > limit && '回差超限',
      Math.max(upRange, downRange) > Number(parameters.repeat) && '同向离散超限',
      residual !== undefined && Math.abs(residual) > Number(parameters.span) && '修正后量程偏差超限',
      position === 0 && Math.abs(center) > Number(parameters.zero) && '零位偏移超限',
    ].filter(Boolean)
    return { ...entry, residual, issues, uncertain: count < 2 }
  })
  const review = rows.filter(entry => entry.issues.length || entry.uncertain).length
  return {
    headline: !items.length ? '等待往返读数' : review ? `${review} 处刻度需复核` : zero === undefined ? '请补录零位' : '本轮量具达到课堂借用条件',
    summary: '柱图为回行减上行，保留偏差方向。参考线标记正向回差上限，负值按相同绝对值限制。' + (zero === undefined ? '缺少零位，因此未计算残余量程偏差。' : ''),
    metrics: [
      { label: '零位偏移', value: zero === undefined ? '待测' : format(zero), detail: `限值 ±${parameters.zero} µm` },
      { label: '最大绝对回差', value: format(Math.max(0, ...rows.map(entry => Math.abs(entry.difference)))), detail: `限值 ${format(limit)}` },
      { label: '最大同向全距', value: format(Math.max(0, ...rows.map(entry => Math.max(entry.upRange, entry.downRange)))), detail: '相同设定点按方向独立统计' },
      { label: '需复核刻度', value: `${review} / ${rows.length}`, detail: '含只有一轮的刻度点' },
    ],
    findings: rows.map(({ position, residual, count, upRange, downRange, issues, uncertain }) => ({
      id: `point-${position}`, title: format(position),
      detail: `${count} 轮 · 上行全距 ${format(upRange)} · 回行全距 ${format(downRange)} · 量程偏差 ${residual === undefined ? '待补零点' : format(residual)}`,
      value: issues.join('、') || (uncertain ? '仅一轮，需补读' : '通过'),
      tone: issues.length || uncertain ? 'warn' : 'good',
    })),
    plot: {
      title: '各设定点的有符号回差', unit: 'µm', variant: 'bars',
      marks: rows.map(({ position, difference }) => ({ label: format(position), value: difference, limit })),
    },
  }
}
