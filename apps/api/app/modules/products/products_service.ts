import app from '@adonisjs/core/services/app'
import Collection from '#models/collection'
import Product from '#models/product'
import ProductVariant from '#models/product_variant'
import { createInitialProductVariant } from '#modules/products/product_variants_service'
import { lockProductIncludingDeleted } from '#modules/products/lock_product'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  CreateProductRequest,
  DeletedProductDetail,
  GetProductResponse,
  InactivateProductRequest,
  ListProductsQuery,
  ListProductsResponse,
  ProductDetail,
  ProductSummary,
  UpdateProductRequest,
} from '@guardiola-foundry/shared-types'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'

const DEFAULT_LIFECYCLE_STATUS = 'concept'
const DEFAULT_PRODUCT_STATUS = 'active'
const PRODUCT_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const PRODUCT_ID_LENGTH = 6
const PRODUCT_IMAGE_DIRECTORY = app.makePath('tmp/product-images')

export async function listProducts(options: ListProductsQuery = {}): Promise<ListProductsResponse> {
  const productsQuery = options?.includeDeleted ? Product.queryWithDeleted() : Product.query()

  if (options.search) {
    productsQuery.whereRaw("name ILIKE ? ESCAPE '!'", [
      `%${escapeLikePattern(options.search.trim())}%`,
    ])
  }

  const [products, collections] = await Promise.all([
    productsQuery.preload('collection').preload('createdBy').orderBy('createdAt', 'desc'),
    loadCollections(),
  ])

  return {
    products: products.map(serializeProductSummary),
    collections: collections.map(serializeCollection),
  }
}

function escapeLikePattern(value: string) {
  return value.replace(/[!%_]/g, '!$&')
}

export async function createProduct(
  createdByUserId: number,
  payload: CreateProductRequest
): Promise<ProductSummary | 'collection-not-found'> {
  const collectionId = payload.collectionId ?? null

  if (collectionId !== null) {
    const collection = await Collection.find(collectionId)

    if (!collection) {
      return 'collection-not-found'
    }
  }

  return db.transaction(async (trx) => {
    const product = await createProductWithBaseVariant(createdByUserId, payload, trx)
    await preloadProductRelations(product)

    return serializeProductSummary(product)
  })
}

export async function createProductWithBaseVariant(
  createdByUserId: number,
  payload: CreateProductRequest,
  trx: TransactionClientContract
) {
  const product = await Product.create(
    {
      publicId: await generateProductId(trx),
      name: payload.name,
      lifecycleStatus: payload.lifecycleStatus ?? DEFAULT_LIFECYCLE_STATUS,
      productStatus: DEFAULT_PRODUCT_STATUS,
      productCategory: null,
      shortDescription: null,
      collectionId: payload.collectionId ?? null,
      createdByUserId,
    },
    { client: trx }
  )

  await createInitialProductVariant(product.id, trx)
  return product
}

export async function getProduct(productId: string): Promise<GetProductResponse | 'not-found'> {
  const product = await Product.queryWithDeleted()
    .where('publicId', productId)
    .preload('collection')
    .preload('createdBy')
    .first()

  if (!product) {
    return 'not-found'
  }

  if (product.deletedAt) {
    return {
      state: 'deleted',
      product: serializeDeletedProductDetail(product),
    }
  }

  const collections = await loadCollections()

  return {
    state: 'active',
    product: serializeProductDetail(product),
    collections: collections.map(serializeCollection),
  }
}

export async function updateProduct(
  productId: string,
  payload: UpdateProductRequest,
  options?: {
    imageFile?: MultipartFile | null
    removeImage?: boolean
  }
): Promise<ProductDetail | 'collection-not-found' | 'not-found'> {
  const product = await Product.query()
    .where('publicId', productId)
    .preload('collection')
    .preload('createdBy')
    .first()

  if (!product) {
    return 'not-found'
  }

  const collectionId = payload.collectionId ?? null

  if (collectionId !== null) {
    const collection = await Collection.find(collectionId)

    if (!collection) {
      return 'collection-not-found'
    }
  }

  product.merge({
    name: payload.name,
    shortDescription: payload.shortDescription,
    lifecycleStatus: payload.lifecycleStatus,
    productCategory: payload.productCategory,
    collectionId,
  })

  if (options?.imageFile) {
    await replaceStoredProductImage(product, options.imageFile)
  } else if (options?.removeImage) {
    await clearStoredProductImage(product)
  }

  await product.save()
  await preloadProductRelations(product)

  return serializeProductDetail(product)
}

export async function activateProduct(productId: string): Promise<ProductDetail | 'not-found'> {
  return db.transaction(async (trx) => {
    const product = await lockProductIncludingDeleted(productId, trx)

    if (!product || product.deletedAt) {
      return 'not-found'
    }

    product.productStatus = 'active'
    await product.save()
    await preloadProductRelations(product)

    return serializeProductDetail(product)
  })
}

export async function inactivateProduct(
  productId: string,
  payload: InactivateProductRequest
): Promise<ProductDetail | 'not-found'> {
  return db.transaction(async (trx) => {
    const product = await lockProductIncludingDeleted(productId, trx)

    if (!product || product.deletedAt) {
      return 'not-found'
    }

    if (payload.inactivateVariants === true) {
      await ProductVariant.query({ client: trx })
        .where('productId', product.id)
        .where('status', 'active')
        .update({ status: 'inactive' })
    }

    product.productStatus = 'inactive'
    await product.save()
    await preloadProductRelations(product)

    return serializeProductDetail(product)
  })
}

export async function softDeleteProduct(productId: string): Promise<'not-found' | 'deleted'> {
  const product = await Product.query().where('publicId', productId).first()

  if (!product) {
    return 'not-found'
  }

  product.productStatus = 'inactive'
  await product.softDelete()

  return 'deleted'
}

export async function restoreProduct(productId: string): Promise<'not-found' | 'restored'> {
  return db.transaction(async (trx) => {
    const product = await lockProductIncludingDeleted(productId, trx)

    if (!product || !product.deletedAt) {
      return 'not-found'
    }

    const existingVariant = await ProductVariant.query({ client: trx })
      .where('productId', product.id)
      .forUpdate()
      .first()

    if (!existingVariant) {
      await createInitialProductVariant(product.id, trx)
    }

    await product.restore()
    product.productStatus = 'inactive'
    await product.save()

    return 'restored'
  })
}

function serializeProductSummary(product: Product): ProductSummary {
  return {
    id: product.publicId,
    name: product.name,
    lifecycleStatus: product.lifecycleStatus,
    productStatus: product.productStatus,
    deletedAt: product.deletedAt?.toISO() ?? null,
    productCategory: product.productCategory,
    collection: product.collection ? serializeCollection(product.collection) : null,
    createdAt: product.createdAt.toISO()!,
    createdBy: {
      id: product.createdBy.id,
      email: product.createdBy.email,
    },
  }
}

function serializeProductDetail(product: Product): ProductDetail {
  return {
    ...serializeProductSummary(product),
    shortDescription: product.shortDescription,
    image:
      product.productImageFileName && product.productImageStorageKey
        ? {
            fileName: product.productImageFileName,
          }
        : null,
  }
}

function serializeDeletedProductDetail(product: Product): DeletedProductDetail {
  if (!product.deletedAt) {
    throw new Error('Deleted product detail requires deletedAt.')
  }

  return {
    ...serializeProductDetail(product),
    deletedAt: product.deletedAt.toISO()!,
  }
}

async function preloadProductRelations(product: Product) {
  await product.load('collection')
  await product.load('createdBy')
}

async function loadCollections() {
  return Collection.query().orderBy('name', 'asc')
}

function serializeCollection(collection: Collection) {
  return {
    id: collection.id,
    name: collection.name,
  }
}

async function generateProductId(trx: TransactionClientContract) {
  while (true) {
    const candidate = `P-${randomProductToken()}`
    const existingProduct = await Product.queryWithDeleted()
      .useTransaction(trx)
      .where('publicId', candidate)
      .first()

    if (!existingProduct) {
      return candidate
    }
  }
}

function randomProductToken() {
  const bytes = randomBytes(PRODUCT_ID_LENGTH)

  return Array.from(bytes, (byte) => PRODUCT_ID_ALPHABET[byte % PRODUCT_ID_ALPHABET.length]).join(
    ''
  )
}

async function replaceStoredProductImage(product: Product, imageFile: MultipartFile) {
  const imageExtension = imageFile.extname ?? 'bin'
  const storageKey = `${product.publicId}-${randomUUID()}.${imageExtension}`

  await mkdir(PRODUCT_IMAGE_DIRECTORY, { recursive: true })
  await imageFile.move(PRODUCT_IMAGE_DIRECTORY, {
    name: storageKey,
    overwrite: true,
  })

  await deleteStoredProductImage(product)

  product.productImageFileName = imageFile.clientName
  product.productImageStorageKey = storageKey
}

async function clearStoredProductImage(product: Product) {
  await deleteStoredProductImage(product)
  product.productImageFileName = null
  product.productImageStorageKey = null
}

async function deleteStoredProductImage(product: Product) {
  if (!product.productImageStorageKey) {
    return
  }

  try {
    await unlink(join(PRODUCT_IMAGE_DIRECTORY, product.productImageStorageKey))
  } catch (error) {
    if (!isMissingFileError(error)) {
      throw error
    }
  }
}

function isMissingFileError(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}
