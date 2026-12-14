import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangleIcon, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import type {
  PatternSet,
  PatternSetMutationRequest,
  PatternSetUsageImpact,
} from '@guardiola-foundry/shared-types'
import { createPatternSetRequestSchema } from '@guardiola-foundry/shared-validation'

import { PageHeader } from '@/components/app/page-header'
import { TableFilters } from '@/components/app/table-filters'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  useAppShell,
  useExpireSessionOnUnauthorized,
} from '@/features/app-shell/authenticated-app-shell'
import { useNotice } from '@/hooks/use-notice'
import { ApiRequestError, hasApiRequestStatus } from '@/lib/api/transport'
import { usePatternSets } from './api/queries'

const emptyValues: PatternSetMutationRequest = {
  name: '',
  description: null,
  quantityProposals: [],
}

type PatternSetsPageProps = {
  includeRetired: boolean
  onIncludeRetiredChange: (
    includeRetired: boolean,
    options?: { replace?: boolean },
  ) => void
}

export function PatternSetsPage({
  includeRetired,
  onIncludeRetiredChange,
}: PatternSetsPageProps) {
  const { session } = useAppShell()
  const createButton = useRef<HTMLButtonElement>(null)
  const notify = useNotice()
  const isAdmin = session.user.role === 'admin'
  const includeRetiredInCatalog = isAdmin && includeRetired

  useEffect(() => {
    if (!isAdmin && includeRetired) {
      onIncludeRetiredChange(false, { replace: true })
    }
  }, [includeRetired, isAdmin, onIncludeRetiredChange])

  const [usageError, setUsageError] = useState<string | null>(null)
  const [editing, setEditing] = useState<PatternSet | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [pendingEdit, setPendingEdit] = useState<{
    values: PatternSetMutationRequest
    impact: PatternSetUsageImpact
  } | null>(null)
  const [retiring, setRetiring] = useState<{
    patternSet: PatternSet
    impact: PatternSetUsageImpact
  } | null>(null)
  const {
    patternSets,
    isLoading,
    checkCatalog,
    loadError,
    recoverDefault,
    isSaving,
    isChangingStatus,
    resetSave,
    submittedName,
    saveError,
    resetRetire,
    retireError,
    savePatternSet,
    getUsageImpact,
    retirePatternSet,
    restorePatternSet,
  } = usePatternSets(session.token, includeRetiredInCatalog)
  const isForbidden = hasApiRequestStatus(loadError, 403)
  const isUnauthorized = useExpireSessionOnUnauthorized(loadError)

  function clearFilters() {
    if (isForbidden) void recoverDefault()
    onIncludeRetiredChange(false)
  }

  const form = useForm<PatternSetMutationRequest>({
    resolver: zodResolver(createPatternSetRequestSchema),
    defaultValues: emptyValues,
  })
  const proposals = useFieldArray({
    control: form.control,
    name: 'quantityProposals',
  })

  const openCreate = () => {
    resetSave()
    setUsageError(null)
    setEditing(null)
    form.reset(emptyValues)
    setFormOpen(true)
  }

  const openEdit = (patternSet: PatternSet) => {
    resetSave()
    setUsageError(null)
    setEditing(patternSet)
    form.reset({
      name: patternSet.name,
      description: patternSet.description,
      quantityProposals: patternSet.quantityProposals,
    })
    setFormOpen(true)
  }

  async function save(values: PatternSetMutationRequest) {
    const saved = await savePatternSet({ current: editing, values })
    notify({
      type: 'success',
      title: `Pattern Set ${saved.name} ${editing ? 'saved' : 'created'}.`,
    })
    setFormOpen(false)
    setPendingEdit(null)
  }

  async function restore(patternSet: PatternSet) {
    try {
      const restored = await restorePatternSet(patternSet.id)
      notify({
        type: 'success',
        title: `Pattern Set ${restored.name} restored.`,
      })
      createButton.current?.focus()
    } catch (error) {
      if (isRejection(error)) {
        notify({
          type: 'error',
          title: `Could not restore ${patternSet.name}.`,
          description: error.message,
        })
      } else {
        notify({
          type: 'error',
          title: `Could not confirm restoration of ${patternSet.name}.`,
          description: 'Check the catalog before trying again.',
          action: {
            label: 'Check catalog',
            onClick: () => void checkCatalog(),
          },
        })
      }
    }
  }

  async function beginRetirement(patternSet: PatternSet) {
    try {
      resetRetire()
      setRetiring({
        patternSet,
        impact: await getUsageImpact(patternSet.id),
      })
    } catch (error) {
      notify({
        type: 'error',
        title: `Could not check usage for ${patternSet.name}.`,
        description: error instanceof Error ? error.message : 'Try again.',
      })
    }
  }

  function focusCatalog(event: Event) {
    event.preventDefault()
    if (
      document.activeElement === document.body ||
      (event.target instanceof HTMLElement &&
        event.target.contains(document.activeElement))
    ) {
      createButton.current?.focus()
    }
  }

  const formError = usageError ?? saveError
  const saveFeedback = formError && (
    <PatternSetError
      error={formError}
      action="save"
      id={editing?.id}
      name={submittedName}
      checkCatalog={checkCatalog}
    />
  )

  const submit = form.handleSubmit(async (values) => {
    if (editing) {
      try {
        const impact = await getUsageImpact(editing.id)
        setUsageError(null)
        if (impact.billOfMaterialsLineCount > 0) {
          setPendingEdit({ values, impact })
          setFormOpen(false)
          return
        }
      } catch (error) {
        setUsageError(
          error instanceof Error
            ? error.message
            : 'Unable to check Pattern Set usage.',
        )
        return
      }
    }
    try {
      await save(values)
    } catch {
      // Mutation error remains visible while the draft stays open.
    }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pattern Sets"
        description="Maintain reusable construction patterns and their width-based quantity evidence."
        action={
          <Button ref={createButton} onClick={openCreate}>
            Create Pattern Set
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Pattern Set catalog</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isAdmin ? (
            <TableFilters
              criteria={[
                {
                  key: 'includeRetired',
                  label: 'Include retired',
                  value: includeRetiredInCatalog ? 'true' : undefined,
                  additive: true,
                  onChange: (value) => onIncludeRetiredChange(value === 'true'),
                },
              ]}
              onClearAll={clearFilters}
            />
          ) : null}
          {isLoading ? (
            <p className="text-sm text-muted-foreground">
              Loading Pattern Sets...
            </p>
          ) : null}
          {isForbidden ? (
            <div
              role="alert"
              className="rounded-xl border border-border px-4 py-3"
            >
              <p>
                You do not have permission to view this Pattern Set catalog
                selection.
              </p>
              <Button className="mt-3" variant="outline" onClick={clearFilters}>
                Clear all
              </Button>
            </div>
          ) : null}
          {loadError && !isForbidden && !isUnauthorized ? (
            <p role="alert">{loadError.message}</p>
          ) : null}
          {!isLoading && !loadError && patternSets.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {includeRetiredInCatalog
                ? 'No Pattern Sets match this view. Clear filters to return to the catalog.'
                : 'No Pattern Sets registered yet.'}
            </div>
          ) : null}
          {!isForbidden && !isUnauthorized && patternSets.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pattern Set</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Quantity Proposals</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {patternSets.map((patternSet) => (
                  <TableRow key={patternSet.id}>
                    <TableCell className="whitespace-normal align-top">
                      <p className="font-medium">{patternSet.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Set ID {patternSet.id}
                      </p>
                      {patternSet.description ? (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {patternSet.description}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="align-top">
                      {patternSet.status === 'retired' ? (
                        <Badge variant="secondary">Retired</Badge>
                      ) : (
                        'Active'
                      )}
                    </TableCell>
                    <TableCell className="whitespace-normal align-top">
                      {patternSet.quantityProposals.length === 0 ? (
                        <span className="text-sm text-muted-foreground">
                          None documented
                        </span>
                      ) : (
                        <ul className="space-y-1 text-sm">
                          {patternSet.quantityProposals.map((proposal) => (
                            <li key={proposal.assumedWidthCm}>
                              {proposal.assumedWidthCm} cm →{' '}
                              {proposal.quantityMeters} m
                              {proposal.evidenceNote
                                ? ` — ${proposal.evidenceNote}`
                                : ''}
                            </li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-normal align-top text-sm">
                      <p>{patternSet.createdBy.email}</p>
                      <p className="text-muted-foreground">
                        {new Date(patternSet.createdAt).toLocaleDateString()}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex justify-end gap-2">
                        {patternSet.status === 'active' ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(patternSet)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => beginRetirement(patternSet)}
                            >
                              Retire
                            </Button>
                          </>
                        ) : isAdmin ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isChangingStatus}
                            onClick={() => restore(patternSet)}
                          >
                            <RotateCcw /> Restore
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent
          onCloseAutoFocus={focusCatalog}
          className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        >
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Edit Pattern Set' : 'Create Pattern Set'}
            </DialogTitle>
            <DialogDescription>
              Proposals are advisory evidence. They never calculate or choose
              final material quantity.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form className="space-y-5" onSubmit={submit}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pattern Set name</FormLabel>
                    <FormControl>
                      <Input {...field} autoFocus disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value ?? ''}
                        disabled={isSaving}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Quantity Proposals</h3>
                    <p className="text-sm text-muted-foreground">
                      Record assumed width and proposed meters.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      proposals.append({
                        assumedWidthCm: 0,
                        quantityMeters: 0,
                        evidenceNote: null,
                      })
                    }
                  >
                    <Plus /> Add proposal
                  </Button>
                </div>
                {proposals.fields.map((proposal, index) => (
                  <div
                    key={proposal.id}
                    className="grid gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_1fr_2fr_auto]"
                  >
                    <FormField
                      control={form.control}
                      name={`quantityProposals.${index}.assumedWidthCm`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Assumed width (cm)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="0.001"
                              step="any"
                              {...field}
                              value={
                                Number.isNaN(field.value) ? '' : field.value
                              }
                              onChange={(event) =>
                                field.onChange(event.target.valueAsNumber)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`quantityProposals.${index}.quantityMeters`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Quantity (m)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="0.001"
                              step="0.001"
                              {...field}
                              value={
                                Number.isNaN(field.value) ? '' : field.value
                              }
                              onChange={(event) =>
                                field.onChange(event.target.valueAsNumber)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`quantityProposals.${index}.evidenceNote`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Evidence note</FormLabel>
                          <FormControl>
                            <Input {...field} value={field.value ?? ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove proposal ${index + 1}`}
                      onClick={() => proposals.remove(index)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
              </div>

              {saveFeedback}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? 'Saving...' : 'Save Pattern Set'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(pendingEdit)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingEdit(null)
            setFormOpen(true)
          }
        }}
      >
        <DialogContent onCloseAutoFocus={focusCatalog}>
          <DialogHeader>
            <DialogTitle>Edit referenced Pattern Set?</DialogTitle>
            <DialogDescription>
              <span className="block">
                {pendingEdit
                  ? `This change affects ${pendingEdit.impact.billOfMaterialsLineCount} ${pendingEdit.impact.billOfMaterialsLineCount === 1 ? 'BOM Line' : 'BOM Lines'} across ${pendingEdit.impact.billOfMaterialsCount} ${pendingEdit.impact.billOfMaterialsCount === 1 ? 'Bill of Materials' : 'Bills of Materials'}.`
                  : ''}
              </span>
              <span className="block">
                Their final quantities and verification will remain unchanged.
              </span>
            </DialogDescription>
          </DialogHeader>
          {saveFeedback}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPendingEdit(null)
                setFormOpen(true)
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={isSaving}
              onClick={async () => {
                if (!pendingEdit || !editing) return
                try {
                  await save(pendingEdit.values)
                } catch {
                  // Mutation error remains available to the form workflow.
                }
              }}
            >
              Confirm edit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(retiring)}
        onOpenChange={(open) => {
          if (!open) setRetiring(null)
        }}
      >
        <DialogContent onCloseAutoFocus={focusCatalog}>
          <DialogHeader>
            <DialogTitle>Retire Pattern Set?</DialogTitle>
            <DialogDescription>
              {retiring && retiring.impact.billOfMaterialsLineCount > 0
                ? `Retiring this Pattern Set affects ${retiring.impact.billOfMaterialsLineCount} ${retiring.impact.billOfMaterialsLineCount === 1 ? 'BOM Line' : 'BOM Lines'} across ${retiring.impact.billOfMaterialsCount} ${retiring.impact.billOfMaterialsCount === 1 ? 'Bill of Materials' : 'Bills of Materials'}.`
                : `Retire ${retiring?.patternSet.name}? Its identity, description, and proposals will be preserved.`}
            </DialogDescription>
          </DialogHeader>
          {retireError && (
            <PatternSetError
              error={retireError}
              action="retirement"
              id={retiring?.patternSet.id}
              checkCatalog={checkCatalog}
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRetiring(null)}>
              Cancel
            </Button>
            <Button
              disabled={isChangingStatus}
              onClick={async () => {
                if (!retiring) return
                try {
                  await retirePatternSet(retiring.patternSet.id)
                  notify({
                    type: 'success',
                    title: `Pattern Set ${retiring.patternSet.name} retired.`,
                  })
                  setRetiring(null)
                } catch {
                  // Keep the confirmation open with the rejection.
                }
              }}
            >
              Retire Pattern Set
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PatternSetError({
  error,
  action,
  id,
  name,
  checkCatalog,
}: {
  error: Error | string
  action: 'save' | 'retirement'
  id?: string
  name?: string
  checkCatalog: ReturnType<typeof usePatternSets>['checkCatalog']
}) {
  const [result, setResult] = useState<PatternSet | string | null>(null)
  const message =
    typeof error === 'string'
      ? error
      : isRejection(error)
        ? error.message
        : null

  async function check() {
    const response = await checkCatalog()
    if (response.isError) {
      setResult('Could not check the catalog. Try checking again.')
      return
    }
    const match = response.data?.patternSets.find((item) =>
      id ? item.id === id : item.name === name,
    )
    setResult(match ?? 'No matching Pattern Set in this catalog view.')
  }
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-2xl border border-destructive/20 bg-destructive/8 p-3 text-sm text-destructive"
    >
      <AlertTriangleIcon
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0"
      />
      <div className="min-w-0 wrap-anywhere">
        {message ?? (
          <>
            <p className="font-semibold">Could not confirm the {action}.</p>
            <p>Check the catalog before trying again.</p>
            <Button type="button" variant="link" onClick={check}>
              Check catalog
            </Button>
            {typeof result === 'string' ? (
              <p>{result}</p>
            ) : (
              result && (
                <>
                  <p>
                    {result.name} · {result.id} ·{' '}
                    {result.status === 'active' ? 'Active' : 'Retired'}
                  </p>
                  <p>{result.description}</p>
                  {result.quantityProposals.map((proposal) => (
                    <p key={proposal.assumedWidthCm}>
                      {proposal.assumedWidthCm} cm → {proposal.quantityMeters} m{' '}
                      {proposal.evidenceNote}
                    </p>
                  ))}
                </>
              )
            )}
          </>
        )}
      </div>
    </div>
  )
}

function isRejection(error: unknown): error is ApiRequestError {
  return (
    error instanceof ApiRequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 408
  )
}
