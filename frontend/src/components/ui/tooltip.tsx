import * as React from 'react'
import { Tooltip as TooltipPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

function TooltipProvider({
  delayDuration = 220,
  skipDelayDuration = 120,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      skipDelayDuration={skipDelayDuration}
      {...props}
    />
  )
}

function Tooltip({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

function TooltipTrigger({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          'z-50 max-w-xs rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs leading-snug font-medium break-words text-white shadow-[0_8px_20px_rgba(15,23,42,0.18)]',
          className,
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

interface TruncatedTextProps {
  text: string
  as?: 'span' | 'div' | 'p'
  className?: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  tooltipText?: string
  interactive?: boolean
}

/**
 * Single-line text overflow primitive:
 * - Keeps the full text in the DOM (accessible name, copy, find-in-page).
 * - Uses ResizeObserver to detect actual inline overflow (`scrollWidth > clientWidth`)
 *   and only mounts a Radix Tooltip when text is genuinely truncated (or when
 *   `tooltipText` adds extra context beyond `text`).
 * - When the tooltip only repeats the label, hides tooltip content from AT
 *   (`aria-hidden="true"`) so screen readers do not announce the string twice.
 */
function TruncatedText({
  text,
  as = 'span',
  className,
  side = 'top',
  tooltipText,
  interactive = false,
}: TruncatedTextProps) {
  const elRef = React.useRef<HTMLElement | null>(null)
  const [isTruncated, setIsTruncated] = React.useState(false)

  React.useEffect(() => {
    const node = elRef.current
    if (!node) return

    const measure = () => {
      setIsTruncated(node.scrollWidth > node.clientWidth + 1)
    }

    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [text])

  const resolvedTooltip = tooltipText ?? text
  const addsExtraInfo = Boolean(tooltipText && tooltipText !== text)
  const shouldShowTooltip =
    Boolean(resolvedTooltip.trim()) && (isTruncated || addsExtraInfo)

  const Tag = as
  const contentEl = (
    <Tag
      ref={elRef as React.RefObject<never>}
      tabIndex={shouldShowTooltip && !interactive ? 0 : undefined}
      className={cn(
        'block overflow-hidden text-ellipsis whitespace-nowrap',
        shouldShowTooltip &&
          !interactive &&
          'rounded-xs focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none',
        className,
      )}
    >
      {text}
    </Tag>
  )

  if (!shouldShowTooltip) {
    return contentEl
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{contentEl}</TooltipTrigger>
      <TooltipContent
        side={side}
        aria-hidden={!addsExtraInfo ? true : undefined}
      >
        {resolvedTooltip}
      </TooltipContent>
    </Tooltip>
  )
}

export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  TruncatedText,
}
