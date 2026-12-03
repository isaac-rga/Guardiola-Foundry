import Product from '#models/product'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

export async function lockProductIncludingDeleted(
  productId: string | number,
  trx: TransactionClientContract
) {
  const productQuery = Product.query({ client: trx })
    .where(typeof productId === 'string' ? 'publicId' : 'id', productId)
    .forUpdate()
  Product.includeDeleted(productQuery)

  return productQuery.first()
}
