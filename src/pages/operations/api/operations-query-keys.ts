import type {GraphRequest} from '../model/calculations-graph'

const graphRoot = ['operations', 'graph'] as const

/** Query keys для модуля operations. */
export const operationsQueryKeys = {
    capabilities: ['operations', 'capabilities'] as const,
    canonicalAcoustics: (uid: number, name: string) =>
        ['operations', 'canonical-acoustics', uid, name] as const,
    graphRoot,
    graph: (slot: 1 | 2, request: GraphRequest | null) =>
        [
            ...graphRoot,
            slot,
            request?.kind ?? null,
            request?.method ?? null,
            request?.params ?? null,
        ] as const,
} as const
