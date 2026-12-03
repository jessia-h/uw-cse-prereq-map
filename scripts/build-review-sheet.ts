// `npm run review-sheet`: writes the review sheet as two CSV files in
// review-sheet/ (one for courses, one for degree requirements and lists).
// Import them into Google Sheets (File → Import → Upload) or open them in
// Excel. See docs/MAINTAINING.md, section 7.
//
// Node runs this file directly (type stripping): plain-JavaScript TypeScript
// only, and local imports with their .ts extension.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parse } from 'yaml'
import type { CourseData, ProgramData } from '../src/data/schema.ts'
import { listsFileSchema } from '../src/data/schema.ts'
import { courseRows, degreeRows, toCsv } from './review-sheet.ts'

const root = join(import.meta.dirname, '..')
const read = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'))

const courses = read('src/generated/courses.json') as CourseData
const programs = read('src/generated/programs.json') as ProgramData
const lists = listsFileSchema.parse(parse(readFileSync(join(root, 'data/lists.yaml'), 'utf8')))

const outDir = join(root, 'review-sheet')
mkdirSync(outDir, { recursive: true })
const files = {
  'courses.csv': toCsv(courseRows(courses)),
  'degree-requirements.csv': toCsv(
    degreeRows(programs, { urls: lists.sources.map((s) => s.url), verified: lists.verified.date }),
  ),
}
for (const [name, csv] of Object.entries(files)) {
  const path = join(outDir, name)
  writeFileSync(path, csv)
  console.log(`Wrote ${relative(root, path)} (${csv.split('\r\n').length - 2} rows)`)
}
