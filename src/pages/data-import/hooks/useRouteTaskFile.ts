import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {createRouteTaskMrs, resolveRouteTaskMrs} from '../api/route-task-mrs-catalog'
import type {RouteTaskForm} from '../model/types'
import {downloadReceptionFile} from '../utils/download-reception-file'
import {decodeRouteTaskMrs, getRouteTaskMrsFileName} from '../utils/route-task-mrs'
import type {RouteTaskModel} from './useRouteTask'

type PendingLoad = {snapshot: RouteTaskForm; sessionId: symbol}
type FileOperation = {
    sessionId: symbol
    errorLabel: string
    run: () => Promise<void>
}
const exchangeFilter = {mutationKey: queryKeys.dataImport.exchange, exact: true}
const receptionFilter = {mutationKey: queryKeys.dataImport.acquire, exact: true}

/** Открывает и сохраняет файл задания в пределах текущей сессии оператора. */
export function useRouteTaskFile(
    task: RouteTaskModel,
    targetDeviceTypeCode: number | undefined,
    allowLegacySettings = true,
) {
    const client = useQueryClient()
    const active = useRef(false)
    const pending = useRef<PendingLoad | null>(null)
    useLayoutEffect(() => {
        active.current = true
        return () => {
            pending.current = null
            active.current = false
        }
    }, [])

    function isCurrent(sessionId: symbol) {
        return active.current && useSessionStore.getState().sessionId === sessionId
    }

    const operation = useMutation({
        mutationKey: queryKeys.dataImport.exchange,
        retry: false,
        gcTime: 0,
        async mutationFn({sessionId, errorLabel, run}: FileOperation) {
            if (!isCurrent(sessionId)) return
            try {
                await run()
            } catch (error) {
                if (isCurrent(sessionId))
                    toast.error(errorLabel, {
                        description: error instanceof Error ? error.message : undefined,
                    })
            }
        },
    })

    function canStart(sessionId: symbol) {
        return (
            isCurrent(sessionId) &&
            !client.isMutating(exchangeFilter) &&
            !client.isMutating(receptionFilter)
        )
    }

    function run(sessionId: symbol, errorLabel: string, run: FileOperation['run']) {
        if (canStart(sessionId)) operation.mutate({sessionId, errorLabel, run})
    }

    function save() {
        const sessionId = useSessionStore.getState().sessionId
        const taskSnapshot = task.getSnapshot()
        if (!sessionId || !taskSnapshot.entries.length) return
        run(sessionId, 'Не удалось сохранить состав задания', async () => {
            const {bytes, legacyCompatible} = await createRouteTaskMrs(
                taskSnapshot,
                client,
                () => isCurrent(sessionId),
                targetDeviceTypeCode,
            )
            if (!isCurrent(sessionId)) return
            const fileName = getRouteTaskMrsFileName(taskSnapshot.name)
            if (window.desktop?.saveRouteTaskFile) {
                const saved = await window.desktop.saveRouteTaskFile({
                    fileName,
                    bytes: bytes.buffer,
                })
                if (saved && isCurrent(sessionId))
                    toast.success('Состав задания сохранён', {
                        description: legacyCompatible
                            ? undefined
                            : 'Этот файл открывается в DIEZre.',
                    })
            } else {
                downloadReceptionFile({
                    blob: new Blob([bytes.buffer], {type: 'application/octet-stream'}),
                    fileName,
                })
                if (!legacyCompatible)
                    toast.info('Файл состава подготовлен', {
                        description: 'Этот файл открывается в DIEZre.',
                    })
            }
        })
    }

    function choose(openPicker: () => void) {
        const sessionId = useSessionStore.getState().sessionId
        if (!sessionId || !canStart(sessionId)) return
        pending.current = {snapshot: task.getSnapshot(), sessionId}
        openPicker()
    }

    function load(file: File | undefined) {
        const request = pending.current
        pending.current = null
        if (!request || !file) return
        const {sessionId, snapshot} = request
        run(sessionId, 'Не удалось загрузить состав задания', async () => {
            const data = decodeRouteTaskMrs(new Uint8Array(await file.arrayBuffer()), {
                allowLegacySettings,
                allowContours: targetDeviceTypeCode === 16,
            })
            if (!isCurrent(sessionId)) return
            const resolved = await resolveRouteTaskMrs(
                data,
                client,
                () => isCurrent(sessionId),
                targetDeviceTypeCode,
            )
            if (!isCurrent(sessionId)) return
            if (!task.replaceFromFile(resolved, snapshot))
                throw new Error('Состав изменился во время чтения файла')
            toast.success('Состав задания загружен')
        })
    }

    return {busy: operation.isPending, save, choose, load}
}
