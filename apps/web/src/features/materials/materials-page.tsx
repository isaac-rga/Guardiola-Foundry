import {
  materialColorSchema,
  materialUseSchema,
} from '@guardiola-foundry/shared-validation'
import { Link, useRouter } from '@tanstack/react-router'
import { ArrowRightIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { PageHeader } from '@/components/app/page-header'
import { SessionExpiredSignInLink } from '@/components/app/session-expired-sign-in-link'
import { StatusBadge } from '@/components/app/status-badge'
import { TableFilters } from '@/components/app/table-filters'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAppShell } from '@/features/app-shell/authenticated-app-shell'
import { useMaterialList } from '@/features/materials/api/queries'
import { MaterialsAreaNavigation } from '@/features/materials/components/materials-area-navigation'
import { MaterialRelationshipDialog } from '@/features/materials/components/material-relationship-dialog'
import { ApiRequestError } from '@/lib/api/transport'
import type {
  ListMaterialsQuery,
  MaterialColor,
  MaterialSummary,
  MaterialUnit,
  MaterialUse,
} from '@guardiola-foundry/shared-types'

export function MaterialsPage({
  filters,
  onFiltersChange,
  onSelectedMaterialChange,
  selectedMaterialId,
}: {
  filters: ListMaterialsQuery
  onFiltersChange: (
    changes: ListMaterialsQuery,
    options?: { replace?: boolean },
  ) => void
  onSelectedMaterialChange: (materialId: string | undefined) => void
  selectedMaterialId: string | undefined
}) {
  const { session } = useAppShell()
  const { history } = useRouter()
  const effectiveSearch = filters.search ?? ''
  const [searchDraft, setSearchDraft] = useState<string>()
  const submittedSearch = useRef<string>(undefined)
  const searchValue = searchDraft ?? effectiveSearch
  const normalizedSearch = searchValue.trim()
  const isDebouncing = normalizedSearch !== effectiveSearch
  const materialsQuery = useMaterialList(session.token, filters)
  const materials = materialsQuery.data?.materials ?? []
  const hasFilters = Boolean(
    filters.search || filters.materialColor || filters.materialUse,
  )
  const errorStatus =
    materialsQuery.error instanceof ApiRequestError
      ? materialsQuery.error.status
      : undefined

  useEffect(() => {
    // Keep spaces in the draft when the URL acknowledges our own search update.
    if (submittedSearch.current !== effectiveSearch) setSearchDraft(undefined)
    submittedSearch.current = undefined
  }, [effectiveSearch])

  useEffect(() => {
    const timeout = isDebouncing
      ? window.setTimeout(() => {
          submittedSearch.current = normalizedSearch
          onFiltersChange(
            { search: normalizedSearch || undefined },
            { replace: true },
          )
        }, 250)
      : undefined

    const unsubscribe = history.subscribe(({ action }) => {
      if (action.type === 'PUSH' || action.type === 'REPLACE') return
      window.clearTimeout(timeout)
      submittedSearch.current = undefined
      setSearchDraft(undefined)
    })

    return () => {
      window.clearTimeout(timeout)
      unsubscribe()
    }
  }, [history, isDebouncing, normalizedSearch, onFiltersChange])

  function clearFilters() {
    if (errorStatus === 403) void materialsQuery.recoverDefault()
    setSearchDraft('')
    onFiltersChange({
      search: undefined,
      materialColor: undefined,
      materialUse: undefined,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Materials"
        description="Scan the active textile Material list with Preferred Source cost context kept compact beside each Material identity."
      />

      <MaterialsAreaNavigation />

      <Card>
        <CardContent className="space-y-5">
          <TableFilters
            search={{
              label: 'Search Materials',
              placeholder: 'Search Material Name or ID',
              value: searchValue,
              onChange: setSearchDraft,
            }}
            criteria={[
              {
                key: 'materialColor',
                label: 'Material Color',
                value: filters.materialColor,
                valueLabel:
                  filters.materialColor &&
                  toMaterialColorLabel(filters.materialColor),
                options: materialColorSchema.options.map((value) => ({
                  value,
                  label: toMaterialColorLabel(value),
                })),
                onChange: (value) =>
                  onFiltersChange({
                    materialColor: materialColorSchema.safeParse(value).data,
                  }),
              },
              {
                key: 'materialUse',
                label: 'Material Use',
                value: filters.materialUse,
                valueLabel:
                  filters.materialUse &&
                  toMaterialUseLabel(filters.materialUse),
                options: materialUseSchema.options.map((value) => ({
                  value,
                  label: toMaterialUseLabel(value),
                })),
                onChange: (value) =>
                  onFiltersChange({
                    materialUse: materialUseSchema.safeParse(value).data,
                  }),
              },
            ]}
            onClearAll={clearFilters}
          />

          {isDebouncing ||
          (materialsQuery.isFetching && !materialsQuery.isLoading) ? (
            <p role="status" className="text-xs text-muted-foreground">
              Updating Materials...
            </p>
          ) : null}

          {materialsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">
              Loading materials...
            </p>
          ) : null}

          {materialsQuery.isError &&
          errorStatus !== 401 &&
          errorStatus !== 403 ? (
            <p
              className="rounded-2xl border border-destructive/20 bg-destructive/8 px-4 py-3 text-sm text-destructive"
              role="alert"
            >
              {materialsQuery.error instanceof Error
                ? materialsQuery.error.message
                : 'Unable to load materials.'}
            </p>
          ) : null}

          {errorStatus === 403 ? (
            <div
              role="alert"
              className="rounded-xl border border-border px-4 py-3"
            >
              <p>
                You do not have permission to view this Materials selection.
              </p>
              <Button className="mt-3" variant="outline" onClick={clearFilters}>
                Clear all
              </Button>
            </div>
          ) : null}

          {errorStatus === 401 ? (
            <div role="alert">
              <p>Your session has expired. Sign in again to continue.</p>
              <SessionExpiredSignInLink className="mt-3" />
            </div>
          ) : null}

          {!materialsQuery.isLoading &&
          !materialsQuery.isError &&
          materials.length === 0 ? (
            <div className="rounded-[1.5rem] border border-dashed border-border/80 bg-muted/18 px-6 py-10 text-center">
              <p className="text-sm font-medium text-foreground">
                {hasFilters
                  ? 'No Materials match this view.'
                  : 'No active materials found.'}
              </p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {hasFilters
                  ? 'Clear search or filters to return to the active Materials catalog.'
                  : 'Imported textile Materials will appear here after they have valid linked Source data.'}
              </p>
            </div>
          ) : null}

          {!materialsQuery.isError && materials.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Material ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Material Color</TableHead>
                  <TableHead>Material Use</TableHead>
                  <TableHead>Material Unit</TableHead>
                  <TableHead>Preferred Source</TableHead>
                  <TableHead className="text-right">Derived Cost</TableHead>
                  <TableHead className="text-right">Alt. Sources</TableHead>
                  <TableHead>Comments</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {materials.map((material) => (
                  <MaterialRow
                    key={material.id}
                    material={material}
                    onOpen={() => onSelectedMaterialChange(material.id)}
                  />
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      <MaterialRelationshipDialog
        materialId={selectedMaterialId}
        onOpenChange={(open) => {
          if (!open) onSelectedMaterialChange(undefined)
        }}
      />
    </div>
  )
}

function MaterialRow({
  material,
  onOpen,
}: {
  material: MaterialSummary
  onOpen: () => void
}) {
  return (
    <TableRow>
      <TableCell className="py-3 align-top font-mono text-xs text-muted-foreground">
        {material.id}
      </TableCell>
      <TableCell className="max-w-[16rem] py-3 align-top whitespace-normal">
        <button
          aria-label={`Open ${material.name}`}
          className="text-left text-sm font-medium leading-5 text-primary underline-offset-4 hover:underline"
          onClick={onOpen}
          type="button"
        >
          {material.name}
        </button>
      </TableCell>
      <TableCell className="py-3 align-top">
        <StatusBadge
          label={toMaterialColorLabel(material.materialColor)}
          tone="muted"
        />
      </TableCell>
      <TableCell className="py-3 align-top">
        <StatusBadge label={toMaterialUseLabel(material.materialUse)} />
      </TableCell>
      <TableCell className="py-3 align-top">
        <StatusBadge
          label={toMaterialUnitLabel(material.materialUnit)}
          tone="muted"
        />
      </TableCell>
      <TableCell className="max-w-[14rem] py-3 align-top whitespace-normal">
        <div className="space-y-1">
          <Link
            className="text-sm font-medium leading-5 text-primary underline-offset-4 hover:underline"
            params={{ sourceId: material.preferredSource.id }}
            to="/app/sources/$sourceId"
          >
            {material.preferredSource.name}
            <ArrowRightIcon
              aria-hidden="true"
              className="ml-1 inline size-3.5 align-[-0.125em]"
            />
          </Link>
          <p className="text-xs leading-5 text-muted-foreground">
            {material.preferredSource.provider}
          </p>
          {material.preferredSource.needsAttention ? (
            <StatusBadge label="Source needs attention" tone="warning" />
          ) : null}
        </div>
      </TableCell>
      <TableCell className="py-3 text-right align-top font-medium">
        {formatUnitCost(
          material.derivedUnitCostCents,
          material.preferredSource.normalizedUnit,
        )}
      </TableCell>
      <TableCell className="py-3 text-right align-top">
        {material.alternateSourceCount}
      </TableCell>
      <TableCell className="max-w-[14rem] py-3 align-top whitespace-normal">
        <p className="line-clamp-2 text-sm leading-5 text-muted-foreground">
          {material.comments ?? 'No comments'}
        </p>
      </TableCell>
    </TableRow>
  )
}

function toMaterialColorLabel(materialColor: MaterialColor) {
  return {
    ivory: 'Ivory',
    champagne: 'Champagne',
    white: 'White',
  }[materialColor]
}

function toMaterialUseLabel(materialUse: MaterialUse) {
  return {
    'base-fabric': 'Base Fabric',
    structure: 'Structure',
    lace: 'Lace',
  }[materialUse]
}

function toMaterialUnitLabel(materialUnit: MaterialUnit) {
  return {
    meter: 'Meter',
  }[materialUnit]
}

function formatUnitCost(costCents: number, unit: MaterialUnit) {
  return `${new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(
    costCents / 100,
  )} / ${toMaterialUnitLabel(unit).toLocaleLowerCase()}`
}
