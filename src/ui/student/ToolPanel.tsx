import type { ComponentChildren, HTMLAttributes } from 'preact'
import { useRef } from 'preact/hooks'

interface Props {
  /** The panel's name, shown in its bar and given to screen readers ("Formula sheet", "Calculator"). */
  name: string
  /** The bar's close button ("Close formula sheet"); Question puts focus back on the tool's own button. */
  closeName: string
  onClose: () => void
  /** The panel's own class (`formula-sheet`, `calc-panel`), next to the shared `tool-panel`. */
  kind: string
  /** The body's own attributes: its class, label and, for a body that scrolls, tabIndex 0 (keyboard-scrollable). */
  body: HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, unknown>
  children: ComponentChildren
}

/**
 * A tool panel fixed over the bottom of the screen (Ruling G31; the calculator too, user decision U5-4): a bar with the
 * panel's name and its Close button, then the body, which takes focus once, when the panel opens (without scrolling the
 * question). Question places the open panels in one dock (theme.css `.panel-dock`) and gives the page room below them.
 */
export function ToolPanel({ name, closeName, onClose, kind, body, children }: Props) {
  /** Focus goes into the body once, when it is first attached (a ref callback: the body exists by then). */
  const focused = useRef(false)
  const takeFocus = (el: HTMLDivElement | null): void => {
    if (el === null || focused.current) return
    focused.current = true
    el.focus({ preventScroll: true })
  }
  return (
    <section class={`tool-panel ${kind}`} aria-label={name}>
      <div class="panel-bar">
        <h2 class="panel-title">{name}</h2>
        <button type="button" class="tool panel-close" onClick={onClose}>{closeName}</button>
      </div>
      <div tabIndex={-1} {...body} ref={takeFocus} class={`panel-body ${body.class ?? ''}`} data-panel-body>
        {children}
      </div>
    </section>
  )
}
