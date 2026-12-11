import { cn } from '@/lib/utils'

export interface ComplianceSealIconProps {
  /**
   * - `small`: wide-channel optical cut for compact sizes (`<= 28px`, e.g. sidebar, kiosk, onboarding).
   * - `standard`: standard optical cut for larger marks (`>= 32px`, e.g. login page).
   */
  variant?: 'small' | 'standard'
  /**
   * - `light`: brand cobalt `#2563EB` for light surfaces (`bg-white`, `bg-slate-50`).
   * - `dark`: crisp white `#FFFFFF` for dark surfaces (`bg-[#0B1120]` sidebar, login panel, kiosk header).
   */
  tone?: 'light' | 'dark'
  className?: string
}

export function ComplianceSealIcon({
  variant = 'small',
  tone = 'light',
  className,
}: ComplianceSealIconProps) {
  const isSmall = variant === 'small'
  const fillColor = tone === 'dark' ? '#FFFFFF' : '#2563EB'

  return (
    <svg
      className={cn('h-6 w-6 shrink-0', className)}
      viewBox="0 0 256 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d={
          isSmall
            ? 'M44.3 66.3 A104 104 0 0 1 189.7 44.3 L106 128 Z'
            : 'M41.4 70.4 A104 104 0 0 1 193.7 47.3 L106 135 Z'
        }
        fill={fillColor}
      />
      <path
        d={
          isSmall
            ? 'M218.0 76.0 A104 104 0 1 1 26.0 108.0 L106 188 Z'
            : 'M215.4 71.6 A104 104 0 1 1 27.2 102.2 L106 181 Z'
        }
        fill={fillColor}
      />
    </svg>
  )
}
