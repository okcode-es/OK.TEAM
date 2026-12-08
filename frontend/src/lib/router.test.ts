import { describe, expect, it } from 'vitest'
import { buildWorkspacePath, parseWorkspaceLocation } from './router'

describe('workspace router', () => {
  it('parses root and known workspace sections', () => {
    expect(parseWorkspaceLocation('/')).toEqual({
      section: 'dashboard',
      employeeId: null,
    })
    expect(parseWorkspaceLocation('/leaves')).toEqual({
      section: 'leaves',
      employeeId: null,
    })
    expect(parseWorkspaceLocation('/kiosk')).toEqual({
      section: 'kiosk',
      employeeId: null,
    })
  })

  it('parses encoded employee detail paths safely', () => {
    expect(parseWorkspaceLocation('/employees/emp-123')).toEqual({
      section: 'employees',
      employeeId: 'emp-123',
    })
    expect(parseWorkspaceLocation('/employees/a%20b')).toEqual({
      section: 'employees',
      employeeId: 'a b',
    })
    // Invalid percent encoding falls back to raw segment instead of throwing
    expect(parseWorkspaceLocation('/employees/%E0%A4%A')).toEqual({
      section: 'employees',
      employeeId: '%E0%A4%A',
    })
  })

  it('falls back to dashboard on unknown paths', () => {
    expect(parseWorkspaceLocation('/non-existent-route')).toEqual({
      section: 'dashboard',
      employeeId: null,
    })
  })

  it('builds canonical paths for dashboard, sections, and employee 360', () => {
    expect(buildWorkspacePath({ section: 'dashboard', employeeId: null })).toBe(
      '/',
    )
    expect(
      buildWorkspacePath({ section: 'dashboard', employeeId: 'emp-42' }),
    ).toBe('/employees/emp-42')
    expect(
      buildWorkspacePath({ section: 'employees', employeeId: 'emp/1' }),
    ).toBe('/employees/emp%2F1')
    expect(buildWorkspacePath({ section: 'payroll', employeeId: null })).toBe(
      '/payroll',
    )
  })
})
