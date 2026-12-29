export function romanAge(age: number | null): string | null {
  if (age === null || !Number.isInteger(age) || age < 1 || age > 150) return null
  const digits = [[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']] as const
  let remaining = age
  let numeral = ''
  for (const [value, symbol] of digits) {
    while (remaining >= value) { numeral += symbol; remaining -= value }
  }
  return numeral
}

export function coverDate(date: string | null, timezone: string) {
  if (!date) return 'Data a definir'
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: timezone,
  }).format(new Date(date))
}
