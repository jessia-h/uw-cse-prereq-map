// Keyboard support inside a graph (render inside <ReactFlow>):
// - ArrowLeft: to a prerequisite of the focused course.
// - ArrowRight: to a course it unlocks.
// - ArrowUp / ArrowDown: to the nearest course above / below.
// Where there are several, the one closest vertically wins.
//
// Also keeps the focused course visible: when focus lands on a node outside
// the visible area (by arrow key or Tab), the view pans to it. Browsers try
// to scroll the focused element into view themselves, which shifts React
// Flow's clipped container, so that scroll is reset first.

import { useReactFlow, useStore } from '@xyflow/react'
import { useEffect } from 'react'
import type { FocusGraph } from '../lib/focusGraph.ts'
import { nodeSize, type Layout } from '../lib/geometry.ts'
import { panelCover, prereqGraph } from './flow.ts'

const MARGIN = 24

export function GraphKeyboard(props: { model: FocusGraph; layout: Layout; panelOpen?: boolean }) {
  const { model, layout, panelOpen = false } = props
  const flow = useReactFlow()
  const domNode = useStore((s) => s.domNode)
  const mapWidth = useStore((s) => s.width)
  const coveredRight = panelOpen ? panelCover(mapWidth) : 0

  useEffect(() => {
    if (!domNode) return
    const courses = new Map(
      model.nodes.flatMap((n) => {
        const pos = layout.positions.get(n.id)
        if (n.kind !== 'course' || !pos) return []
        const { width, height } = nodeSize(n)
        return [[n.id, { x: pos.x, y: pos.y, cx: pos.x + width / 2, cy: pos.y + height / 2 }]] as const
      }),
    )
    const buttonFor = (id: string) =>
      domNode.querySelector<HTMLButtonElement>(`button.course-node[data-course-id="${id}"]`)

    /**
     * Keep the page scrolled to the map. The browser scrolls the page to where
     * the card was before the map panned, which can leave the map off screen.
     * Keyboard focus only: scrolling during a mouse press would move the card
     * off the pointer.
     */
    const keepOnScreen = (button: HTMLElement) => {
      if (!button.matches(':focus-visible')) return // also false once focus has moved on
      domNode.scrollTop = 0
      domNode.scrollLeft = 0
      const box = button.getBoundingClientRect()
      const area = domNode.getBoundingClientRect()
      // Where the card is, or where the pan is taking it (the middle of the map).
      const inMap = box.top >= area.top && box.bottom <= area.bottom
      const y = inMap ? box.top + box.height / 2 : area.top + area.height / 2
      if (y < 48 || y > window.innerHeight - 48) domNode.scrollIntoView?.({ block: 'center', behavior: 'instant' })
    }

    /** Pan so the course is inside the visible part of the map, if it isn't already. */
    const reveal = (button: HTMLElement) => {
      domNode.scrollTop = 0
      domNode.scrollLeft = 0
      const box = button.getBoundingClientRect()
      const area = domNode.getBoundingClientRect()
      const inside =
        box.left >= area.left + MARGIN &&
        box.right <= area.right - coveredRight - MARGIN &&
        box.top >= area.top + MARGIN &&
        box.bottom <= area.bottom - MARGIN
      const c = courses.get(button.dataset.courseId ?? '')
      if (inside || !c) return
      const zoom = flow.getZoom()
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      flow.setCenter(c.cx + coveredRight / 2 / zoom, c.cy, { zoom, duration: reduceMotion ? 0 : 200 })
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('button.course-node')
      const id = button?.dataset.courseId
      const from = id && courses.get(id)
      if (!from) return

      let candidates: string[] = []
      if (e.key === 'ArrowLeft') candidates = (prereqGraph.prereqsOf.get(id) ?? []).map((p) => p.id)
      else if (e.key === 'ArrowRight') candidates = (prereqGraph.unlocks.get(id) ?? []).map((u) => u.id)
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const below = e.key === 'ArrowDown'
        candidates = [...courses.keys()].filter((other) => {
          const c = courses.get(other)!
          return below ? c.cy > from.cy + 1 : c.cy < from.cy - 1
        })
      } else return

      const target = candidates
        .filter((c) => courses.has(c) && buttonFor(c)) // drawn and not hidden
        .map((c) => ({ id: c, ...courses.get(c)! }))
        // Up/Down: prefer the same column, then the nearest row.
        .sort((a, b) => Math.abs(a.cx - from.cx) / 4 + Math.abs(a.cy - from.cy) - (Math.abs(b.cx - from.cx) / 4 + Math.abs(b.cy - from.cy)))[0]
      e.preventDefault() // arrows would otherwise scroll the page
      if (target) buttonFor(target.id)?.focus({ preventScroll: true })
    }

    let settled: ReturnType<typeof setTimeout> | undefined
    const onFocusIn = (e: FocusEvent) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('button.course-node')
      if (!button) return
      reveal(button)
      keepOnScreen(button)
      // Safari scrolls the page after this event, so check again when it has,
      // and once more when the pan (200 ms) is over.
      requestAnimationFrame(() => keepOnScreen(button))
      clearTimeout(settled)
      settled = setTimeout(() => keepOnScreen(button), 230)
    }

    // React Flow labels the zoom buttons' group but gives it no role, so the label is ignored.
    domNode.querySelector('.react-flow__controls')?.setAttribute('role', 'group')

    domNode.addEventListener('keydown', onKeyDown)
    domNode.addEventListener('focusin', onFocusIn)
    return () => {
      clearTimeout(settled)
      domNode.removeEventListener('keydown', onKeyDown)
      domNode.removeEventListener('focusin', onFocusIn)
    }
  }, [domNode, model, layout, flow, coveredRight])

  return null
}
