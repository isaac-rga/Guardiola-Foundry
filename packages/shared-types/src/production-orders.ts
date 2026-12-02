import type { BillOfMaterialsReference } from './bills-of-materials.js'

export interface ProductionOrder {
  number: number
  name: string
  storeReference: string | null
}

export interface ProductionOrderDetail extends ProductionOrder {
  currentImplementation: BillOfMaterialsReference | null
}

export interface SaveProductionOrderRequest {
  name: string
  storeReference?: string | null
}
