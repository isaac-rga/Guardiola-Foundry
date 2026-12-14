import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  PatternSet,
  PatternSetMutationRequest,
} from '@guardiola-foundry/shared-types'

import {
  createPatternSet,
  getPatternSet,
  getPatternSetUsageImpact,
  listPatternSets,
  restorePatternSet,
  retirePatternSet,
  searchPatternSets,
  updatePatternSet,
} from './endpoints'
import { hasApiRequestStatus } from '@/lib/api/transport'

const patternSetsQueryPrefix = ['pattern-sets'] as const
const activePatternSetsQueryKey = [...patternSetsQueryPrefix, 'active'] as const

export function usePatternSets(token: string, includeRetired: boolean) {
  const queryClient = useQueryClient()
  const listQueryKey = includeRetired
    ? [...patternSetsQueryPrefix, 'include-retired']
    : activePatternSetsQueryKey
  const listQuery = useQuery({
    queryKey: listQueryKey,
    queryFn: () => listPatternSets(token, includeRetired),
  })
  const saveMutation = useMutation({
    mutationFn: ({
      current,
      values,
    }: {
      current: PatternSet | null
      values: PatternSetMutationRequest
    }) =>
      current
        ? updatePatternSet(token, current.id, values)
        : createPatternSet(token, values),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: patternSetsQueryPrefix }),
  })
  const retireMutation = useMutation({
    mutationFn: (patternSetId: string) => retirePatternSet(token, patternSetId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: patternSetsQueryPrefix }),
  })
  const restoreMutation = useMutation({
    mutationFn: (patternSetId: string) =>
      restorePatternSet(token, patternSetId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: patternSetsQueryPrefix }),
  })

  return {
    patternSets: listQuery.data?.patternSets ?? [],
    isLoading: listQuery.isLoading,
    checkCatalog: listQuery.refetch,
    loadError: listQuery.error,
    recoverDefault: () =>
      queryClient.invalidateQueries({
        queryKey: activePatternSetsQueryKey,
        exact: true,
        refetchType: 'all',
      }),
    isSaving: saveMutation.isPending,
    isChangingStatus: retireMutation.isPending || restoreMutation.isPending,
    resetSave: saveMutation.reset,
    submittedName: saveMutation.variables?.values.name,
    saveError: saveMutation.error,
    resetRetire: retireMutation.reset,
    retireError: retireMutation.error,
    savePatternSet: saveMutation.mutateAsync,
    retirePatternSet: retireMutation.mutateAsync,
    restorePatternSet: restoreMutation.mutateAsync,
    getUsageImpact: (patternSetId: string) =>
      queryClient.fetchQuery({
        queryKey: [...patternSetsQueryPrefix, patternSetId, 'usage'],
        queryFn: () => getPatternSetUsageImpact(token, patternSetId),
        staleTime: 0,
      }),
  }
}

export function usePatternSetSearch(token: string, search: string) {
  const query = useQuery({
    queryKey: [...patternSetsQueryPrefix, 'search', search],
    queryFn: ({ signal }) => searchPatternSets(token, search, signal),
    enabled: search.length > 0,
    staleTime: 30_000,
  })

  return {
    ...query,
    isErrorRetryable: isCatalogSearchErrorRetryable(query.error),
  }
}

function isCatalogSearchErrorRetryable(error: Error | null) {
  return !hasApiRequestStatus(error, 401, 403)
}

export function usePatternSetDetail(
  token: string,
  patternSetId: string | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...patternSetsQueryPrefix, patternSetId, 'detail'],
    queryFn: () => getPatternSet(token, patternSetId!),
    enabled: enabled && patternSetId !== null,
    staleTime: 30_000,
  })
}
