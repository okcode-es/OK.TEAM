import fs from 'node:fs'
import path from 'node:path'
import { chromium, type Browser, type Page } from 'playwright'
import {
  installVirtualCursor,
  naturalPause,
  smoothClick,
  smoothMoveTo,
} from './cursor.js'
import {
  loadPromoConfig,
  OUTPUT_DIR,
  RAW_DIR,
  TIMELINE_PATH,
  toStudioRelativePath,
  type BeatId,
  type PromoConfig,
  type SceneId,
  type TimelineBeat,
  type TimelineDocument,
  type TimelineScene,
} from './types.js'

class SceneClock {
  private readonly rawOriginMs: number
  private trimStartMs = 0
  private readonly beats: TimelineBeat[] = []

  constructor(private readonly sceneId: SceneId) {
    this.rawOriginMs = Date.now()
  }

  markTrimStart(): void {
    this.trimStartMs = Math.max(0, Date.now() - this.rawOriginMs)
  }

  nowRelativeMs(): number {
    return Math.max(0, Date.now() - this.rawOriginMs - this.trimStartMs)
  }

  async recordBeat<T>(
    id: BeatId,
    label: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const startMs = this.nowRelativeMs()
    const result = await fn()
    const endMs = Math.max(startMs + 500, this.nowRelativeMs())
    this.beats.push({
      id,
      sceneId: this.sceneId,
      label,
      startMs,
      endMs,
    })
    return result
  }

  snapshot(): {
    trimStartMs: number
    durationMs: number
    beats: TimelineBeat[]
  } {
    const lastBeatEnd =
      this.beats.length > 0 ? this.beats[this.beats.length - 1].endMs : 0
    return {
      trimStartMs: this.trimStartMs,
      durationMs: Math.max(this.nowRelativeMs(), lastBeatEnd),
      beats: [...this.beats],
    }
  }
}

async function ensureChineseLocaleOnLogin(page: Page): Promise<void> {
  const zhBtn = page
    .locator('div[role="group"] button', { hasText: /中文|中/ })
    .first()
  if ((await zhBtn.count()) > 0 && (await zhBtn.isVisible())) {
    const pressed = await zhBtn.getAttribute('aria-pressed')
    if (pressed !== 'true') {
      await zhBtn.click()
      await naturalPause(page, 200)
    }
  }
}

async function ensureChineseLocaleInShell(page: Page): Promise<void> {
  const zhBtn = page.locator('header div[role="group"] button', {
    hasText: '中文',
  })
  if ((await zhBtn.count()) > 0 && (await zhBtn.isVisible())) {
    const pressed = await zhBtn.getAttribute('aria-pressed')
    if (pressed !== 'true') {
      await zhBtn.click()
      await naturalPause(page, 250)
    }
  }
}

async function signIn(
  page: Page,
  config: PromoConfig,
  email: string,
  password: string,
  animated: boolean,
): Promise<void> {
  await page.locator('h2').first().waitFor({ state: 'visible', timeout: 20_000 })
  await ensureChineseLocaleOnLogin(page)

  if (config.authMode === 'password' && password) {
    const emailInput = page.locator('#email')
    const passwordInput = page.locator('#current-password')
    const submitBtn = page.locator('form button[type="submit"]').first()

    if (animated) {
      await smoothClick(page, emailInput, { postClickPauseMs: 180 })
      await emailInput.fill(email)
      await smoothClick(page, passwordInput, { postClickPauseMs: 180 })
      await passwordInput.fill(password)
      await smoothClick(page, submitBtn, { postClickPauseMs: 400 })
    } else {
      await emailInput.fill(email)
      await passwordInput.fill(password)
      await submitBtn.click()
    }
  } else {
    const devTrigger = page.locator('button', { hasText: 'Dev Login' }).first()
    await devTrigger.waitFor({ state: 'visible', timeout: 10_000 })

    if (animated) {
      await smoothClick(page, devTrigger, { postClickPauseMs: 320 })
    } else {
      await devTrigger.click()
    }

    const devDialog = page.locator('div[role="dialog"]').last()
    await devDialog.waitFor({ state: 'visible', timeout: 10_000 })

    const devEmailInput = devDialog.locator('input[name="devEmail"]')
    const devSubmitBtn = devDialog.locator('form button[type="submit"]')

    if (animated) {
      await smoothClick(page, devEmailInput, { postClickPauseMs: 180 })
      await devEmailInput.fill(email)
      await smoothClick(page, devSubmitBtn, { postClickPauseMs: 360 })
    } else {
      await devEmailInput.fill(email)
      await devSubmitBtn.click()
    }
  }

  await page.locator('main h1').first().waitFor({
    state: 'visible',
    timeout: 25_000,
  })
  await ensureChineseLocaleInShell(page)
}

async function saveContextVideo(
  page: Page,
  targetPath: string,
): Promise<string> {
  const video = page.video()
  const context = page.context()
  await context.close()
  if (!video) {
    throw new Error(`Playwright did not produce a video for ${targetPath}`)
  }
  fs.mkdirSync(path.dirname(targetPath), { recursive: true })
  await video.saveAs(targetPath)
  await video.delete().catch(() => undefined)
  return targetPath
}

async function recordScene1Mobile(
  browser: Browser,
  config: PromoConfig,
): Promise<TimelineScene> {
  const viewport = { width: 390, height: 844 }
  const deviceScaleFactor = 2

  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    timezoneId: 'Europe/Madrid',
    recordVideo: {
      dir: RAW_DIR,
      // Keep recordVideo.size equal to viewport so Chromium screencast fills 100% without gray padding
      size: {
        width: viewport.width,
        height: viewport.height,
      },
    },
  })

  await installVirtualCursor(context)
  const page = await context.newPage()
  const clock = new SceneClock('scene1_mobile')

  await page.goto(config.baseUrl, { waitUntil: 'networkidle' })
  clock.markTrimStart()

  // Beat 1: Mobile login -> Home dashboard
  await clock.recordBeat('scene1_login', '手机端登录并进入首页', async () => {
    await naturalPause(page, 650)
    await signIn(
      page,
      config,
      config.mobileEmail,
      config.mobilePassword,
      true,
    )

    // If a manager/owner email is used for mobile recording, switch to employee view
    const employeeViewBtn = page.locator('main div[role="group"] button', {
      hasText: '员工视角',
    })
    if ((await employeeViewBtn.count()) > 0 && (await employeeViewBtn.isVisible())) {
      await smoothClick(page, employeeViewBtn, { postClickPauseMs: 550 })
    }

    await naturalPause(page, 950)
  })

  // Beat 2: Mobile clock-in button
  await clock.recordBeat('scene1_clock_in', '手机端点击上班打卡', async () => {
    const mainClockIn = page
      .locator('main button', { hasText: '上班打卡' })
      .first()
    const floatingClockIn = page
      .locator('button', { hasText: '上班打卡' })
      .first()

    if ((await mainClockIn.count()) > 0 && (await mainClockIn.isVisible())) {
      await smoothClick(page, mainClockIn, { postClickPauseMs: 1300 })
    } else if (
      (await floatingClockIn.count()) > 0 &&
      (await floatingClockIn.isVisible())
    ) {
      await smoothClick(page, floatingClockIn, { postClickPauseMs: 1300 })
    } else {
      // Fallback when demo account is already clocked in today
      const activeAction = page
        .locator('main button', { hasText: /暂停休息|恢复工作/ })
        .first()
      if ((await activeAction.count()) > 0 && (await activeAction.isVisible())) {
        console.warn(
          '[promo-studio] Scene 1 account is already clocked in; demonstrating break toggle instead.',
        )
        await smoothClick(page, activeAction, { postClickPauseMs: 1200 })
      } else {
        await naturalPause(page, 1200)
      }
    }
  })

  // Beat 3: Open Leaves -> Create Sick Leave -> Reveal Medical Certificate Upload
  await clock.recordBeat(
    'scene1_sick_leave_upload',
    '打开请假并展示病假证明上传界面',
    async () => {
      const mobileAppsTab = page
        .locator('nav[aria-label="移动端底部导航"] button', { hasText: '应用' })
        .first()
      await smoothClick(page, mobileAppsTab, { postClickPauseMs: 420 })

      const leavesTile = page
        .locator('main button', { hasText: '年假与请假' })
        .first()
      await smoothClick(page, leavesTile, { postClickPauseMs: 550 })

      const createLeaveBtn = page
        .locator('main button', { hasText: '申请休假' })
        .first()
      await smoothClick(page, createLeaveBtn, { postClickPauseMs: 480 })

      const leaveTypeTrigger = page.locator('#leave-type')
      await smoothClick(page, leaveTypeTrigger, { postClickPauseMs: 320 })

      const sickLeaveOption = page
        .locator('[role="option"]', { hasText: /医疗病假|Baja IT/ })
        .first()
      await smoothClick(page, sickLeaveOption, { postClickPauseMs: 520 })

      const justificanteInput = page.locator('#leave-justificante')
      await justificanteInput.waitFor({ state: 'visible', timeout: 10_000 })
      await smoothMoveTo(page, justificanteInput, { settleMs: 1550 })
    },
  )

  await naturalPause(page, 450)
  const snap = clock.snapshot()
  const rawVideoAbs = await saveContextVideo(
    page,
    path.join(RAW_DIR, 'scene1_mobile.webm'),
  )

  return {
    id: 'scene1_mobile',
    title: '手机端登录打卡与病假证明上传',
    rawVideoPath: toStudioRelativePath(rawVideoAbs),
    trimStartMs: snap.trimStartMs,
    durationMs: snap.durationMs,
    viewport,
    deviceScaleFactor,
    beats: snap.beats,
  }
}

async function hoverBlueAndYellowBars(page: Page): Promise<void> {
  const weekToggle = page
    .locator('main div[role="group"] button', { hasText: /^周$/ })
    .first()
  if ((await weekToggle.count()) > 0 && (await weekToggle.isVisible())) {
    await weekToggle.click()
    await naturalPause(page, 450)
  }

  const dualBarRow = page
    .locator('main td div.rounded-full', {
      has: page.locator('button.bg-blue-600'),
    })
    .filter({
      has: page.locator('button.bg-amber-400'),
    })
    .first()

  // If the current week has no recorded work+break bars yet (e.g. Monday/Tuesday),
  // step back to the most recent week that has both blue work and yellow break segments.
  const prevPeriodBtn = page
    .locator('main button[aria-label*="上一"], main button[aria-label*="anterior"]')
    .first()
  for (let step = 0; step < 4; step++) {
    const hasDual = (await dualBarRow.count()) > 0
    const hasBlue = (await page.locator('main td button.bg-blue-600').count()) > 0
    const hasYellow =
      (await page.locator('main td button.bg-amber-400').count()) > 0
    if (hasDual || (hasBlue && hasYellow)) break
    if ((await prevPeriodBtn.count()) === 0) break
    await smoothClick(page, prevPeriodBtn, {
      durationMs: 320,
      postClickPauseMs: 650,
    })
  }

  let workBar = dualBarRow.locator('button.bg-blue-600').first()
  let breakBar = dualBarRow.locator('button.bg-amber-400').first()

  if ((await dualBarRow.count()) === 0) {
    workBar = page.locator('main td button.bg-blue-600').first()
    breakBar = page.locator('main td button.bg-amber-400').first()
  }

  if ((await workBar.count()) > 0 && (await workBar.isVisible())) {
    await smoothMoveTo(page, workBar, { durationMs: 520, settleMs: 1450 })
  } else {
    console.warn(
      '[promo-studio] No blue work segment (button.bg-blue-600) visible in current week.',
    )
    await naturalPause(page, 900)
  }

  if ((await breakBar.count()) > 0 && (await breakBar.isVisible())) {
    await smoothMoveTo(page, breakBar, {
      durationMs: 420,
      arcIntensity: 10,
      settleMs: 1450,
    })
  } else {
    console.warn(
      '[promo-studio] No yellow break segment (button.bg-amber-400) visible in current week.',
    )
    await naturalPause(page, 900)
  }
}

async function recordScene2Desktop(
  browser: Browser,
  config: PromoConfig,
): Promise<TimelineScene> {
  const viewport = { width: 1280, height: 800 }
  const deviceScaleFactor = 2

  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    locale: 'zh-CN',
    timezoneId: 'Europe/Madrid',
    recordVideo: {
      dir: RAW_DIR,
      // Keep recordVideo.size equal to viewport so Chromium screencast fills 100% without gray padding
      size: { width: viewport.width, height: viewport.height },
    },
  })

  await installVirtualCursor(context)
  const page = await context.newPage()
  const clock = new SceneClock('scene2_desktop')

  await page.goto(config.baseUrl, { waitUntil: 'networkidle' })
  await signIn(
    page,
    config,
    config.desktopEmail,
    config.desktopPassword,
    false,
  )
  await page.getByText(/Who's in/i).first().waitFor({
    state: 'visible',
    timeout: 20_000,
  })
  await naturalPause(page, 500)

  // Start Scene 2 timeline cleanly on Desktop Dashboard ("Who's in")
  clock.markTrimStart()

  // Beat 1: Desktop Dashboard Who's in overview
  await clock.recordBeat('scene2_whos_in', "桌面端首页 Who's in", async () => {
    const whoCard = page
      .locator('main div', { has: page.getByText(/Who's in/i) })
      .filter({ has: page.locator('div.divide-y button') })
      .last()

    await smoothMoveTo(page, whoCard, {
      offsetY: -80,
      durationMs: 520,
      settleMs: 420,
    })

    const rows = whoCard.locator('div.divide-y button')
    const rowCount = await rows.count()
    const previewIndices = [0, 2, 3].filter((idx) => idx < rowCount)

    for (const idx of previewIndices) {
      await smoothMoveTo(page, rows.nth(idx), {
        durationMs: 360,
        arcIntensity: 12,
        settleMs: 560,
      })
    }

    await naturalPause(page, 400)
  })

  // Beat 2: Weekly attendance -> Hover blue work bar + yellow break bar
  await clock.recordBeat(
    'scene2_weekly_attendance',
    '周考勤悬停蓝工作条与黄休息条',
    async () => {
      const attendanceNav = page
        .locator('nav[aria-label="Main navigation"] button', {
          hasText: '考勤台账',
        })
        .first()
      await smoothClick(page, attendanceNav, { postClickPauseMs: 850 })

      if (config.collapseSidebarOnAttendance) {
        const collapseBtn = page
          .locator('aside button[aria-label="收起侧边栏"]')
          .first()
        if ((await collapseBtn.count()) > 0 && (await collapseBtn.isVisible())) {
          await smoothClick(page, collapseBtn, { postClickPauseMs: 350 })
        }
      }

      await page
        .locator('main table')
        .first()
        .waitFor({ state: 'visible', timeout: 15_000 })
      await naturalPause(page, 450)
      await hoverBlueAndYellowBars(page)
    },
  )

  // Beat 3: Switch to Spanish + Reveal RDL 8/2019 PDF & ITSS CSV compliance export
  await clock.recordBeat(
    'scene2_locale_and_export',
    '切换西语并展示合规导出菜单',
    async () => {
      const esSwitchBtn = page
        .locator('header div[role="group"] button', { hasText: /^ES$/ })
        .first()
      await smoothClick(page, esSwitchBtn, { postClickPauseMs: 1150 })

      const moreActionsBtn = page
        .locator(
          'main button[aria-label="Más acciones"], main button[aria-label="更多操作"]',
        )
        .first()
      await smoothClick(page, moreActionsBtn, { postClickPauseMs: 420 })

      const exportPdfBtn = page
        .locator('div[role="menu"] button[role="menuitem"]', { hasText: /PDF/i })
        .first()
      const exportCsvBtn = page
        .locator('div[role="menu"] button[role="menuitem"]', { hasText: /CSV/i })
        .first()

      if ((await exportPdfBtn.count()) > 0 && (await exportPdfBtn.isVisible())) {
        if (config.triggerExport) {
          await smoothClick(page, exportPdfBtn, { postClickPauseMs: 1100 })
        } else {
          await smoothMoveTo(page, exportPdfBtn, {
            durationMs: 380,
            settleMs: 1100,
          })
          if (
            (await exportCsvBtn.count()) > 0 &&
            (await exportCsvBtn.isVisible())
          ) {
            await smoothMoveTo(page, exportCsvBtn, {
              durationMs: 300,
              arcIntensity: 8,
              settleMs: 850,
            })
          }
        }
      }
    },
  )

  await naturalPause(page, 500)
  const snap = clock.snapshot()
  const rawVideoAbs = await saveContextVideo(
    page,
    path.join(RAW_DIR, 'scene2_desktop.webm'),
  )

  return {
    id: 'scene2_desktop',
    title: "桌面端 Who's in、周考勤蓝黄条与西语合规导出",
    rawVideoPath: toStudioRelativePath(rawVideoAbs),
    trimStartMs: snap.trimStartMs,
    durationMs: snap.durationMs,
    viewport,
    deviceScaleFactor,
    beats: snap.beats,
  }
}

async function main(): Promise<void> {
  const config = loadPromoConfig()
  fs.mkdirSync(RAW_DIR, { recursive: true })
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })

  console.log(`[promo-studio] Recording against ${config.baseUrl} (auth=${config.authMode})`)
  const browser = await chromium.launch({ headless: config.headless })

  try {
    console.log('[promo-studio] Recording Scene 1 (mobile 390x844 @2x)...')
    const scene1 = await recordScene1Mobile(browser, config)

    console.log('[promo-studio] Recording Scene 2 (desktop 1280x800 @2x)...')
    const scene2 = await recordScene2Desktop(browser, config)

    const timeline: TimelineDocument = {
      version: 1,
      generatedAt: new Date().toISOString(),
      baseUrl: config.baseUrl,
      scenes: [scene1, scene2],
    }

    fs.writeFileSync(TIMELINE_PATH, JSON.stringify(timeline, null, 2) + '\n', 'utf8')
    console.log(`[promo-studio] Saved timeline -> ${TIMELINE_PATH}`)
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error('[promo-studio] Recording failed:', err)
  process.exit(1)
})
