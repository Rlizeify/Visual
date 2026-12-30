import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => [] as { fn: string; answer: (v: unknown) => void; fail: (e: Error) => void }[])
vi.mock('./api', () => ({
  rpc: (fn: string) => new Promise((answer, fail) => { calls.push({ fn, answer, fail }) }),
}))

import { createStore } from './useGym'

const settle = () => new Promise(r => setTimeout(r))

describe('gym data store', () => {
  beforeEach(() => { calls.length = 0 })

  it('shows the newest request, even when an older one answers last', async () => {
    const s = createStore()
    void s.load('gym_today'); void s.load('gym_today')
    calls[1].answer('new'); await settle()
    calls[0].answer('old'); await settle()
    expect(s.get('gym_today')).toMatchObject({ data: 'new', loading: false, error: null })
  })

  it('keeps the last data when a reload fails, and says so', async () => {
    const s = createStore()
    void s.load('gym_today'); calls[0].answer('a'); await settle()
    void s.load('gym_today'); calls[1].fail(new Error('offline')); await settle()
    expect(s.get('gym_today')).toMatchObject({ data: 'a', error: 'offline', stale: false })
  })

  it('a change marks every entry of that function, with any arguments', async () => {
    const s = createStore()
    const day = { p_date: '2026-12-31' }
    void s.load('gym_day', day); void s.load('gym_body')
    calls.forEach(c => c.answer('x')); await settle()
    s.invalidate('gym_day')
    expect(s.get(`gym_day${JSON.stringify(day)}`).stale).toBe(true)
    expect(s.get('gym_body').stale).toBe(false)
  })

  it('a change during a load is still pending afterwards', async () => {
    const s = createStore()
    void s.load('gym_today')
    s.invalidate('gym_today')
    calls[0].answer('before the change'); await settle()
    expect(s.get('gym_today').stale).toBe(true)
  })
})
