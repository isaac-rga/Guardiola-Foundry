export interface ProductionOrder {
  number: number
  name: string
  storeReference: string | null
}

export interface SaveProductionOrderRequest {
  name: string
  storeReference?: string | null
}
