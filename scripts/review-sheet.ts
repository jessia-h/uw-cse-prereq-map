// The review sheet: what the map currently says, one row per course and one
// row per degree group or list, with blank columns for a Peer Adviser to fill
// in while comparing each row with its source page. Built from the same
// generated data the map uses, so it always matches the map.
//
// Node runs this file directly (type stripping): plain-JavaScript TypeScript
// only, and local imports with their .ts extension.

import type { CourseData, ProgramData, ProgramGroup } from '../src/data/schema.ts'
import { AUDIENCE_LABEL, catalogUrl, coreqText, formatDate } from '../src/lib/describe.ts'

/** Blank columns the reviewer fills in. */
export const REVIEW_COLUMNS = ['Still matches the source? (Yes / No)', 'What changed', 'Checked by', 'Date checked']

export type Row = string[]

export function courseRows({ courses }: CourseData): Row[] {
  const header = [
    'Course',
    'Title',
    'Credits',
    'Prerequisite wording on the map (copied from the catalog)',
    'Other details on the map',
    'Who can take it',
    'Catalog link',
    'Last checked',
    ...REVIEW_COLUMNS,
  ]
  const rows = [...courses]
    .filter((c) => c.status === 'active')
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
    .map((c) => [
      c.id,
      c.title,
      c.credits,
      c.prereqText || '(none)',
      [
        c.coreq && `Co-requisite: ${coreqText(c.coreq)}`,
        c.jointWith?.length && `Jointly offered with ${c.jointWith.join(', ')}`,
        c.notes,
        ...(c.conflicts ?? []).map((x) => `Known catalog conflict: ${x}`),
      ]
        .filter(Boolean)
        .join('\n'),
      AUDIENCE_LABEL[c.audience],
      catalogUrl(c),
      formatDate(c.verified.date),
      ...REVIEW_COLUMNS.map(() => ''),
    ])
  return [header, ...rows]
}

const entry = (e: NonNullable<ProgramGroup['courses']>[number]) => (typeof e === 'string' ? e : e.any.join(' or '))

/** Where data/lists.yaml came from (programs.json doesn't carry it). */
export interface ListsSource {
  urls: string[]
  verified: string
}

export function degreeRows({ programs, lists, exceptions }: ProgramData, listsSource: ListsSource): Row[] {
  const header = ['Degree or list', 'Requirement', 'What the map says', 'Courses', 'Source', 'Last checked', ...REVIEW_COLUMNS]
  const listName = (id: string) => lists.find((l) => l.id === id)?.name ?? id
  const row = (cells: string[], urls: string[], verified: string): Row => [
    ...cells,
    urls.join('\n'),
    formatDate(verified),
    ...REVIEW_COLUMNS.map(() => ''),
  ]

  const groupRows = programs.flatMap((p) => {
    const urls = p.sources.map((s) => s.url)
    const parent = p.extends && programs.find((x) => x.id === p.extends)
    const inherited = parent
      ? [row([p.name, `Everything in ${parent.name}`, `Includes every ${parent.name} requirement, plus the rows below`, ''], urls, p.verified.date)]
      : []
    return [
      ...inherited,
      ...p.groups.map((g) => {
        const says = [
          g.pick && `Pick ${g.pick}`,
          g.minGrade !== undefined && `Minimum grade ${g.minGrade.toFixed(1)}`,
          g.note,
        ]
          .filter(Boolean)
          .join('; ')
        const courses = g.list
          ? `From the ${listName(g.list)} list` + (g.exclude?.length ? ` (not ${g.exclude.join(', ')})` : '')
          : (g.courses ?? []).map(entry).join(', ')
        return row([p.name, g.badge, says, courses], urls, p.verified.date)
      }),
    ]
  })

  const listRows = lists.map((l) => {
    const says = [
      l.status === 'pending' && 'Not available yet (empty on the map)',
      l.rule,
      l.includes?.length && `Also includes every course on: ${l.includes.map(listName).join(', ')}`,
      ...(l.conflicts ?? []).map((x) => `Known conflict: ${x}`),
    ]
    return row(['Course list', l.name, says.filter(Boolean).join('\n'), l.courses.join(', ')], listsSource.urls, listsSource.verified)
  })

  const exceptionRows = exceptions.map((e) =>
    row(['Course exception', e.course, [e.label, e.note].filter(Boolean).join('\n'), e.course], listsSource.urls, listsSource.verified),
  )

  return [header, ...groupRows, ...listRows, ...exceptionRows]
}

/** One CSV cell: quoted when needed; a leading = + - @ can't start a spreadsheet formula. */
function cell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** CSV with a byte-order mark, so Excel and Google Sheets read curly quotes and dashes correctly. */
export function toCsv(rows: Row[]): string {
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}
