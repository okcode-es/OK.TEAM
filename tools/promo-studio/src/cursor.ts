import type { BrowserContext, Locator, Page } from 'playwright'

export interface Point {
  x: number
  y: number
}

export type CursorTarget = Locator | Point

export interface SmoothMoveOptions {
  /** Override travel duration in ms. When omitted, scales naturally by distance. */
  durationMs?: number
  /** Pause after reaching the target so the viewer can register the hover. */
  settleMs?: number
  /** Fine offset relative to element center. */
  offsetX?: number
  offsetY?: number
  /** Subtle curve bend in pixels (0 = straight line). */
  arcIntensity?: number
}

export interface SmoothClickOptions extends SmoothMoveOptions {
  /** Natural micro-hesitation before pressing down. */
  preClickPauseMs?: number
  /** Duration the mouse button stays pressed. */
  holdMs?: number
  /** Natural breathing pause after click completes. */
  postClickPauseMs?: number
}

declare global {
  interface Window {
    __promoCursor?: {
      move: (x: number, y: number) => void
      click: (x: number, y: number) => void
      setVisible: (visible: boolean) => void
    }
  }
}

const lastCursorPos = new WeakMap<Page, Point>()

function isPoint(target: CursorTarget): target is Point {
  return (
    typeof target === 'object' &&
    target !== null &&
    'x' in target &&
    'y' in target &&
    typeof (target as Point).x === 'number' &&
    typeof (target as Point).y === 'number'
  )
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function cubicBezier(
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number,
): number {
  const u = 1 - t
  return (
    u * u * u * p0 +
    3 * u * u * t * p1 +
    3 * u * t * t * p2 +
    t * t * t * p3
  )
}

export async function naturalPause(page: Page, ms: number): Promise<void> {
  if (ms <= 0) return
  await page.waitForTimeout(Math.round(ms))
}

/**
 * Injects a crisp minimal SVG virtual cursor and `#2563EB` click-ripple layer
 * into every document created in the Playwright context.
 */
export async function installVirtualCursor(
  context: BrowserContext,
): Promise<void> {
  await context.addInitScript(() => {
    const LAYER_ID = '__okteam-promo-cursor-layer'
    let cursorEl: HTMLDivElement | null = null
    let layerEl: HTMLDivElement | null = null
    let lastX = -100
    let lastY = -100
    let visible = false

    const ensureMounted = () => {
      const root = document.documentElement || document.body
      if (!root) return false

      const existing = document.getElementById(LAYER_ID) as HTMLDivElement | null
      if (existing && cursorEl && existing.contains(cursorEl)) {
        layerEl = existing
        return true
      }

      if (existing) existing.remove()

      layerEl = document.createElement('div')
      layerEl.id = LAYER_ID
      layerEl.setAttribute('aria-hidden', 'true')
      Object.assign(layerEl.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        zIndex: '2147483647',
        overflow: 'hidden',
      })

      cursorEl = document.createElement('div')
      Object.assign(cursorEl.style, {
        position: 'fixed',
        left: '0px',
        top: '0px',
        width: '26px',
        height: '26px',
        pointerEvents: 'none',
        opacity: visible ? '1' : '0',
        transform: `translate3d(${lastX}px, ${lastY}px, 0)`,
        transformOrigin: '3px 2px',
        transition: 'opacity 140ms ease',
        filter: 'drop-shadow(0 3px 6px rgba(15, 23, 42, 0.28))',
        willChange: 'transform',
      })

      cursorEl.innerHTML = [
        '<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">',
        '<path d="M4.2 2.4L21.4 13.1L13.3 14.7L9.8 22.1L4.2 2.4Z" fill="#0F172A" stroke="#FFFFFF" stroke-width="1.9" stroke-linejoin="round"/>',
        '</svg>',
      ].join('')

      layerEl.appendChild(cursorEl)
      root.appendChild(layerEl)
      return true
    }

    const move = (x: number, y: number) => {
      lastX = x
      lastY = y
      visible = true
      if (!ensureMounted() || !cursorEl) return
      cursorEl.style.opacity = '1'
      cursorEl.style.transform = `translate3d(${x - 3}px, ${y - 2}px, 0)`
    }

    const click = (x: number, y: number) => {
      move(x, y)
      if (!ensureMounted() || !layerEl || !cursorEl) return

      const ring = document.createElement('div')
      Object.assign(ring.style, {
        position: 'fixed',
        left: `${x}px`,
        top: `${y}px`,
        width: '32px',
        height: '32px',
        borderRadius: '9999px',
        border: '2px solid #2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.14)',
        pointerEvents: 'none',
        transform: 'translate(-50%, -50%) scale(0.25)',
        willChange: 'transform, opacity',
      })

      layerEl.appendChild(ring)

      const ringAnim = ring.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.25)', opacity: 0.92 },
          { transform: 'translate(-50%, -50%) scale(1.65)', opacity: 0 },
        ],
        {
          duration: 440,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        },
      )
      ringAnim.onfinish = () => ring.remove()

      cursorEl.animate(
        [
          { transform: `translate3d(${x - 3}px, ${y - 2}px, 0) scale(1)` },
          { transform: `translate3d(${x - 3}px, ${y - 2}px, 0) scale(0.88)` },
          { transform: `translate3d(${x - 3}px, ${y - 2}px, 0) scale(1)` },
        ],
        { duration: 150, easing: 'ease-out' },
      )
    }

    const setVisible = (next: boolean) => {
      visible = next
      if (cursorEl) {
        cursorEl.style.opacity = next ? '1' : '0'
      }
    }

    window.__promoCursor = { move, click, setVisible }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => ensureMounted(), {
        once: true,
      })
    } else {
      ensureMounted()
    }
  })
}

async function resolveTargetPoint(
  target: CursorTarget,
  offsetX = 0,
  offsetY = 0,
): Promise<Point> {
  if (isPoint(target)) {
    return { x: target.x + offsetX, y: target.y + offsetY }
  }

  await target.waitFor({ state: 'visible', timeout: 15_000 })
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) {
    throw new Error('smoothMoveTo: target locator has no visible bounding box')
  }

  return {
    x: box.x + box.width / 2 + offsetX,
    y: box.y + box.height / 2 + offsetY,
  }
}

async function syncOverlayMove(page: Page, point: Point): Promise<void> {
  await page.evaluate(({ x, y }) => {
    window.__promoCursor?.move(x, y)
  }, point)
}

async function syncOverlayClick(page: Page, point: Point): Promise<void> {
  await page.evaluate(({ x, y }) => {
    window.__promoCursor?.click(x, y)
  }, point)
}

/**
 * Moves the real Playwright pointer and injected SVG virtual cursor along a
 * natural cubic Bézier path to the target point or locator.
 */
export async function smoothMoveTo(
  page: Page,
  target: CursorTarget,
  options: SmoothMoveOptions = {},
): Promise<Point> {
  const end = await resolveTargetPoint(
    target,
    options.offsetX ?? 0,
    options.offsetY ?? 0,
  )

  let start = lastCursorPos.get(page)
  if (!start) {
    const vp = page.viewportSize() ?? { width: 1280, height: 800 }
    start = { x: vp.width * 0.62, y: vp.height * 0.42 }
    await page.mouse.move(start.x, start.y)
    await syncOverlayMove(page, start)
  }

  const dx = end.x - start.x
  const dy = end.y - start.y
  const distance = Math.hypot(dx, dy)

  if (distance < 1.5) {
    await page.mouse.move(end.x, end.y)
    await syncOverlayMove(page, end)
    lastCursorPos.set(page, end)
    await naturalPause(page, options.settleMs ?? 120)
    return end
  }

  const durationMs =
    options.durationMs ??
    Math.min(760, Math.max(260, Math.round(210 + distance * 0.55)))
  const steps = Math.max(14, Math.min(48, Math.round(durationMs / 16)))
  const stepDelayMs = Math.max(8, Math.round(durationMs / steps))

  // Perpendicular normal for a gentle, human-like arc.
  const nx = -dy / distance
  const ny = dx / distance
  const arcSign = dx >= 0 ? -1 : 1
  const bend =
    options.arcIntensity ?? Math.min(46, Math.max(12, distance * 0.14))

  const cp1: Point = {
    x: start.x + dx * 0.32 + nx * bend * arcSign,
    y: start.y + dy * 0.32 + ny * bend * arcSign,
  }
  const cp2: Point = {
    x: start.x + dx * 0.72 + nx * (bend * 0.45) * arcSign,
    y: start.y + dy * 0.72 + ny * (bend * 0.45) * arcSign,
  }

  for (let i = 1; i <= steps; i++) {
    const rawT = i / steps
    const t = easeInOutCubic(rawT)
    const pt: Point = {
      x: cubicBezier(t, start.x, cp1.x, cp2.x, end.x),
      y: cubicBezier(t, start.y, cp1.y, cp2.y, end.y),
    }
    await page.mouse.move(pt.x, pt.y)
    await syncOverlayMove(page, pt)
    await page.waitForTimeout(stepDelayMs)
  }

  lastCursorPos.set(page, end)
  await naturalPause(page, options.settleMs ?? 140)
  return end
}

/**
 * Smoothly glides to target, shows a `#2563EB` expanding ring on click,
 * performs the real mouse press/release, and waits for a natural beat.
 */
export async function smoothClick(
  page: Page,
  target: CursorTarget,
  options: SmoothClickOptions = {},
): Promise<Point> {
  const pt = await smoothMoveTo(page, target, {
    durationMs: options.durationMs,
    settleMs: options.preClickPauseMs ?? 120,
    offsetX: options.offsetX,
    offsetY: options.offsetY,
    arcIntensity: options.arcIntensity,
  })

  await syncOverlayClick(page, pt)
  await page.mouse.down()
  await page.waitForTimeout(options.holdMs ?? 65)
  await page.mouse.up()

  await naturalPause(page, options.postClickPauseMs ?? 480)
  return pt
}
