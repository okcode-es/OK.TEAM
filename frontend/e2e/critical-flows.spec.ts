import { expect, test } from '@playwright/test'
import {
  assertNoHorizontalOverflow,
  attachRuntimeErrorGuard,
  IDS,
  installMockApi,
} from './mockApi'

test.describe('okTeam 5-Flow Critical Regression Suite', () => {
  test('Flow 1: Login bilingual switch (zh-CN <-> es-ES) & Dev Auth Owner sign-in', async ({
    page,
  }) => {
    const assertNoErrors = attachRuntimeErrorGuard(page)
    await installMockApi(page, { role: 'owner', preAuthenticate: false, locale: 'zh-CN' })

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')

    await expect(page.getByText('okTeam HR').first()).toBeVisible()
    await assertNoHorizontalOverflow(page)

    // Switch locale zh-CN -> es-ES -> zh-CN on LoginPage
    const esButton = page.getByRole('button', { name: 'ES' }).first()
    await esButton.click()
    await expect(page.locator('html')).toHaveAttribute('lang', /es/i)

    const zhButton = page.getByRole('button', { name: '中文' }).first()
    await zhButton.click()

    // Open Dev Login drawer and authenticate as Owner
    await page.getByRole('button', { name: /Dev Login/i }).click()
    await page.getByRole('button', { name: /Owner/i }).click()

    // Lands cleanly on Admin Dashboard with tenant name visible
    await expect(page.getByText('Dragon Market').first()).toBeVisible()
    await assertNoHorizontalOverflow(page)
    assertNoErrors()
  })

  test('Flow 2: Admin Dashboard deep-link -> Pending Leave Approval action', async ({ page }) => {
    const assertNoErrors = attachRuntimeErrorGuard(page)
    const state = await installMockApi(page, {
      role: 'owner',
      preAuthenticate: true,
      locale: 'zh-CN',
    })

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')

    // Click pending leaves deep-link badge from Dashboard into Leaves -> Approvals workbench
    const pendingBadge = page.getByRole('button', { name: /待审批请假/ }).first()
    await expect(pendingBadge).toBeVisible()
    await pendingBadge.click()

    // Verify pending leave request for Zhou Lin is listed and approve it
    await expect(page.getByText('Zhou Lin').first()).toBeVisible()
    const approveBtn = page.getByRole('button', { name: /终审通过|批准/ }).first()
    await expect(approveBtn).toBeVisible()
    await approveBtn.click()

    await expect.poll(() => state.reviewCalls.length).toBe(1)
    expect(state.reviewCalls[0]).toEqual({ leaveId: IDS.leavePending, approve: true })
    await assertNoHorizontalOverflow(page)
    assertNoErrors()
  })

  test('Flow 3: Mobile (390x844) Employee Dashboard & Live Clock-In without overflow', async ({
    page,
  }) => {
    const assertNoErrors = attachRuntimeErrorGuard(page)
    const state = await installMockApi(page, {
      role: 'employee',
      preAuthenticate: true,
      locale: 'zh-CN',
    })

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')

    const clockInButton = page.getByRole('button', { name: /上班打卡/ }).first()
    await expect(clockInButton).toBeVisible()
    await assertNoHorizontalOverflow(page)

    await clockInButton.click()
    await expect.poll(() => state.clockCalls.length).toBe(1)
    expect(state.clockCalls[0]?.event_type).toBe('clock_in')

    // After clocking in, clock-out / pause controls appear with zero horizontal overflow
    await expect(page.getByRole('button', { name: /下班签退|暂停休息/ }).first()).toBeVisible()
    await assertNoHorizontalOverflow(page)
    assertNoErrors()
  })

  test('Flow 4: Employees directory search -> 360 Profile renders masked PII only', async ({
    page,
  }) => {
    const assertNoErrors = attachRuntimeErrorGuard(page)
    await installMockApi(page, { role: 'owner', preAuthenticate: true, locale: 'zh-CN' })

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/employees')

    await expect(page.getByText('Zhou Lin').first()).toBeVisible()
    await expect(page.getByText('Elena Garcia Lopez').first()).toBeVisible()

    // Open 360 Employee Profile directly
    await page.goto(`/employees/${IDS.empZhou}`)
    await expect(page.getByRole('heading', { name: 'Zhou Lin' })).toBeVisible()
    await expect(page.locator('main').getByText('EMP-001').first()).toBeVisible()

    // GDPR Data Minimization: masked PII shown, raw NIE/IBAN never present by default
    const bodyText = await page.locator('main').innerText()
    expect(bodyText).not.toContain('12345678Z')
    expect(bodyText).not.toContain('ES9121000418450200051332')
    await assertNoHorizontalOverflow(page)
    assertNoErrors()
  })

  test('Flow 5: Payroll Monthly Closing readiness blocker & Weekly Schedule render sweep', async ({
    page,
  }) => {
    const assertNoErrors = attachRuntimeErrorGuard(page)
    await installMockApi(page, { role: 'owner', preAuthenticate: true, locale: 'zh-CN' })

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/payroll')

    // Verify readiness preview, PENDING_LEAVE blocker alert, and disabled Close button
    await expect(page.getByRole('alert')).toContainText('Zhou Lin')
    await expect(page.getByRole('button', { name: '前往年假与请假' })).toBeVisible()
    await expect(page.getByRole('button', { name: '月度关账并生成月报' })).toBeDisabled()
    await expect(page.locator('main').getByText('160.00 h').first()).toBeVisible()
    await assertNoHorizontalOverflow(page)

    // Navigate via SPA sidebar to Weekly Schedule grid and verify published shift row renders cleanly
    await page.getByRole('button', { name: '排班日历' }).click()
    await expect(page.locator('main').getByText('Zhou Lin').first()).toBeVisible()
    await assertNoHorizontalOverflow(page)
    assertNoErrors()
  })
})
