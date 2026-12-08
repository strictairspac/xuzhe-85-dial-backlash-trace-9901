<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff, handoffStatus, staleMessage } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { readingVersion, versionText } from '../core/version'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const runs = computed(() => app.state.runs)
const run = computed(() => runs.value.find(row => row.id === selected.value) ?? runs.value[0])
const version = computed(() => readingVersion(app.state.items))
const handoff = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const status = computed(() => handoffStatus(run.value, handoff.value, app.state.items))
const current = computed(() => Boolean(run.value) && run.value!.revision === version.value.hash)
const signed = computed(() => status.value === 'ready')
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function reload() {
  workspace.refresh()
  error.value = ''
}
async function sign() {
  error.value = run.value ? await workspace.sign(run.value.id, note.value) : ''
}
async function rerun() {
  if (!run.value) return
  error.value = await workspace.run({ ...run.value.parameters }, run.value.scenario, [])
  selected.value = ''
}
function download() {
  if (!run.value || !handoff.value) return
  exportHandoff(run.value, handoff.value, version.value)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <p class="basis-line" data-testid="handoff-version">当前{{ versionText(version) }} · 签发与导出均以此版读数为依据，读数更新后旧单自动失效。</p>
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><div class="actions"><h2>演算历史</h2><AppButton @click="reload">刷新读数</AppButton></div><div class="run-list">
          <button v-for="row in runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong>
            <small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入 · 读数版 {{ row.revisionLabel || '未记录' }}</small>
            <StatusPill :tone="row.revision === version.hash ? 'good' : 'warn'">{{ row.revision === version.hash ? '依据现行读数' : '旧版读数，已失效' }}</StatusPill>
          </button>
        </div></section>
        <section class="panel" data-testid="handoff-panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : status === 'stale' ? 'warn' : 'neutral'">{{ signed ? '已签发' : status === 'stale' ? '旧单失效' : '待签发' }}</StatusPill></div>
          <p class="basis-line">{{ run.basis }}</p>
          <p v-if="!signed && !current" class="feedback" role="alert">该演算按读数版 {{ run.revisionLabel || '未记录' }} 计算，当前{{ versionText(version) }}，无法签发。请刷新后按最新读数重新演算。</p>
          <p v-else-if="handoff && !signed" class="feedback" role="alert">{{ staleMessage(handoff, version) }}</p>
          <div v-if="!current" class="actions action-row"><AppButton primary :disabled="app.state.role === 'reader'" @click="rerun">按最新读数重新演算</AppButton></div>
          <template v-if="current">
            <p v-if="signed && handoff" class="signed-note">{{ handoff.note }}<br /><small>{{ rowTime(handoff.at) }} · {{ handoff.basis || run.basis }}</small></p>
            <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
            <div class="actions action-row">
              <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="sign">{{ meta.handoff }}</AppButton>
              <AppButton :disabled="!signed || app.state.role === 'reader'" @click="download">导出交接单</AppButton>
            </div>
            <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
          </template>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
