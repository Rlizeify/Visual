import { describe, it, expect } from 'vitest'
import { isDone, parseDone, setAllDone, staleDoneKeys, toggleDone } from './done'

const squat = { sort_order: 1, exercise: 'HS V-squat' }

describe('toggleDone / isDone', () => {
  it('checks and unchecks a slot', () => {
    const on = toggleDone({}, squat)
    expect(isDone(on, squat)).toBe(true)
    expect(isDone(toggleDone(on, squat), squat)).toBe(false)
  })
  it('a swap in a checked slot reads as not done', () => {
    const on = toggleDone({}, squat)
    expect(isDone(on, { sort_order: 1, exercise: 'Back squat' })).toBe(false)
    expect(isDone(toggleDone(on, { sort_order: 1, exercise: 'Back squat' }), { sort_order: 1, exercise: 'Back squat' })).toBe(true)
  })
  it('does not mutate the input', () => {
    const m = {}
    toggleDone(m, squat)
    expect(m).toEqual({})
  })
})

describe('setAllDone', () => {
  it('checks every slot, or none', () => {
    const press = { sort_order: 2, exercise: 'Leg press' }
    const all = setAllDone([squat, press], true)
    expect(isDone(all, squat) && isDone(all, press)).toBe(true)
    expect(setAllDone([squat, press], false)).toEqual({})
  })
})

describe('staleDoneKeys', () => {
  it('drops only our keys for days before today', () => {
    const keys = ['mheu_gym_done:2026-12-05', 'mheu_gym_done:2026-12-06', 'mheu_gym_done:2026-12-07', 'mheu_accent', 'mheu_gym_done:junk']
    expect(staleDoneKeys(keys, '2026-12-06')).toEqual(['mheu_gym_done:2026-12-05', 'mheu_gym_done:junk'])
  })
  it('works across a year end', () => {
    expect(staleDoneKeys(['mheu_gym_done:2026-12-31'], '2027-01-01')).toEqual(['mheu_gym_done:2026-12-31'])
  })
})

describe('parseDone', () => {
  it('tolerates junk', () => {
    expect(parseDone(null)).toEqual({})
    expect(parseDone('nope')).toEqual({})
    expect(parseDone('[1,2]')).toEqual({})
    expect(parseDone('{"1":"A","2":3}')).toEqual({ 1: 'A' })
  })
})
