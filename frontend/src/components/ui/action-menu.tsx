import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { ChevronDown, MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface ActionMenuItem {
  id: string
  label: string
  icon?: ComponentType<{ className?: string }>
  iconClassName?: string
  disabled?: boolean
  destructive?: boolean
  separatorBefore?: boolean
  onSelect: () => void
}

interface ActionMenuProps {
  items: ActionMenuItem[]
  label?: string
  ariaLabel: string
  align?: 'start' | 'end'
  iconOnly?: boolean
  triggerClassName?: string
  menuClassName?: string
  triggerContent?: ReactNode
}

function getEnabledMenuButtons(group: HTMLElement): HTMLButtonElement[] {
  return Array.from(group.querySelectorAll<HTMLButtonElement>('button')).filter(
    (btn) =>
      btn.closest('[data-okteam-menu-group]') === group &&
      !btn.disabled &&
      btn.getAttribute('aria-disabled') !== 'true',
  )
}

export function ActionMenu({
  items,
  label,
  ariaLabel,
  align = 'end',
  iconOnly = false,
  triggerClassName,
  menuClassName,
  triggerContent,
}: ActionMenuProps) {
  const reactId = useId().replace(/:/g, '')
  const triggerId = `action-menu-trigger-${reactId}`
  const menuId = `action-menu-popover-${reactId}`

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const groupRef = useRef<HTMLDivElement | null>(null)

  const [expanded, setExpanded] = useState(false)
  const enterOnOpenRef = useRef(false)
  const pointerPressedRef = useRef(false)
  const lastInputWasPointerRef = useRef(false)

  const supportsInvoker =
    typeof HTMLButtonElement !== 'undefined' &&
    'commandForElement' in HTMLButtonElement.prototype
  const supportsFocusGroup =
    typeof HTMLElement !== 'undefined' &&
    'focusGroup' in HTMLElement.prototype
  const supportsAnchorPosition =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('position-area: block-end')

  useEffect(() => {
    const popover = popoverRef.current
    const group = groupRef.current
    const trigger = triggerRef.current
    if (!popover || !group || !trigger) return

    const positionFallback = () => {
      if (supportsAnchorPosition) return
      const rect = trigger.getBoundingClientRect()
      const menuRect = popover.getBoundingClientRect()
      const gap = 6
      const pad = 8
      const vw = window.innerWidth
      const vh = window.innerHeight

      let left =
        align === 'end' ? rect.right - menuRect.width : rect.left
      left = Math.max(pad, Math.min(left, vw - menuRect.width - pad))

      let top = rect.bottom + gap
      if (top + menuRect.height > vh - pad && rect.top - gap - menuRect.height >= pad) {
        top = rect.top - gap - menuRect.height
      }

      popover.style.left = `${Math.round(left)}px`
      popover.style.top = `${Math.round(top)}px`
    }

    const handleToggle = (e: Event) => {
      const toggleEvent = e as ToggleEvent
      const isOpen = toggleEvent.newState === 'open'
      setExpanded(isOpen)

      if (isOpen) {
        positionFallback()
        const shouldEnter =
          enterOnOpenRef.current || (!pointerPressedRef.current && !lastInputWasPointerRef.current)
        enterOnOpenRef.current = false
        pointerPressedRef.current = false

        if (shouldEnter) {
          const enabled = getEnabledMenuButtons(group)
          enabled[0]?.focus({ preventScroll: true })
        }
      }
    }

    const handleDocumentFocusIn = (e: FocusEvent) => {
      if (!popover.matches(':popover-open')) return
      const target = e.target as Node | null
      if (!target) return
      if (popover.contains(target) || trigger.contains(target)) return
      popover.hidePopover()
    }

    popover.addEventListener('toggle', handleToggle)
    document.addEventListener('focusin', handleDocumentFocusIn)
    return () => {
      popover.removeEventListener('toggle', handleToggle)
      document.removeEventListener('focusin', handleDocumentFocusIn)
    }
  }, [align, supportsAnchorPosition])

  // Native focusgroup fallback for browsers without focusgroup support (Firefox/Safari)
  useEffect(() => {
    const group = groupRef.current
    if (!group || supportsFocusGroup) return

    group.setAttribute('role', 'menu')
    group.querySelectorAll('button:not([role])').forEach((btn) => {
      btn.setAttribute('role', 'menuitem')
    })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
      const enabled = getEnabledMenuButtons(group)
      if (enabled.length === 0) return
      const current = enabled.indexOf(document.activeElement as HTMLButtonElement)
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? enabled.length - 1
            : current < 0
              ? 0
              : (current + (event.key === 'ArrowUp' ? -1 : 1) + enabled.length) %
                enabled.length
      event.preventDefault()
      event.stopImmediatePropagation()
      enabled[next]?.focus({ preventScroll: true })
    }

    group.addEventListener('keydown', handleKeyDown, true)
    return () => {
      group.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [supportsFocusGroup, items])

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    lastInputWasPointerRef.current = false
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const popover = popoverRef.current
      const group = groupRef.current
      if (!popover || !group) return
      if (popover.matches(':popover-open')) {
        getEnabledMenuButtons(group)[0]?.focus({ preventScroll: true })
      } else {
        enterOnOpenRef.current = true
        triggerRef.current?.click()
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      enterOnOpenRef.current = true
    }
  }

  const handleGroupKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const popover = popoverRef.current
    if (!popover) return
    if (e.key === 'Tab') {
      popover.hidePopover()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      popover.hidePopover()
      triggerRef.current?.focus({ preventScroll: true })
    } else if (supportsFocusGroup && (e.key === 'Home' || e.key === 'End')) {
      const group = groupRef.current
      if (!group) return
      const enabled = getEnabledMenuButtons(group)
      if (enabled.length === 0) return
      e.preventDefault()
      const idx = e.key === 'Home' ? 0 : enabled.length - 1
      enabled[idx]?.focus({ preventScroll: true })
    }
  }

  const handleSelectItem = (item: ActionMenuItem) => {
    if (item.disabled) return
    const popover = popoverRef.current
    if (popover?.matches(':popover-open')) {
      popover.hidePopover()
    }
    item.onSelect()
  }

  const invokerProps = supportsInvoker
    ? ({ commandfor: menuId, command: 'toggle-popover' } as Record<string, string>)
    : ({ popovertarget: menuId } as Record<string, string>)

  return (
    <>
      <Button
        ref={triggerRef}
        id={triggerId}
        type="button"
        variant="outline"
        size={iconOnly ? 'icon-sm' : 'sm'}
        aria-haspopup="menu"
        aria-expanded={expanded}
        aria-label={ariaLabel}
        title={iconOnly ? ariaLabel : undefined}
        onPointerDown={() => {
          pointerPressedRef.current = true
          lastInputWasPointerRef.current = true
        }}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'whitespace-nowrap border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 aria-expanded:border-slate-300 aria-expanded:bg-slate-50',
          triggerClassName,
        )}
        {...invokerProps}
      >
        {triggerContent ??
          (iconOnly ? (
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <MoreHorizontal className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>{label ?? ariaLabel}</span>
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 text-slate-400 transition-transform duration-150',
                  expanded && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </>
          ))}
      </Button>

      <div
        ref={popoverRef}
        id={menuId}
        popover="auto"
        data-okteam-menu-popover=""
        data-align={align}
        className={cn(
          'okteam-action-menu-popover m-0 min-w-52 rounded-xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-[0_4px_16px_rgba(15,23,42,0.08)]',
          menuClassName,
        )}
      >
        <div
          ref={groupRef}
          data-okteam-menu-group=""
          {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
          aria-labelledby={triggerId}
          onKeyDown={handleGroupKeyDown}
          className="flex flex-col gap-0.5 outline-none"
        >
          {items.map((item) => {
            const Icon = item.icon
            return (
              <Fragment key={item.id}>
                {item.separatorBefore && (
                  <hr
                    aria-hidden="true"
                    className="my-1 border-0 border-t border-slate-100"
                  />
                )}
                <button
                  type="button"
                  disabled={item.disabled}
                  onPointerMove={(e) => {
                    if (item.disabled) return
                    const btn = e.currentTarget
                    if (document.activeElement !== btn) {
                      btn.focus({ preventScroll: true })
                    }
                  }}
                  onClick={() => handleSelectItem(item)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium whitespace-nowrap transition-colors outline-none hover:bg-slate-100/80 focus-visible:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50',
                    item.destructive
                      ? 'text-rose-700 hover:bg-rose-50 focus-visible:bg-rose-50'
                      : 'text-slate-700 hover:text-slate-900',
                  )}
                >
                  <span
                    className="flex size-4 shrink-0 items-center justify-center"
                    aria-hidden="true"
                  >
                    {Icon && (
                      <Icon
                        className={cn(
                          'h-3.5 w-3.5',
                          item.destructive ? 'text-rose-600' : 'text-slate-500',
                          item.iconClassName,
                        )}
                      />
                    )}
                  </span>
                  <span className="flex-1">{item.label}</span>
                </button>
              </Fragment>
            )
          })}
        </div>
      </div>
    </>
  )
}
