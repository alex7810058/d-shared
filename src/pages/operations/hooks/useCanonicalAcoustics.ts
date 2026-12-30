import {useQuery} from '@tanstack/react-query'

import {readCanonicalAcoustics} from '../api/acoustic-catalog-repository.ts'
import {operationsQueryKeys} from '../api/operations-query-keys.ts'

const from = '0001-01-01T00:00:00Z'
const till = '9999-12-31T23:59:59.999999Z'

export function useCanonicalAcoustics(uid: number, name: string) {
    const query = useQuery({
        queryKey: operationsQueryKeys.canonicalAcoustics(uid, name),
        queryFn: ({signal}) => readCanonicalAcoustics({uid, name, from, till, signal}),
        enabled: Number.isSafeInteger(uid) && uid > 0,
        retry: false,
    })

    return {
        ...query,
        periods: query.data?.periods ?? [],
        entries: query.data?.entries ?? [],
    }
}
