import {useIsFetching, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef} from 'react'

import {prefetchCatalogs} from '@/features/catalog-tree'

export function CatalogPreload() {
    const client = useQueryClient()
    const fetching = useIsFetching()
    const started = useRef(false)

    useEffect(() => {
        if (started.current || fetching) return

        const timer = window.setTimeout(() => {
            if (client.isFetching()) return
            started.current = true
            void prefetchCatalogs(client)
        }, 0)
        return () => window.clearTimeout(timer)
    }, [client, fetching])

    return null
}
