import { expect, it } from 'vitest'
import { formatAmount, formatDate } from '../src/utils/orders'

it('interpreta el reloj de SQLite como UTC y respeta el offset ISO explícito', () => {
  const local = new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium', timeStyle: 'short' })
  const expected = local.format(new Date('2026-12-14T15:00:00Z'))
  expect(formatDate('2026-12-14 15:00:00')).toBe(expected)
  expect(formatDate('2026-12-14T11:00:00-04:00')).toBe(expected)
})

it('muestra un guion para fecha ausente', () => {
  expect(formatDate(null)).toBe('—')
})

it('formatea cadenas numéricas en bolivianos y usa cero si no hay monto', () => {
  const currency = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' })
  expect(formatAmount('12.5')).toBe(currency.format(12.5))
  expect(formatAmount(undefined)).toBe(currency.format(0))
})
