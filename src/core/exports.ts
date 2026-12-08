import type { Handoff, Item, Snapshot } from './types'
import { meta } from './workspace'
import { readingVersion, versionText } from './version'
import type { ReadingVersion } from './version'

export type ExportCheck = 'ready' | 'unsigned' | 'stale' | 'gone'

/** 导出前校验：凭证必须对应现存的演算，且仍与当前读数版本一致。 */
export function handoffStatus(run: Snapshot | undefined, handoff: Handoff | undefined, items: Item[]): ExportCheck {
  if (!run) return 'gone'
  if (!handoff) return 'unsigned'
  const version = readingVersion(items)
  if (!handoff.revision || handoff.revision !== version.hash) return 'stale'
  return 'ready'
}

export function staleMessage(handoff: Handoff | undefined, version: ReadingVersion) {
  return '该凭证签发于读数版 ' + (handoff?.revisionLabel || '未知') + '，当前已是 ' + versionText(version) + '，旧单已失效，请按最新读数重新演算并签发。'
}

export function exportHandoff(run: Snapshot, handoff: Handoff, version: ReadingVersion) {
  const text = JSON.stringify(
    { workspace: meta.title, run, handoff, readingVersion: version, validAtExport: true },
    null,
    2,
  )
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-' + version.label + '-' + handoff.runId.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
