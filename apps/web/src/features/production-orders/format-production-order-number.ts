export function formatProductionOrderNumber(number: number) {
  return String(number).padStart(5, '0')
}
