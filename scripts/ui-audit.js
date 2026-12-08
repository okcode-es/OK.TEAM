/**
 * Reusable zero-re-generation browser DOM audit snippet for okTeam.
 *
 * Usage in Chrome DevTools MCP (`evaluate_script`) or Playwright (`page.evaluate`):
 *   Paste or inject `runOkTeamDomAudit()` to verify layout invariants in 1 call:
 *   - horizontal overflow (`overflowX === 0`)
 *   - single-row PageHeader actions (`singleRowHeader`)
 *   - sole primary cobalt CTA anchored far right (`primaryIsFarRight`)
 *   - raw ASCII comparison operators (`>=`, `<=`, `!=`) leaked into visible text
 *   - raw English auth/API error leakage
 */
export function runOkTeamDomAudit() {
  const docEl = document.documentElement
  const overflowX = Math.max(0, Math.round(docEl.scrollWidth - docEl.clientWidth))

  // Inspect PageHeader action row (first header / h1 container with action buttons)
  const h1 = document.querySelector('main h1, h1')
  let singleRowHeader = true
  let primaryIsFarRight = true
  let headerButtonCount = 0

  if (h1) {
    const headerRoot = h1.closest('header') || h1.parentElement?.parentElement
    if (headerRoot) {
      const buttons = Array.from(headerRoot.querySelectorAll('button')).filter(
        (btn) => btn.offsetParent !== null && btn.getBoundingClientRect().width > 0,
      )
      headerButtonCount = buttons.length
      if (buttons.length > 1) {
        const rects = buttons.map((b) => b.getBoundingClientRect())
        const tops = rects.map((r) => Math.round(r.top))
        singleRowHeader = Math.max(...tops) - Math.min(...tops) <= 8

        const primaryBtns = buttons.filter((b) => {
          const cls = b.className || ''
          return cls.includes('bg-blue-600') || cls.includes('bg-[#2563EB]')
        })
        if (primaryBtns.length === 1) {
          const primaryRight = primaryBtns[0].getBoundingClientRect().right
          const maxRight = Math.max(...rects.map((r) => r.right))
          primaryIsFarRight = Math.abs(maxRight - primaryRight) <= 4
        }
      }
    }
  }

  // Detect unintended raw ASCII operators in visible body text
  const bodyText = (document.body?.innerText || '').trim()
  const rawOperatorMatches = bodyText.match(/(?:>=|<=|!=)/g) || []

  // Detect untranslated raw English GoTrue / FastAPI errors
  const leakedEnglishErrors = (
    bodyText.match(
      /Invalid login credentials|Email not confirmed|Failed to load profile|Internal Server Error|Daily worked hours \(/gi,
    ) || []
  )

  return {
    url: window.location.pathname,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    overflowX,
    singleRowHeader,
    primaryIsFarRight,
    headerButtonCount,
    rawOperatorCount: rawOperatorMatches.length,
    leakedEnglishErrorCount: leakedEnglishErrors.length,
    ok:
      overflowX === 0 &&
      singleRowHeader &&
      primaryIsFarRight &&
      rawOperatorMatches.length === 0 &&
      leakedEnglishErrors.length === 0,
  }
}
