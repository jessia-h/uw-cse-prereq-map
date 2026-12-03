import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CourseData, ProgramData } from '../src/data/schema.ts'
import { courseRows, degreeRows, REVIEW_COLUMNS, toCsv } from './review-sheet.ts'

const root = join(import.meta.dirname, '..')
const read = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const courses = read('src/generated/courses.json') as CourseData
const programs = read('src/generated/programs.json') as ProgramData
const source = { urls: ['https://example.edu/lists'], verified: '2026-10-22' }

describe('review sheet', () => {
  it('has one row per active course, with the catalog wording exactly as stored', () => {
    const [header, ...rows] = courseRows(courses)
    const active = courses.courses.filter((c) => c.status === 'active')
    expect(rows.map((r) => r[0]).sort()).toEqual(active.map((c) => c.id).sort())
    const text = header.indexOf('Prerequisite wording on the map (copied from the catalog)')
    for (const c of active) {
      const row = rows.find((r) => r[0] === c.id)!
      expect(row[text]).toBe(c.prereqText || '(none)')
      expect(row.slice(-REVIEW_COLUMNS.length).every((x) => x === '')).toBe(true)
    }
  })

  it('has a row for every degree requirement, course list and exception', () => {
    const rows = degreeRows(programs, source).slice(1)
    const groups = programs.programs.reduce((n, p) => n + p.groups.length + (p.extends ? 1 : 0), 0)
    expect(rows).toHaveLength(groups + programs.lists.length + programs.exceptions.length)
    expect(rows.filter((r) => r[0] === 'Course list').map((r) => r[1])).toEqual(programs.lists.map((l) => l.name))
  })

  it('marks lists that are not available yet', () => {
    const pending = programs.lists.filter((l) => l.status === 'pending')
    const rows = degreeRows(programs, source).filter((r) => r[0] === 'Course list' && pending.some((l) => l.name === r[1]))
    expect(rows).toHaveLength(pending.length)
    for (const r of rows) expect(r[2]).toContain('Not available yet')
  })

  it('writes CSV that spreadsheets read back cell for cell', () => {
    const csv = toCsv([
      ['a, b', 'say "hi"', 'two\nlines'],
      ['=SUM(A1)', 'plain', ''],
    ])
    expect(csv).toBe('﻿"a, b","say ""hi""","two\nlines"\r\n\'=SUM(A1),plain,\r\n')
  })
})
