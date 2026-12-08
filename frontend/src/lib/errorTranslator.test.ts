import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import {
  TranslatedApiError,
  createTranslatedApiError,
  resolveApiErrorKey,
  translateApiError,
} from './errorTranslator'

describe('errorTranslator', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  it('maps Supabase GoTrue error codes and legacy English messages without leaking English', async () => {
    expect(resolveApiErrorKey({ code: 'invalid_credentials' })).toBe(
      'errors.AUTH_INVALID_CREDENTIALS',
    )
    expect(resolveApiErrorKey(new Error('Invalid login credentials'))).toBe(
      'errors.AUTH_INVALID_CREDENTIALS',
    )
    expect(resolveApiErrorKey({ code: 'email_not_confirmed' })).toBe(
      'errors.AUTH_EMAIL_NOT_CONFIRMED',
    )
    expect(resolveApiErrorKey({ code: 'over_request_rate_limit' })).toBe(
      'errors.AUTH_RATE_LIMITED',
    )

    const zhMsg = translateApiError({ code: 'invalid_credentials' })
    expect(zhMsg).not.toMatch(/invalid login credentials/i)

    await i18n.changeLanguage('es-ES')
    const esMsg = translateApiError({ code: 'invalid_credentials' })
    expect(esMsg).not.toBe(zhMsg)
    expect(esMsg).not.toMatch(/invalid login credentials/i)
  })

  it('classifies network errors and HTTP 429 cleanly', () => {
    const retryable = new Error('fetch failed')
    retryable.name = 'AuthRetryableFetchError'
    expect(resolveApiErrorKey(retryable)).toBe('errors.NETWORK_ERROR')
    expect(resolveApiErrorKey(new TypeError('Failed to fetch'))).toBe(
      'errors.NETWORK_ERROR',
    )
    expect(resolveApiErrorKey({ status: 429 })).toBe('errors.HTTP_429')
  })

  it('prevents double translation on TranslatedApiError and re-translates on locale switch', async () => {
    const err = createTranslatedApiError({ code: 'invalid_credentials' })
    expect(err).toBeInstanceOf(TranslatedApiError)
    expect(err.i18nKey).toBe('errors.AUTH_INVALID_CREDENTIALS')
    expect(createTranslatedApiError(err)).toBe(err)

    const zhText = translateApiError(err)
    await i18n.changeLanguage('es-ES')
    const esText = translateApiError(err)
    expect(esText).not.toBe(zhText)
  })
})
