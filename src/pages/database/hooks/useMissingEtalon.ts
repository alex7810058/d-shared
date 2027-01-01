import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useState, useRef} from 'react'
import {toast} from 'sonner'

import {invalidateEtalons} from '@/entities/etalon'
import {queryKeys} from '@/shared/api'

import {loadAggregateCopySource} from '../api/aggregate-copy-api'
import {pasteStandard, StandardCopyUnconfirmedError} from '../api/paste-standard'
import {useCopySession} from './useCopySession'

/** Обратное обновление без найденного эталона создаёт полную копию только после согласия. */
export function useMissingEtalon(id: number, templateName: string, enabled: boolean) {
    const client = useQueryClient()
    const {isCurrent} = useCopySession()
    const lock = useRef(false)
    const [confirm, setConfirm] = useState(false)
    const [result, setResult] = useState('')
    const write = useMutation({
        mutationKey: queryKeys.database.createMissingEtalon(id),
        retry: false,
        networkMode: 'always',
        mutationFn: async () => {
            if (!isCurrent()) throw Error('Сессия завершена.')
            const source = await loadAggregateCopySource(id)
            if (!isCurrent()) throw Error('Сессия завершена.')
            return pasteStandard(source, null, null, isCurrent, templateName)
        },
    })
    async function create() {
        if (!enabled || !templateName || result || lock.current || !confirm || !isCurrent()) return
        lock.current = true
        setConfirm(false)
        try {
            const created = await write.mutateAsync()
            if (isCurrent())
                setResult(
                    `Эталон «${templateName}» создан и перечитан. Ревизия ${created.revision}.`,
                )
        } catch (error) {
            if (!isCurrent()) return
            const message = error instanceof Error ? error.message : 'Не удалось создать эталон.'
            if (error instanceof StandardCopyUnconfirmedError) setResult(message)
            toast.error(message)
        } finally {
            if (isCurrent()) await invalidateEtalons(client)
            lock.current = false
        }
    }
    return {confirm, setConfirm, create, result, busy: write.isPending}
}
