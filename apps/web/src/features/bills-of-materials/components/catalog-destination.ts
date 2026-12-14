import type { BillOfMaterialsSummary } from '@guardiola-foundry/shared-types'

export function catalogDestination({
  product,
  productVariant,
}: BillOfMaterialsSummary) {
  if (productVariant)
    return `Variant ${productVariant.name} of ${productVariant.product.name}`
  if (product) return `Product ${product.name}`
  return 'No catalog association'
}
