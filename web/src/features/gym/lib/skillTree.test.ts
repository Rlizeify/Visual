import { describe, it, expect } from 'vitest'
import { buildGraph, edgePath, layoutTree, nodeStatus, progress, shortName, ROOT } from './skillTree'
import type { SkillNode, SkillTrack } from './api'

const n = (id: number, step: number, extra: Partial<SkillNode> = {}): SkillNode => ({
  id, step, exercise: `Ex ${id}`, goal: '3×10', status: 'locked', mastered_on: null, mastered_by: null,
  last_date: null, last_sets: null, best_sets: null, cues: null, ...extra,
})
const t = (id: number, name: string, area: SkillTrack['area'], nodes: SkillNode[], requires: SkillTrack['requires'] = []): SkillTrack =>
  ({ id, name, area, description: null, cues: null, days: null, requires, nodes })

describe('buildGraph', () => {
  it('derives root, step and track-level gate edges', () => {
    const g = buildGraph([
      t(1, 'Pull-up', 'pull', [n(1, 1, { mastered_on: '2026-11-01' }), n(2, 2, { status: 'current' }), n(3, 3)]),
      t(2, 'Front lever', 'pull', [n(10, 1), n(11, 2)], [{ node_id: 2, track: 'Pull-up', exercise: 'Pull-up', goal: '3×10', mastered: false }]),
    ])
    const e = g.edges.map(x => `${x.from}>${x.to}:${x.kind}`).sort()
    expect(e).toEqual(['1>2:step', '10>11:step', '2>10:gate', '2>3:step', `${ROOT}>1:root`].sort())
    expect(g.unlocks('2').sort()).toEqual(['10', '3'])
    expect(g.missing('10')).toEqual(['2'])
    expect(g.nodes.get('1')!.status).toBe('mastered')
  })
  it('uses per-step requires when the payload has them (any step)', () => {
    const g = buildGraph([
      t(1, 'Pull-up', 'pull', [n(3, 1, { requires: [] })]),
      t(2, 'Dip', 'push', [n(24, 1, { requires: [] })]),
      t(3, 'Muscle-up', 'pull', [n(30, 1, { requires: [] }), n(31, 2, { requires: ['3', '24'] })]),
    ])
    expect(g.edges.filter(e => e.kind === 'gate').map(e => `${e.from}>${e.to}`).sort()).toEqual(['24>31', '3>31'])
    expect(g.nodes.get('31')!.requires).toEqual(['30', '3', '24'])
  })
})

describe('layout', () => {
  it('puts step 1 nearest the root and gates as curves', () => {
    const g = buildGraph([
      t(1, 'Pull-up', 'pull', [n(1, 1), n(2, 2)]),
      t(2, 'Push-up', 'push', [n(5, 1)], [{ node_id: 2, track: 'Pull-up', exercise: '', goal: null, mastered: false }]),
    ])
    const l = layoutTree(g)
    const r = (id: string) => Math.hypot(l.pos.get(id)!.x, l.pos.get(id)!.y)
    expect(r('1')).toBeLessThan(r('2'))
    expect(edgePath(g.edges.find(e => e.kind === 'gate')!, g, l)).toMatch(/C.*C.*C/)
  })
})

describe('node face', () => {
  it('progress from best sets', () => {
    expect(progress('3×10', '10, 9, 8')).toEqual({ have: 8, need: 10 })
    expect(progress('3×30 s', '30, 30, 35')).toEqual({ have: 30, need: 30 })
    expect(progress('3×5/side', '4, 5')).toEqual({ have: 4, need: 5 })
    expect(progress('Hold', '10')).toBeNull()
    expect(progress('3×10', null)).toBeNull()
  })
  it('shortens long names; mastered_on means mastered', () => {
    expect(shortName('Archer push-up with pause')).toBe('Archer push-up …'.replace(' …', '…'))
    expect(nodeStatus(n(1, 1, { status: 'current', mastered_on: '2026-01-01' }))).toBe('mastered')
  })
})
