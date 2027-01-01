import {isCancelledError, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'

import {schemeImagesApi, schemeImagesQuery} from '@/entities/aggregate'
import {queryKeys} from '@/shared/api'

type Images = {functional: string; cinematic: string}
export type SchemeImageDraft = {before: Images; images: Images}
const empty: Images = {functional: '', cinematic: ''}

/** Ведёт изображения схем как часть общего черновика. */
export function useSchemeImages(
    uid: number,
    standardImages?: Images,
    recovered?: SchemeImageDraft,
) {
    const isStandard = standardImages !== undefined
    const client = useQueryClient()
    const key = queryKeys.equipment.schemeImages(uid)
    const cachedQuery = client.getQueryCache().find<Images>({queryKey: key, exact: true})
    const cached =
        recovered?.before ??
        standardImages ??
        (cachedQuery && !cachedQuery.isStaleByTime(schemeImagesQuery(uid).staleTime)
            ? cachedQuery.state.data
            : undefined)
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
        cached ? 'ready' : 'loading',
    )
    const [before, setBefore] = useState<Images>(cached ?? empty)
    const [draft, setDraft] = useState<Partial<Images>>(() => recovered?.images ?? {})
    const images = {...before, ...draft}
    const [pending, setPending] = useState(false)
    const request = useRef(0)
    useEffect(() => {
        if (isStandard || recovered) return
        let active = true
        const counter = request
        const current = ++counter.current
        void client
            .fetchQuery(schemeImagesQuery(uid))
            .then((value) => {
                if (!active || current !== counter.current) return
                setBefore(value)
                setStatus('ready')
            })
            .catch((error) => {
                if (active && current === counter.current && !isCancelledError(error))
                    setStatus('error')
            })
        return () => {
            active = false
            counter.current++
        }
    }, [uid, isStandard, client, recovered])
    const reload = async () => {
        if (standardImages) return
        const current = ++request.current
        setStatus('loading')
        try {
            const value = await schemeImagesApi.load(uid)
            if (current !== request.current) return
            await client.cancelQueries({queryKey: key})
            if (current !== request.current) return
            client.setQueryData(key, value)
            setBefore(value)
            setDraft({})
            setStatus('ready')
        } catch (error) {
            if (current === request.current) setStatus('error')
            throw error
        }
    }
    return {
        status,
        before,
        images,
        pending,
        setPending,
        dirty: images.functional !== before.functional || images.cinematic !== before.cinematic,
        set: (kind: keyof Images, value: string) =>
            setDraft((current) => ({...current, [kind]: value})),
        cancel: () => setDraft({}),
        commit: (saved: Images) => {
            setBefore(saved)
            setDraft({})
            setStatus('ready')
            if (!isStandard) client.setQueryData(key, saved)
        },
        reload,
    }
}
