/** Query keys для модуля operations. */
export const operationsQueryKeys = {
    capabilities: ['operations', 'capabilities'] as const,
    canonicalAcoustics: (uid: number, name: string) =>
        ['operations', 'canonical-acoustics', uid, name] as const,
} as const
