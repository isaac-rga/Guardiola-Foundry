import type Product from '#models/product'
import type ProductVariant from '#models/product_variant'

export function isAvailableProduct(product: Product) {
  return product.deletedAt === null && product.productStatus === 'active'
}

export function isAvailableProductVariant(variant: ProductVariant, product: Product) {
  return variant.deletedAt === null && variant.status === 'active' && isAvailableProduct(product)
}
