import { describe, expect, test, vi } from 'vitest'
import { classifyError } from '../../src/domain/errors/classify'
import { classifyData } from '../../src/domain/errors/data'
import { classifyGeometry } from '../../src/domain/errors/geometry'
import type { Item } from '../../src/domain/types'

// Spec §10 / §13.1: classifyError hands geometry and data items to their strand files; a non-null result wins.
vi.mock('../../src/domain/errors/geometry', () => ({ classifyGeometry: vi.fn(() => null) }))
vi.mock('../../src/domain/errors/data', () => ({ classifyData: vi.fn(() => null) }))

const base: Item = {
  id: 'g', skillId: 'place-value', format: 'symbolic', prompt: '', speak: '',
  answer: { kind: 'decimal', units: 24, places: 0 }, seed: 1, templateId: 'g',
}
const geo: Item = { ...base, geoOperands: { figure: 'rectangle', ask: 'area', dims: { l: 6, w: 4 } } }
const data: Item = { ...base, dataOperands: { ask: 'mean', values: [20, 24, 28] } }

describe('classifyError strand dispatch', () => {
  test('a geometry item is offered to classifyGeometry, and its answer wins', () => {
    vi.mocked(classifyGeometry).mockReturnValueOnce('formula')
    expect(classifyError(geo, '20')).toBe('formula')
    expect(classifyGeometry).toHaveBeenLastCalledWith(geo, '20')
  })
  test('a data item is offered to classifyData, and its answer wins', () => {
    vi.mocked(classifyData).mockReturnValueOnce('misread')
    expect(classifyError(data, '28')).toBe('misread')
    expect(classifyData).toHaveBeenLastCalledWith(data, '28')
  })
  test('null from the strand file falls through to the generic rules', () => {
    expect(classifyError(geo, '240')).toBe(classifyError(base, '240'))
    expect(classifyError(data, '240')).toBe(classifyError(base, '240'))
  })
  test('items without strand operands are never offered', () => {
    vi.mocked(classifyGeometry).mockClear(); vi.mocked(classifyData).mockClear()
    classifyError(base, '25')
    expect(classifyGeometry).not.toHaveBeenCalled()
    expect(classifyData).not.toHaveBeenCalled()
  })
  test('tagged multiple-choice wrongs still come from the choice itself', () => {
    const mc: Item = { ...geo, answer: { kind: 'choice', choiceId: 'a' }, choices: [{ id: 'a', label: '24' }, { id: 'b', label: '20', error: 'formula' }] }
    vi.mocked(classifyGeometry).mockClear()
    expect(classifyError(mc, 'b')).toBe('formula')
    expect(classifyGeometry).not.toHaveBeenCalled()
  })
})
