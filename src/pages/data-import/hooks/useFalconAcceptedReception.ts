import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {ApiResponseError, queryKeys, RequestContextChangedError} from '@/shared/api'

import {falconReceptionApi, type FalconPreview} from '../api/falcon-reception'
import {downloadReceptionFile} from '../utils/download-reception-file'

type Accepted = {
    report: FalconPreview
    label: string
    backup: boolean
    fromOpd: boolean
    selected: string[]
    open: boolean
    next?: () => Promise<void>
}

function receptionUnavailable(error: unknown) {
    return (
        error instanceof ApiResponseError &&
        (error.message.includes('FALCON_RECEPTION_UNAVAILABLE') ||
            error.message.includes('FALCON_RECEPTION_NOT_FOUND_OR_EXPIRED'))
    )
}

/** Управляет просмотром, записью и выгрузкой одного уже принятого набора. */
export function useFalconAcceptedReception(enabled: boolean, idle: () => boolean) {
    const client = useQueryClient()
    const active = useRef(false)
    const current = useRef<Accepted | null>(null)
    const [accepted, setAccepted] = useState<Accepted | null>(null)
    const command = useMutation({
        mutationKey: queryKeys.dataImport.acquire,
        mutationFn: (operation: () => Promise<void>) => operation(),
        retry: false,
        gcTime: 0,
    })

    useLayoutEffect(() => {
        active.current = enabled
        return () => {
            active.current = false
            const entry = current.current
            current.current = null
            if (entry) void falconReceptionApi.release(entry.report.receptionId)
        }
    }, [enabled])

    const expire = useCallback((report: FalconPreview, toastId?: string | number) => {
        if (current.current?.report !== report) {
            if (toastId !== undefined) toast.dismiss(toastId)
            return
        }
        current.current = null
        setAccepted(null)
        void falconReceptionApi.release(report.receptionId)
        toast.warning('Срок хранения принятого набора Falcon истёк. Выполните приём заново.', {
            id: toastId,
        })
    }, [])

    const activeReport = enabled ? accepted?.report : undefined
    const pending = command.isPending
    useEffect(() => {
        if (!activeReport || pending) return
        const remaining = Math.max(0, Date.parse(activeReport.expiresAt) - Date.now())
        const timer = setTimeout(() => expire(activeReport), remaining)
        return () => clearTimeout(timer)
    }, [activeReport, expire, pending])

    function setEntry(entry: Accepted | null) {
        current.current = entry
        setAccepted(entry)
    }

    function discard() {
        const entry = current.current
        setEntry(null)
        if (entry) void falconReceptionApi.release(entry.report.receptionId)
    }

    function isCurrent(entry: Accepted) {
        return active.current && current.current?.report === entry.report
    }

    function run(action: () => Promise<void>) {
        if (idle()) command.mutate(action)
    }

    async function download(entry: Accepted, selection?: string[], retry?: () => void) {
        const id = toast.loading('Подготовка резервной копии Falcon…')
        try {
            const file = await falconReceptionApi.exportOpd(
                entry.report.receptionId,
                () => isCurrent(entry),
                selection,
            )
            if (!isCurrent(entry)) return void toast.dismiss(id)
            downloadReceptionFile(file)
            toast.success('Файл Falcon передан на скачивание', {id})
            return true
        } catch (error) {
            if (error instanceof RequestContextChangedError || !isCurrent(entry)) toast.dismiss(id)
            else if (receptionUnavailable(error)) expire(entry.report, id)
            else
                toast.error('Не удалось скачать резервную копию Falcon', {
                    id,
                    action: retry && {label: 'Повторить', onClick: retry},
                })
            return false
        }
    }

    async function finish(entry: Accepted, selection?: string[]) {
        if (!isCurrent(entry)) return
        setEntry({...entry, open: false})
        if (entry.backup) {
            const retry = () => {
                if (isCurrent(entry)) run(() => finish(entry, selection))
            }
            if (!(await download(entry, selection, retry))) return
        }
        if (!isCurrent(entry)) return
        setEntry(null)
        await falconReceptionApi.release(entry.report.receptionId)
        await entry.next?.()
    }

    async function save(entry: Accepted) {
        if (!isCurrent(entry)) return
        const selection =
            entry.selected.length === entry.report.owners.length ? undefined : entry.selected
        const id = toast.loading('Сохранение измерений Falcon…')
        try {
            const result = await falconReceptionApi.save(
                entry.report,
                () => isCurrent(entry),
                selection,
            )
            toast.success(
                result.insertedCount
                    ? 'Измерения Falcon сохранены в базу'
                    : 'Измерения Falcon уже сохранены в базе',
                {id},
            )
        } catch (error) {
            if (error instanceof RequestContextChangedError) toast.dismiss(id)
            else if (receptionUnavailable(error)) expire(entry.report, id)
            else {
                toast.error('Сохранение измерений Falcon не подтверждено', {id})
                if (isCurrent(entry)) setEntry({...entry, open: true})
            }
            return
        } finally {
            void client.invalidateQueries({queryKey: queryKeys.home.acousticPeriodsRoot})
            void client.invalidateQueries({queryKey: queryKeys.home.acousticRecordsRoot})
        }
        await finish(entry, selection)
    }

    async function accept(
        report: FalconPreview,
        label: string,
        {backup, fromOpd, automatic}: {backup: boolean; fromOpd: boolean; automatic: boolean},
        next?: () => Promise<void>,
    ) {
        if (!active.current || report.measurementCount === 0) {
            await falconReceptionApi.release(report.receptionId)
            if (active.current) await next?.()
            return
        }
        const entry = {
            report,
            label,
            backup,
            fromOpd,
            selected: report.owners.map(({sourceAggregate}) => sourceAggregate),
            open: !fromOpd && (!automatic || report.status !== 'IMPORT_READY'),
            next,
        }
        setEntry(entry)
        if (automatic && report.status === 'IMPORT_READY') await save(entry)
    }

    const entry = enabled && accepted?.report === current.current?.report ? accepted : null
    const selectedOwners = new Set(entry?.selected)
    const canSave =
        !!entry?.selected.length &&
        entry.report.owners.every(
            (owner) => !selectedOwners.has(owner.sourceAggregate) || owner.status === 'MATCHED',
        )

    return {
        report: entry?.open ? entry.report : null,
        label: entry?.label,
        selected: entry?.selected ?? [],
        canSave,
        canOpenFile: entry?.fromOpd === true,
        openFile: () => {
            if (entry?.fromOpd && idle()) setEntry({...entry, open: true})
        },
        toggleOwner: (name: string, checked: boolean) => {
            if (!entry || !idle()) return
            setEntry({
                ...entry,
                selected: checked
                    ? [...entry.selected, name]
                    : entry.selected.filter((selected) => selected !== name),
            })
        },
        save: () => {
            if (entry && canSave) run(() => save(entry))
        },
        export: () => {
            if (entry)
                run(async () => {
                    await download(entry)
                })
        },
        close: () => {
            if (!entry || !idle()) return
            if (entry.fromOpd) setEntry({...entry, open: false})
            else run(() => finish(entry))
        },
        discard,
        accept,
        run,
    }
}
