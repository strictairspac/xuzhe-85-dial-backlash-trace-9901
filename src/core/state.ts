import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState, watchState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { basisText, isRunCurrent, readingVersion, runBasis, versionText } from './version'
import { meta } from './workspace'
import type { Handoff, Item, Parameters, Role, Snapshot, State } from './types'

const MAX_ATTEMPTS = 8
const lockName = 'workspace:' + meta.slug
const lockKey = lockName + ':mutex'
const LOCK_TTL = 3000

const empty = (): State => ({
  items: structuredClone(seedRecords),
  runs: [],
  handoffs: [],
  role: 'operator',
  stamp: { n: 0, by: '' },
})

const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/**
 * 无 Web Locks 时用站点存储做互斥：写入令牌后让出线程再回读，
 * 仍持有令牌者才进入临界区，避免两个窗口同时读改。
 */
async function acquireFallback() {
  const token = crypto.randomUUID()
  for (let spin = 0; spin < 100; spin += 1) {
    const held = localStorage.getItem(lockKey)
    const age = held ? Date.now() - Number(held.split(':')[0]) : Infinity
    if (!held || age > LOCK_TTL) {
      localStorage.setItem(lockKey, String(Date.now()) + ':' + token)
      await pause(0)
      if (localStorage.getItem(lockKey)?.endsWith(token)) {
        return () => {
          if (localStorage.getItem(lockKey)?.endsWith(token)) localStorage.removeItem(lockKey)
        }
      }
    }
    await pause(10 + Math.random() * 20)
  }
  return undefined
}

/** 优先用 Web Locks 让两个窗口串行提交；不支持时退回站点存储互斥。 */
async function withLock(task: () => string): Promise<string> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (locks?.request) return locks.request(lockName, task)
  const release = await acquireFallback()
  if (!release) return '保存冲突较多，请稍后重试；已录入的内容仍在本地。'
  try {
    return task()
  } finally {
    release()
  }
}

export function createWorkspace() {
  let memory: State = readState() ?? empty()
  const observers = new Set<() => void>()
  // 首次打开即落地样例，另一个窗口随后打开时读到同一批读数。
  if (!readState()) writeState(memory)

  function notify() {
    for (const refresh of observers) refresh()
  }

  function adopt() {
    memory = readState() ?? memory
    notify()
  }

  /**
   * 事务式提交：在锁内读取最新状态、应用改动并写回。
   * 每次同时写入递增提交戳，两个窗口读改同一批数据时后写者会察觉并重试，
   * 因此乙窗口保存时不会覆盖甲窗口新补录的读数。
   */
  function commit(apply: (base: State) => State | string): Promise<string> {
    return withLock(() => {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        const base = readState() ?? memory
        const next = apply(base)
        if (typeof next === 'string') {
          if (base !== memory) {
            memory = base
            notify()
          }
          return next
        }
        const stamp = { n: base.stamp.n + 1, by: crypto.randomUUID() }
        const error = writeState({ ...next, stamp })
        if (error) return error
        const check = readState()
        if (check && check.stamp.n === stamp.n && check.stamp.by === stamp.by) {
          memory = check
          notify()
          return ''
        }
      }
      return '保存冲突较多，请稍后重试；已录入的内容仍在本地。'
    })
  }

  /** 同一依据只保留一份演算；保留原 id 与首次演算时间，重试不新增。 */
  /** 同一依据只保留一份演算；重试沿用首次的 id 和演算时间。 */
  function upsertRun(base: State, run: Snapshot) {
    const existing = base.runs.find(item => item.key === run.key)
    const next = existing ? { ...run, id: existing.id, at: existing.at } : run
    return { ...base, runs: [next, ...base.runs.filter(item => item.key !== run.key)] }
  }

  return {
    state: () => memory,
    /** 立即从浏览器存储重读，用于另一窗口补录后手动刷新。 */
    refresh() {
      adopt()
    },
    subscribe(refresh: () => void) {
      observers.add(refresh)
      const stopWatch = watchState(adopt)
      return () => {
        observers.delete(refresh)
        stopWatch()
      }
    },
    role(role: Role) {
      return commit(base => ({ ...base, role }))
    },
    save(source: Item) {
      return commit(base => {
        if (base.role !== 'operator') return '当前身份仅可查看原始记录。'
        const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
        if (!item.name || !item.group) return '请填写记录名称和分组。'
        const error = validateFields(fields, item.values)
        if (error) return error
        if (!item.id) return { ...base, items: [...base.items, { ...item, id: crypto.randomUUID() }] }
        return { ...base, items: base.items.map(existing => (existing.id === item.id ? item : existing)) }
      })
    },
    remove(id: string) {
      return commit(base => {
        if (base.role !== 'operator') return '当前身份仅可查看原始记录。'
        return { ...base, items: base.items.filter(item => item.id !== id) }
      })
    },
    /** excluded 为界面上显式取消勾选的记录；其余一律按最新读数纳入。 */
    run(parameters: Parameters, scenario: string, excluded: string[]) {
      return commit(base => {
        if (base.role === 'reader') return '访客仅可查看已有结论。'
        const items = base.items.filter(item => !excluded.includes(item.id))
        if (!items.length) return '请至少选择一条记录。'
        const error = validateFields(controls, parameters)
        if (error) return error
        try {
          const version = readingVersion(base.items)
          const inputIds = items.map(item => item.id)
          const key = runBasis(version.hash, scenario, parameters, inputIds)
          const run: Snapshot = {
            id: crypto.randomUUID(),
            key,
            at: new Date().toISOString(),
            scenario,
            parameters: { ...parameters },
            inputs: items.map(item => item.name + ' · ' + item.id),
            result: evaluate(items, parameters),
            revision: version.hash,
            revisionLabel: version.label,
            recordCount: version.count,
            inputIds,
            basis: basisText({ revisionLabel: version.label, recordCount: version.count, inputIds }),
          }
          return upsertRun(base, run)
        } catch {
          return '演算未完成，请检查当前输入和参数。'
        }
      })
    },
    sign(runId: string, note: string) {
      return commit(base => {
        if (base.role !== 'reviewer') return '请切换到复核员后签发。'
        const run = base.runs.find(item => item.id === runId)
        if (!run) return '这份演算记录已经不存在。'
        const version = readingVersion(base.items)
        if (base.handoffs.some(handoff => handoff.runId === runId)) return ''
        if (!isRunCurrent(run, version)) return '读数已更新（现为 ' + versionText(version) + '），该演算已失效，请按最新读数重新演算后签发。'
        if (!note.trim()) return '请填写交接说明。'
        const handoff: Handoff = {
          key: run.key,
          runId: run.id,
          at: new Date().toISOString(),
          note: note.trim(),
          revision: run.revision,
          revisionLabel: run.revisionLabel,
          recordCount: run.recordCount,
          basis: run.basis,
        }
        return { ...base, handoffs: [handoff, ...base.handoffs] }
      })
    },
  }
}

export const workspace = createWorkspace()
