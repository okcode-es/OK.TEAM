export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: string
  variant: ToastVariant
  message: string
  durationMs: number
}

type Listener = (items: ToastItem[]) => void

const DEFAULT_DURATION_MS = 3800
const MAX_TOASTS = 4

let items: ToastItem[] = []
let seq = 0
let lastShown: { key: string; at: number } | null = null
const listeners = new Set<Listener>()

function emit() {
  const snapshot = [...items]
  for (const listener of listeners) {
    listener(snapshot)
  }
}

function push(
  variant: ToastVariant,
  message: string,
  durationMs = DEFAULT_DURATION_MS,
): string {
  const text = message.trim()
  if (!text) return ''

  const now = Date.now()
  const dedupeKey = `${variant}:${text}`
  if (lastShown && lastShown.key === dedupeKey && now - lastShown.at < 700) {
    return items[items.length - 1]?.id ?? ''
  }
  lastShown = { key: dedupeKey, at: now }

  seq += 1
  const id = `toast-${now}-${seq}`
  items = [...items.slice(-(MAX_TOASTS - 1)), { id, variant, message: text, durationMs }]
  emit()
  return id
}

export function dismissToast(id?: string): void {
  if (!id) {
    if (items.length === 0) return
    items = []
    emit()
    return
  }
  const next = items.filter((item) => item.id !== id)
  if (next.length !== items.length) {
    items = next
    emit()
  }
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener)
  listener([...items])
  return () => {
    listeners.delete(listener)
  }
}

export const toast = {
  success: (message: string, durationMs?: number) =>
    push('success', message, durationMs),
  error: (message: string, durationMs?: number) =>
    push('error', message, durationMs ?? 4500),
  warning: (message: string, durationMs?: number) =>
    push('warning', message, durationMs ?? 4200),
  info: (message: string, durationMs?: number) =>
    push('info', message, durationMs),
  dismiss: dismissToast,
}
