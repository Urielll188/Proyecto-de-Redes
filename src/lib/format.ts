export const formatMoney = (value: { toString(): string } | number, currency = 'MXN') =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(Number(value))

export const formatDate = (value: Date, timeZone = 'America/Mexico_City') =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone }).format(value)
