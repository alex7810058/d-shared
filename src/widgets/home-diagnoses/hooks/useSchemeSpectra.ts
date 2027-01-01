import {useEffect, useRef} from 'react'
import {toast} from 'sonner'

import {readFulcrumSpectra, type SpectraEntry} from '@/features/measurement-selection'

export type SchemeSpectra = {
    aggregateName: string
    open: (entries: SpectraEntry[]) => void
}

/** Передаёт в просмотр только результат последней команды для текущего агрегата и диагноза. */
export function useSchemeSpectra(
    uid: number,
    date: string | undefined,
    target?: SchemeSpectra,
    objectId?: string,
) {
    const request = useRef<AbortController | null>(null)
    const enabled = !!target
    useEffect(() => () => request.current?.abort(), [uid, date, objectId, enabled])
    if (!target) return undefined

    return (pointNo: number, envelope: boolean) => {
        request.current?.abort()
        const controller = new AbortController()
        request.current = controller
        const {signal} = controller
        const selection = {
            uid,
            aggregateName: target.aggregateName,
            pointNo,
            envelope,
            date,
            objectId,
        }
        void readFulcrumSpectra(selection, signal)
            .then((entries) => {
                if (signal.aborted) return
                if (entries.length) target.open(entries)
                else toast.warning('Спектры не найдены')
            })
            .catch(() => {
                if (!signal.aborted) toast.error('Не удалось загрузить спектры')
            })
    }
}
