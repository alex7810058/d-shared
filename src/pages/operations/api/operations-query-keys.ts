import type {GraphRequest} from '../model/calculations-graph'

const graphRoot = ['operations', 'graph'] as const
const canonicalAcousticsRoot = ['operations', 'canonical-acoustics'] as const

/** Query keys для модуля operations. */
export const operationsQueryKeys = {
    capabilities: (userId?: number) => ['operations', 'capabilities', userId ?? null] as const,
    canonicalAcousticsRoot,
    canonicalAcoustics: (uid: number, name: string, userId?: number) =>
        [...canonicalAcousticsRoot, uid, name, userId ?? null] as const,
    fulcrums: (uid: number, userId?: number) =>
        ['operations', 'fulcrums', uid, userId ?? null] as const,
    acousticDeletionCapabilities: (userId?: number) =>
        ['operations', 'acoustic-deletion-capabilities', userId ?? null] as const,
    deleteAcousticRecords: ['operations', 'delete-acoustic-records'] as const,
    assemblies: (userId?: number) => ['operations', 'assemblies', userId ?? null] as const,
    processors: (userId?: number) => ['operations', 'processors', userId ?? null] as const,
    graphRoot,
    graph: (slot: 1 | 2, request: GraphRequest | null, userId?: number) =>
        [
            ...graphRoot,
            slot,
            userId ?? null,
            request?.kind ?? null,
            request?.method ?? null,
            request?.params ?? null,
        ] as const,
} as const
