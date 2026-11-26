import { listMaterialsQuerySchema } from '@guardiola-foundry/shared-validation'
import {
  createFileRoute,
  defaultStringifySearch,
  redirect,
} from '@tanstack/react-router'
import { z } from 'zod'

import { MaterialsPage } from '@/features/materials/materials-page'

const materialsCatalogSearchSchema = listMaterialsQuerySchema.extend({
  // The router parses unquoted numeric ID fragments and boolean words as JSON.
  search: z
    .union([z.string(), z.number(), z.boolean()])
    .transform(String)
    .optional()
    .pipe(listMaterialsQuerySchema.shape.search)
    .catch(undefined),
  materialColor: listMaterialsQuerySchema.shape.materialColor.catch(undefined),
  materialUse: listMaterialsQuerySchema.shape.materialUse.catch(undefined),
  materialId: z
    .string()
    .regex(/^M-\d{4,}$/)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/app/materials')({
  validateSearch: materialsCatalogSearchSchema,
  beforeLoad: ({ location, search }) => {
    const canonical = materialsCatalogSearchSchema.parse(search)
    if (
      defaultStringifySearch(
        Object.fromEntries(Object.entries(canonical).sort()),
      ) !==
      defaultStringifySearch(
        Object.fromEntries(Object.entries(location.search).sort()),
      )
    ) {
      throw redirect({
        to: location.pathname,
        search: canonical,
        hash: location.hash,
        replace: true,
      })
    }
  },
  component: MaterialsRoute,
})

function MaterialsRoute() {
  const { materialId, search, materialColor, materialUse } = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <MaterialsPage
      filters={{ search, materialColor, materialUse }}
      selectedMaterialId={materialId}
      onFiltersChange={(changes, options) =>
        void navigate({
          search: (previous) => ({ ...previous, ...changes }),
          replace: options?.replace,
          resetScroll: false,
        })
      }
      onSelectedMaterialChange={(nextMaterialId) =>
        void navigate({
          search: (previous) => ({ ...previous, materialId: nextMaterialId }),
        })
      }
    />
  )
}
