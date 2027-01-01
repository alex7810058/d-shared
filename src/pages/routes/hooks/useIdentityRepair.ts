import {useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'

import {queryKeys} from '@/shared/api'

import {prepareIdentityRepair, saveIdentityRepair} from '../api/identity-repair'
import type {MeasureRoute} from '../model/types'

/** Управляет подготовкой и однократной записью исправления идентичности. */
export function useIdentityRepair(route: MeasureRoute, onSaved: (route: MeasureRoute) => void) {
    const [prepared, setPrepared] = useState<Awaited<
        ReturnType<typeof prepareIdentityRepair>
    > | null>(null)
    const [busy, setBusy] = useState(false)
    const queryClient = useQueryClient()
    const lockKey = queryKeys.routesEditor.identityRepairLock(route.uid, route.id)
    const [locked, setLocked] = useState(() => queryClient.getQueryData(lockKey) === true)
    const [message, setMessage] = useState('')
    async function prepare() {
        if (busy || locked) return
        setBusy(true)
        setMessage('')
        try {
            setPrepared(await prepareIdentityRepair(route))
        } catch (error) {
            setMessage(
                error instanceof Error ? error.message : 'Не удалось подготовить исправление',
            )
        } finally {
            setBusy(false)
        }
    }
    async function confirm() {
        if (!prepared || busy || locked) return
        setBusy(true)
        setLocked(true)
        queryClient.setQueryData(lockKey, true)
        try {
            const saved = await saveIdentityRepair(prepared)
            queryClient.setQueryData<MeasureRoute[]>(
                queryKeys.routesEditor.list(saved.uid, false),
                (rows) => rows?.map((row) => (row.id === saved.id ? saved : row)),
            )
            void queryClient.invalidateQueries({queryKey: queryKeys.dataImport.bindingsRoot})
            void queryClient.invalidateQueries({queryKey: queryKeys.dataImport.routes(saved.uid)})
            setPrepared(null)
            queryClient.removeQueries({queryKey: lockKey, exact: true})
            setMessage(
                'Идентификатор исправлен и проверен. Прибор не перезаписан; проверьте привязку.',
            )
            onSaved(saved)
        } catch {
            setPrepared(null)
            setMessage(
                'Результат исправления не подтверждён. Повторная запись заблокирована; загрузите маршрут и проверьте привязку прибора.',
            )
        } finally {
            setBusy(false)
        }
    }
    return {prepared, setPrepared, busy, locked, message, prepare, confirm}
}
