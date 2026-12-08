import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'backlash', label: '允许最大回程差', type: 'number', min: .1, max: 500, step: .1, unit: 'µm' },
  { key: 'repeat', label: '允许最大同向全距', type: 'number', min: .1, max: 500, step: .1, unit: 'µm' },
  { key: 'span', label: '允许最大残余量程偏差', type: 'number', min: .1, max: 500, step: .1, unit: 'µm' },
  { key: 'zero', label: '允许最大零位偏移', type: 'number', min: .1, max: 500, step: .1, unit: 'µm' },
]

export const scenarios: Scenario[] = [
  { name: '课堂借用档', description: '筛查旧表是否进入教学演示。', values: { backlash: 15, repeat: 3, span: 6, zero: 6 } },
  { name: '小位移辨读档', description: '按较严的重复性和回差限制找出问题点。', values: { backlash: 8, repeat: 1, span: 3, zero: 4 } },
  { name: '归零前对照', description: '允许较大的机械差，着重识别零位漂移。', values: { backlash: 18, repeat: 4, span: 8, zero: 2 } },
]
