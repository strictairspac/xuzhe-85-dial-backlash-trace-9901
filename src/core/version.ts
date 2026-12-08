import type { Handoff, Item, Parameters, Snapshot } from './types'

export type ReadingVersion = { hash: string; label: string; count: number }

/** 32-bit FNV-1a，稳定且不依赖运行顺序，两个窗口对同一批读数应得到同一版本号。 */
function fingerprint(text: string) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function canonicalItems(items: Item[]) {
  const rows = items
    .map(item => [item.id, item.name, item.group, item.values.position, item.values.up, item.values.down, item.note])
    .sort((left, right) => String(left[0]).localeCompare(String(right[0]))
  )
  return JSON.stringify(rows)
}

/** 整批读数的内容指纹：增删改任何一条都会得到新版本。 */
export function readingVersion(items: Item[]): ReadingVersion {
  const hash = fingerprint(canonicalItems(items))
  return { hash, label: 'R-' + hash.slice(0, 6), count: items.length }
}

export function versionText(version: ReadingVersion) {
  return '读数版 ' + version.label + ' · 全量 ' + version.count + ' 条'
}

/** 同一批读数、同一方案、同一参数和同一组入选记录才视为同一份提交。 */
export function runBasis(revision: string, scenario: string, parameters: Parameters, inputIds: string[]) {
  const ordered = Object.keys(parameters)
    .sort()
    .map(key => [key, parameters[key]])
  return fingerprint(JSON.stringify([revision, scenario, ordered, [...inputIds].sort()]))
}

export function isRunCurrent(run: Snapshot, version: ReadingVersion) {
  return Boolean(run.revision) && run.revision === version.hash
}

export function isHandoffCurrent(handoff: Handoff, version: ReadingVersion) {
  return Boolean(handoff.revision) && handoff.revision === version.hash
}

export function basisText(basis: { revisionLabel: string; recordCount: number; inputIds: string[] }) {
  return '依据读数版 ' + (basis.revisionLabel || '未记录') + ' · 全量 ' + basis.recordCount + ' 条，纳入 ' + basis.inputIds.length + ' 条'
}
