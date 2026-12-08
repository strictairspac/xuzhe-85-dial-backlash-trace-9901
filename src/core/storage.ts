import { meta } from './workspace'
import type { Handoff, Role, Snapshot, State } from './types'
import { runBasis } from './version'

const key = meta.slug + ':workspace:v1'
const roles: Role[] = ['operator', 'reviewer', 'reader']

/** 旧版浏览器数据没有版本字段，读入时补齐；旧演算与旧凭证因缺少依据版本而自动失效。 */
function normalize(data: unknown): State | undefined {
  if (!data || typeof data !== 'object') return
  const raw = data as Partial<State> & { stamp?: { n?: unknown; by?: unknown } }
  if (!Array.isArray(raw.items) || !Array.isArray(raw.runs) || !Array.isArray(raw.handoffs)) return
  if (!roles.includes(raw.role as Role)) return

  const runs: Snapshot[] = raw.runs.map(run => {
    const inputIds = Array.isArray(run.inputIds)
      ? run.inputIds
      : (run.inputs ?? []).map(input => String(input).split(' · ').at(-1) ?? '')
    const revision = typeof run.revision === 'string' ? run.revision : ''
    return {
      ...run,
      revision,
      revisionLabel: typeof run.revisionLabel === 'string' ? run.revisionLabel : '',
      recordCount: Number(run.recordCount) || 0,
      inputIds,
      basis: typeof run.basis === 'string' && run.basis ? run.basis : runBasis(revision, run.scenario, run.parameters, inputIds),
      key: typeof run.key === 'string' && run.key ? run.key : runBasis(revision, run.scenario, run.parameters, inputIds),
    }
  })

  const handoffs: Handoff[] = []
  const seen = new Set<string>()
  for (const handoff of raw.handoffs) {
    const run = runs.find(item => item.id === handoff.runId)
    const item: Handoff = {
      key: typeof handoff.key === 'string' && handoff.key ? handoff.key : run?.basis ?? 'legacy:' + handoff.runId,
      runId: handoff.runId,
      at: handoff.at,
      note: handoff.note,
      revision: typeof handoff.revision === 'string' ? handoff.revision : run?.revision ?? '',
      revisionLabel: typeof handoff.revisionLabel === 'string' ? handoff.revisionLabel : run?.revisionLabel ?? '',
      recordCount: Number(handoff.recordCount) || run?.recordCount || 0,
      basis: typeof handoff.basis === 'string' ? handoff.basis : run?.basis ?? '',
    }
    if (seen.has(item.key)) continue
    seen.add(item.key)
    handoffs.push(item)
  }

  return {
    items: raw.items,
    runs,
    handoffs,
    role: raw.role as Role,
    stamp: { n: Number(raw.stamp?.n) || 0, by: String(raw.stamp?.by ?? '') },
  }
}

export function readState(): State | undefined {
  try {
    return normalize(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

/** 另一窗口写入后立即刷新，避免长期显示旧读数。 */
export function watchState(onChange: () => void) {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: StorageEvent) => {
    if (event.key === key) onChange()
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}
