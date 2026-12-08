import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'position', label: '量块设定值', type: 'number', min: 0, max: 50000, step: .1, unit: 'µm' },
  { key: 'up', label: '上行表读数', type: 'number', min: -1000, max: 52000, step: .1, unit: 'µm' },
  { key: 'down', label: '回行表读数', type: 'number', min: -1000, max: 52000, step: .1, unit: 'µm' },
]
export const seedRecords: Item[] = [
  { id: 'Q01', name: '零位·首轮', group: '第一轮', values: { position: 0, up: 4, down: 6 }, note: '下行返回到机械夹具零位。' },
  { id: 'Q02', name: '半毫米·首轮', group: '第一轮', values: { position: 500, up: 503.2, down: 508.8 }, note: '从零位连续推进。' },
  { id: 'Q03', name: '整毫米·首轮', group: '第一轮', values: { position: 1000, up: 1001, down: 1014 }, note: '夹具夹头间隙记于旁表。' },
  { id: 'Q04', name: '两毫米·首轮', group: '第一轮', values: { position: 2000, up: 2004, down: 2012 }, note: '最高读数经反向后再稳定。' },
  { id: 'Q05', name: '零位·复读', group: '第二轮', values: { position: 0, up: 3.8, down: 5.8 }, note: '换同一人读数。' },
  { id: 'Q06', name: '半毫米·复读', group: '第二轮', values: { position: 500, up: 502.4, down: 509.2 }, note: '确认读数取一致视线。' },
  { id: 'Q07', name: '整毫米·复读', group: '第二轮', values: { position: 1000, up: 1002.8, down: 1016 }, note: '回程转向时无肉眼停滞。' },
  { id: 'Q08', name: '两毫米·复读', group: '第二轮', values: { position: 2000, up: 2006, down: 2013.4 }, note: '放松拨杆后读数。' },
]
