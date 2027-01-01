import {useIsMutating, useMutation, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'
import {createUuid} from '@/shared/lib/uuid'

import {receiveStd510File} from '../api/std510-file-reception'
import {discoverStd510} from '../api/std510-hub-discovery'
import {
    std510LegacyUnpack,
    type Std510LegacyStep,
    type Std510LegacyUnpackReport,
    type Std510RecordAddress,
} from '../api/std510-legacy-unpack'
import {std510PhysicalReception} from '../api/std510-physical-reception'
import {describeStd510PartialRead} from '../utils/utils'
import {useStd500ExportFolder} from './useStd500ExportFolder'
import {waitForStdUsbDiscovery} from './useStdUsbDiscovery'

type Inventory = Awaited<ReturnType<typeof std510PhysicalReception.inventory>>
type Session = {
    hubUid: string
    automaticUnpackSupported?: boolean
    inventory?: Inventory
    fileName?: string
    snapshotSha256?: string
    report?: Std510LegacyUnpackReport
    screen: 'inventory' | 'unpack' | 'view' | null
}
type Operation =
    | {action: 'start'; stepByStep: boolean; automatic?: true}
    | (Std510LegacyStep & {revision: number})
const filter = {mutationKey: queryKeys.dataImport.acquire, exact: true}
const exchange = {mutationKey: queryKeys.dataImport.exchange, exact: true}

function isUnpacking(status: Std510LegacyUnpackReport['status'] | undefined) {
    return status === 'AWAITING_RECORD' || status === 'AWAITING_REPLACEMENT'
}

const unpackErrors = {
    STD510_LEGACY_REPLACEMENT_FORBIDDEN: 'Недостаточно прав для обновления данных архива',
    STD510_LEGACY_SESSION_OTHER_OPERATOR: 'Этот снимок распаковывает другой оператор',
    STD510_LEGACY_ALREADY_IMPORTED: 'Данные этого снимка уже сохранены',
    STD510_LEGACY_AUTOMATIC_REPLACEMENT_CHANGED:
        'Архив изменился во время распаковки. Запустите распаковку вручную.',
    STD510_LEGACY_AUTOMATIC_REPLACEMENT_UNAVAILABLE:
        'Автоматическая замена записей недоступна. Запустите распаковку вручную.',
    STD510_FILE_INVALID_SIZE: 'Выберите файл .std размером до 64 МБ.',
    STD510_FILE_INVALID: 'Файл повреждён или его формат не соответствует СТД-510.',
    STD510_FILE_UPLOAD_BUSY: 'Сервер обрабатывает другую загрузку. Повторите приём файла позже.',
    STD510_FILE_UPLOAD_UNAVAILABLE: 'Файл больше недоступен. Выберите его заново.',
} as const

function explainError(error: unknown) {
    if (!(error instanceof Error)) return undefined
    for (const [code, text] of Object.entries(unpackErrors))
        if (error.message.includes(code)) return text
    return error.message
}

/** Управляет приёмом и распаковкой одного снимка СТД-510. */
export function useStd510InteractiveReception(enabled: boolean) {
    const client = useQueryClient()
    const busy = useIsMutating(filter) + useIsMutating(exchange) > 0
    const [session, setSession] = useState<Session | null>(null)
    const [includeSignal, setIncludeSignal] = useState(true)
    const [autoUnpack, setAutoUnpack] = useState(true)
    const [interactive, setInteractive] = useState(false)
    const [stepByStep, setStepByStep] = useState(false)
    const [saveFile, setSaveFile] = useState(true)
    const exportFolder = useStd500ExportFolder('STD510')
    const generation = useRef(0)
    const requestIds = useRef(new Map<string, string>())
    useEffect(
        () => () => {
            generation.current++
            requestIds.current.clear()
            setSession(null)
        },
        [enabled],
    )
    const mutation = useMutation({
        mutationKey: filter.mutationKey,
        mutationFn: (work: () => Promise<void>) => work(),
        retry: false,
        gcTime: 0,
    })
    const locked = () => client.isMutating(filter) > 0 || client.isMutating(exchange) > 0
    function run(work: (id: number) => Promise<void>) {
        if (!enabled || locked()) return
        const id = generation.current
        mutation.mutate(async () => {
            try {
                await work(id)
            } catch (error) {
                if (id === generation.current)
                    toast.error('Ошибка приёма СТД-510', {
                        description: explainError(error),
                    })
            }
        })
    }

    async function applyOperation(next: Session, operation: Operation, id: number) {
        if (!next.snapshotSha256) return
        const key = JSON.stringify([next.hubUid, next.snapshotSha256, operation])
        const requestId = requestIds.current.get(key) ?? createUuid()
        requestIds.current.set(key, requestId)
        const source = {hubUid: next.hubUid, snapshotSha256: next.snapshotSha256}
        let report: Std510LegacyUnpackReport
        let resynced = false
        try {
            report = await std510LegacyUnpack({...source, requestId, ...operation})
        } catch (error) {
            if (
                !(
                    error instanceof Error &&
                    error.message.includes('STD510_LEGACY_REVISION_CHANGED')
                )
            )
                throw error
            report = await std510LegacyUnpack({...source, action: 'view', offset: 0, limit: 100})
            resynced = true
        }
        if (id === generation.current) {
            requestIds.current.clear()
            setSession({...next, report, screen: isUnpacking(report.status) ? 'unpack' : null})
            if (resynced)
                toast.warning('Состояние распаковки изменилось. Проверьте текущую запись.')
            else if (report.status === 'COMPLETED') {
                const description = [
                    describeStd510PartialRead(report),
                    operation.action === 'start' && operation.automatic && report.skippedCount
                        ? `Пропущено записей: ${report.skippedCount}`
                        : undefined,
                ]
                    .filter(Boolean)
                    .join('. ')
                const title = `Распаковано: ${report.savedCount}`
                if (description) toast.warning(title, {description})
                else toast.success(title)
            } else if (
                report.status === 'NO_MEASUREMENTS' ||
                report.status === 'NO_DECODABLE_MEASUREMENTS'
            )
                toast.warning('Нет записей для распаковки')
        }
        if (report.databaseWrite || resynced) {
            void client.invalidateQueries({queryKey: queryKeys.home.acousticPeriodsRoot})
            void client.invalidateQueries({queryKey: queryKeys.home.acousticRecordsRoot})
        }
    }

    function open() {
        run(async (id) => {
            await waitForStdUsbDiscovery(client, 'СТД-510')
            if (id !== generation.current) return
            const status = await discoverStd510()
            if (id !== generation.current) return
            if (!status.ready || !status.hubUid)
                throw new Error('Не удалось установить связь с анализатором')
            const inventory = await std510PhysicalReception.inventory(status.hubUid)
            if (id === generation.current) {
                requestIds.current.clear()
                setSession({
                    hubUid: status.hubUid,
                    automaticUnpackSupported: status.automaticUnpackSupported,
                    inventory,
                    screen: 'inventory',
                })
            }
        })
    }

    function capture(slots: number[], unrouted: boolean) {
        if (session?.screen !== 'inventory' || !session.inventory) return
        const {inventory} = session
        run(async (id) => {
            const routes = inventory.routes.filter((route) => slots.includes(route.slot))
            const snapshot = await std510PhysicalReception.capture(
                session.hubUid,
                routes,
                unrouted ? inventory.unroutedIdentitySha256 : null,
                includeSignal,
            )
            if (id !== generation.current) return
            const next: Session = {
                ...session,
                snapshotSha256: snapshot.snapshotSha256,
                screen: null,
            }
            setSession(next)
            if (saveFile) {
                try {
                    const file = await std510PhysicalReception.exportFile(
                        next.hubUid,
                        snapshot.snapshotSha256,
                    )
                    if (id !== generation.current) return
                    await exportFolder.save(file)
                } catch (error) {
                    if (id !== generation.current) return
                    toast.error('Не удалось сохранить файл СТД-510', {
                        description: explainError(error),
                    })
                }
            }
            if (id !== generation.current) return
            if (autoUnpack) {
                const operation: Operation =
                    interactive || !next.automaticUnpackSupported
                        ? {action: 'start', stepByStep}
                        : {action: 'start', stepByStep: false, automatic: true}
                await applyOperation(next, operation, id)
            }
        })
    }

    function loadFile(file: File) {
        run(async (id) => {
            setSession(null)
            requestIds.current.clear()
            const isCurrent = () => id === generation.current
            const source = await receiveStd510File(file, isCurrent)
            if (!isCurrent()) return
            setAutoUnpack(false)
            setSession({...source, fileName: file.name, screen: null})
        })
    }

    function showRecords(offset = 0) {
        if (!session?.snapshotSha256) return
        const {hubUid, snapshotSha256} = session
        run(async (id) => {
            const report = await std510LegacyUnpack({
                hubUid,
                snapshotSha256,
                action: 'view',
                offset,
                limit: 100,
            })
            if (id === generation.current) setSession({...session, report, screen: 'view'})
        })
    }

    function step(operation: Std510LegacyStep) {
        if (!session?.report || !isUnpacking(session.report.status)) return
        const revision = session.report.revision
        run((id) => applyOperation(session, {...operation, revision}, id))
    }

    function close() {
        if (locked() || !session) return
        if (session.screen === 'unpack') step({action: 'cancel'})
        else if (session.screen === 'inventory') setSession(null)
        else setSession({...session, screen: null})
    }

    const status = session?.report?.status
    const canStart = status === undefined || status === 'NOT_STARTED' || status === 'CANCELLED'
    return {
        busy,
        session: enabled ? session : null,
        includeSignal,
        setIncludeSignal,
        autoUnpack,
        setAutoUnpack,
        interactive,
        setInteractive,
        stepByStep,
        setStepByStep,
        saveFile,
        setSaveFile,
        exportFolder,
        canView: Boolean(session?.snapshotSha256),
        canUnpack: Boolean(session?.snapshotSha256 && (canStart || isUnpacking(status))),
        open,
        loadFile,
        capture,
        start: () => {
            if (!session?.snapshotSha256) return
            if (isUnpacking(session.report?.status)) setSession({...session, screen: 'unpack'})
            else if (canStart)
                run((id) => applyOperation(session, {action: 'start', stepByStep}, id))
        },
        showRecords,
        edit: (target: Std510RecordAddress) => step({action: 'edit', target}),
        unpack: () => step({action: 'unpack'}),
        skip: () => step({action: 'skip'}),
        skipName: () => step({action: 'skipName'}),
        replace: () => step({action: 'replace'}),
        keep: () => step({action: 'keep'}),
        close,
    }
}
