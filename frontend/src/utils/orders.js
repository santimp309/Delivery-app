export const ORDER_STATUSES = ['pending', 'confirmed', 'on_the_way', 'delivered', 'rejected', 'cancelled']

export const ORDER_STATUS_LABELS = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  on_the_way: 'En camino',
  delivered: 'Entregado',
  rejected: 'Rechazado',
  cancelled: 'Cancelado'
}

export const FINAL_STATUSES = ['delivered', 'rejected', 'cancelled']

export const OPERATOR_TRANSITIONS = {
  pending: [
    { to: 'confirmed', label: 'Confirmar', variant: 'primary' },
    { to: 'rejected', label: 'Rechazar', variant: 'danger' }
  ],
  confirmed: [{ to: 'on_the_way', label: 'Marcar en camino', variant: 'primary' }],
  on_the_way: [{ to: 'delivered', label: 'Marcar entregado', variant: 'primary' }]
}

export const FILTER_OPTIONS = [
  { value: null, label: 'Todos' },
  ...ORDER_STATUSES.map((status) => ({ value: status, label: ORDER_STATUS_LABELS[status] }))
]

const LOCALE = 'es-BO'
const EMPTY_DATE_LABEL = '—'

const AMOUNT_FORMAT = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'BOB' })
const DATE_FORMAT = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' })

function normalizeSqliteDate(value) {
  const text = String(value)
  return text.includes('T') ? text : `${text.replace(' ', 'T')}Z`
}

export function formatAmount(value) {
  return AMOUNT_FORMAT.format(Number(value) || 0)
}

export function formatDate(value) {
  if (!value) {
    return EMPTY_DATE_LABEL
  }

  return DATE_FORMAT.format(new Date(normalizeSqliteDate(value)))
}
