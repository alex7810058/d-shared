import {useIsMutating, useMutation, useQueryClient} from '@tanstack/react-query'
import {useEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {
    std500StagedReception,
    type Std500DeviceBatch,
    type Std500ReceptionBatch,
    type Std500ReceptionReview,
    type Std500ReceptionTarget,
} from '../api/std500-staged-reception'
import {useStd500ExportFolder} from './useStd500ExportFolder'
import {waitForStdUsbDiscovery} from './useStdUsbDiscovery'

const acquisitionFilter = {mutationKey: queryKeys.dataImport.acquire, exact: true}
const exchangeFilter = {mutationKey: queryKeys.dataImport.exchange, exact: true}

type PendingReception = {
    batch: Std500DeviceBatch
    includeSignal: boolean
    saveFile: boolean
    autoUnpack: boolean
    interactive: boolean
    fileSaved: boolean
    received: boolean
}
type BatchView = {
    context: object
    batch: Std500ReceptionBatch
    index: number | null
    fileName?: string
    review?: Std500ReceptionReview
    interactiveUnpack?: boolean
}

function batchMustBeReadAgain(error: unknown) {
    return (
        error instanceof Error &&
        /STD500_(RECEPTION_(BATCH_NOT_AVAILABLE|OWNERSHIP_CHANGED)|FILE_UNAVAILABLE)/.test(
            error.message,
        )
    )
}

/** Управляет выгрузкой файла и подтверждением записей одного подготовленного пакета. */
export function useStd500StagedReception(
    enabled: boolean,
    serverSupported: boolean,
    serverInteractiveSupported: boolean,
) {
    const client = useQueryClient()
    const supported = enabled && serverSupported
    const interactiveSupported = supported && serverInteractiveSupported
    const busy = useIsMutating(acquisitionFilter) + useIsMutating(exchangeFilter) > 0
    const [saveFile, setSaveFile] = useState(false)
    const exportFolder = useStd500ExportFolder()
    const [autoUnpack, setAutoUnpack] = useState(true)
    const [interactive, setInteractive] = useState(false)
    const [step, setStep] = useState(false)
    const context = useMemo(() => ({enabled}), [enabled])
    const serial = useRef(0)
    const pending = useRef<PendingReception | null>(null)
    const [dialog, setDialog] = useState<'view' | 'unpack' | null>(null)
    const [view, setView] = useState<BatchView | null>(null)
    const batchView = view?.context === context ? view : null
    const fileName = batchView?.fileName
    const canReview = interactiveSupported || !!fileName
    const current = batchView?.index == null ? null : batchView.batch.points[batchView.index]
    const mutation = useMutation({
        mutationKey: acquisitionFilter.mutationKey,
        mutationFn: (work: () => Promise<void>) => work(),
        retry: false,
        gcTime: 0,
    })

    useEffect(
        () => () => {
            serial.current++
            pending.current = null
        },
        [context],
    )

    function move() {
        if (!batchView || batchView.index === null) return
        const index = batchView.index + 1
        const next = index < batchView.batch.points.length ? index : null
        setView({...batchView, index: next})
        if (next === null) setDialog(null)
    }

    function locked() {
        return (
            exportFolder.picking ||
            client.isMutating(acquisitionFilter) ||
            client.isMutating(exchangeFilter)
        )
    }

    function refreshArchive() {
        void client.invalidateQueries({queryKey: queryKeys.home.acousticPeriodsRoot})
        void client.invalidateQueries({queryKey: queryKeys.home.acousticRecordsRoot})
    }

    async function advanceReview(next: BatchView, id: number) {
        if (next.index === null) return
        setDialog(null)
        let changed = false
        try {
            for (let index = next.index; index < next.batch.points.length; index++) {
                const point = next.batch.points[index]!
                const progress = {...next, index, interactiveUnpack: true}
                setView({...progress, review: undefined})
                const review = await std500StagedReception.decide(next.batch, point.recordId, {
                    action: step ? 'inspect' : 'advance',
                })
                changed ||= review.persistencePerformed
                if (id !== serial.current) return
                if (step || review.conflict || !review.resolvedTarget) {
                    setView({...progress, review})
                    setDialog('unpack')
                    return
                }
            }
            setView({...next, index: null, review: undefined})
            setDialog(null)
            if (changed) toast.success('Измерения сохранены.')
        } finally {
            if (next.fileName && changed) refreshArchive()
        }
    }

    async function runReview(work: (id: number) => Promise<void>) {
        if (!canReview || locked()) return
        const id = ++serial.current
        try {
            await mutation.mutateAsync(() => work(id))
        } catch (error) {
            if (id !== serial.current) return
            if (batchMustBeReadAgain(error)) setView(null)
            toast.error('Не удалось распаковать записи СТД-500', {
                description: error instanceof Error ? error.message : undefined,
            })
        }
    }

    async function loadFile(file: File, clearSnapshot: () => void) {
        if (!enabled || locked()) return
        const id = ++serial.current
        const isCurrent = () => id === serial.current
        pending.current = null
        clearSnapshot()
        setView(null)
        setDialog(null)
        setAutoUnpack(false)
        try {
            await mutation.mutateAsync(async () => {
                const batch = await std500StagedReception.readFile(file, isCurrent)
                if (isCurrent()) {
                    setView({context, batch, index: 0, fileName: file.name})
                    toast.success('Измерения приняты.')
                }
            })
        } catch (error) {
            if (isCurrent())
                toast.error('Не удалось открыть файл СТД-500', {
                    description: error instanceof Error ? error.message : undefined,
                })
        }
    }

    async function receive(includeSignal: boolean, onReceived: () => void) {
        if (!supported || (interactive && !interactiveSupported) || locked()) return
        const id = ++serial.current
        const notification = toast.loading('Идёт приём с СТД-500…')
        try {
            await mutation.mutateAsync(async () => {
                await waitForStdUsbDiscovery(client, 'СТД-500')
                if (id !== serial.current) return
                let attempt = pending.current
                if (
                    !attempt ||
                    attempt.includeSignal !== includeSignal ||
                    attempt.saveFile !== saveFile ||
                    attempt.autoUnpack !== autoUnpack ||
                    attempt.interactive !== interactive
                ) {
                    pending.current = null
                    const batch = await std500StagedReception.prepare(includeSignal)
                    if (id !== serial.current) return
                    attempt = {
                        batch,
                        includeSignal,
                        saveFile,
                        autoUnpack,
                        interactive,
                        fileSaved: false,
                        received: false,
                    }
                    pending.current = attempt
                }
                const {batch} = attempt
                if (saveFile && !attempt.fileSaved) {
                    try {
                        const file = await std500StagedReception.exportFile(batch)
                        if (id !== serial.current) return
                        await exportFolder.save(file)
                        if (id !== serial.current) return
                        attempt.fileSaved = true
                    } catch (error) {
                        if (id !== serial.current) return
                        if (batchMustBeReadAgain(error)) throw error
                        toast.error('Не удалось сохранить файл СТД-500', {
                            description: error instanceof Error ? error.message : undefined,
                        })
                    }
                }
                if (attempt.received) {
                    if (attempt.fileSaved) {
                        pending.current = null
                        toast.success('Файл СТД-500 сохранён.', {id: notification})
                    } else toast.dismiss(notification)
                    return
                }

                if (autoUnpack && interactive) {
                    onReceived()
                    const received = {context, batch, index: 0}
                    setView(received)
                    setDialog(null)
                    attempt.received = true
                    if (!saveFile || attempt.fileSaved) pending.current = null
                    toast.success('Измерения приняты.', {id: notification})
                    await advanceReview(received, id)
                    return
                }

                const saved = autoUnpack ? await std500StagedReception.apply(batch) : null
                if (id !== serial.current) return
                onReceived()
                setView({context, batch, index: autoUnpack ? null : 0})
                setDialog(null)
                attempt.received = true
                if (!saveFile || attempt.fileSaved) pending.current = null
                const message = saved
                    ? saved.persistencePerformed
                        ? 'Измерения сохранены.'
                        : 'Измерения уже сохранены.'
                    : 'Измерения приняты.'
                toast.success(message, {id: notification})
            })
            if (id !== serial.current) toast.dismiss(notification)
        } catch (error) {
            if (id !== serial.current) toast.dismiss(notification)
            else {
                if (batchMustBeReadAgain(error)) pending.current = null
                toast.error('Ошибка приёма СТД-500', {
                    id: notification,
                    description: error instanceof Error ? error.message : undefined,
                })
            }
        }
    }

    async function openUnpack() {
        if (!batchView || !current || locked()) return
        if (batchView.review) {
            setDialog('unpack')
            return
        }
        if (canReview) {
            await runReview((id) => advanceReview(batchView, id))
            return
        }
        if (step || batchView.index !== 0) {
            setDialog('unpack')
            return
        }
        if ('source' in batchView.batch) return
        const {batch} = batchView

        const id = ++serial.current
        try {
            await mutation.mutateAsync(async () => {
                const saved = await std500StagedReception.apply(batch)
                if (id !== serial.current) return
                setView({...batchView, index: null})
                toast.success(
                    saved.persistencePerformed
                        ? 'Измерения сохранены.'
                        : 'Измерения уже сохранены.',
                )
            })
        } catch (error) {
            if (id === serial.current) {
                if (batchMustBeReadAgain(error)) setView(null)
                toast.error('Не удалось распаковать записи', {
                    description: error instanceof Error ? error.message : undefined,
                })
            }
        }
    }

    async function saveCurrent() {
        if (!batchView || !current || dialog !== 'unpack' || locked()) return
        if ('source' in batchView.batch) return
        const {batch} = batchView
        const id = ++serial.current
        try {
            await mutation.mutateAsync(async () => {
                const saved = await std500StagedReception.apply(batch, current.recordId)
                if (id !== serial.current) return
                if (!saved.persistencePerformed) toast.info('Запись уже сохранена.')
                move()
            })
        } catch (error) {
            if (id === serial.current) {
                if (batchMustBeReadAgain(error)) setView(null)
                toast.error('Не удалось сохранить запись', {
                    description: error instanceof Error ? error.message : undefined,
                })
            }
        }
    }

    async function decideCurrent(action: 'save' | 'keep' | 'replace' | 'skip' | 'skipName') {
        if (!batchView || batchView.index === null || !batchView.review || !current) return
        const review = batchView.review
        let nextIndex = batchView.index + 1
        if (action === 'skipName') {
            const points = batchView.batch.points
            while (
                nextIndex < points.length &&
                points[nextIndex]?.aggregateName === current.aggregateName
            )
                nextIndex++
        }
        const next = {...batchView, index: nextIndex, review: undefined}
        await runReview(async (id) => {
            if (action !== 'skip' && action !== 'skipName') {
                if (!review.planSha256) return
                try {
                    const saved = await std500StagedReception.decide(
                        batchView.batch,
                        current.recordId,
                        {
                            action,
                            planSha256: review.planSha256,
                            ...(review.target && {target: review.target}),
                        },
                    )
                    if (batchView.fileName && saved.persistencePerformed) refreshArchive()
                } catch (error) {
                    if (
                        id === serial.current &&
                        error instanceof Error &&
                        error.message.includes('STD500_RECEPTION_ARCHIVE_CHANGED')
                    ) {
                        const fresh = await std500StagedReception.decide(
                            batchView.batch,
                            current.recordId,
                            {
                                action: 'inspect',
                                ...(review.target && {target: review.target}),
                            },
                        )
                        if (id === serial.current)
                            setView({...batchView, review: {...fresh, target: review.target}})
                    }
                    throw error
                }
            }
            if (id === serial.current) await advanceReview(next, id)
        })
    }

    async function editCurrent(target: Std500ReceptionTarget) {
        if (!batchView?.review || !current) return
        await runReview(async (id) => {
            const review = await std500StagedReception.decide(batchView.batch, current.recordId, {
                action: 'inspect',
                target,
            })
            if (id === serial.current) setView({...batchView, review: {...review, target}})
        })
    }

    return {
        supported,
        interactiveSupported,
        canReview,
        fileName,
        loadFile,
        requested: saveFile || !autoUnpack || interactive,
        interactive,
        setInteractive,
        autoUnpack,
        setAutoUnpack,
        saveFile,
        setSaveFile,
        exportFolder: {
            name: exportFolder.name,
            picking: exportFolder.picking,
            available: exportFolder.available,
            pick: () => {
                if (supported && saveFile && !locked()) void exportFolder.pick()
            },
        },
        step,
        setStep,
        busy,
        view:
            batchView && dialog
                ? {...batchView, index: dialog === 'view' ? null : batchView.index}
                : null,
        canView: !!batchView,
        canUnpack: !!current && (!batchView?.interactiveUnpack || canReview),
        openView: () => setDialog('view'),
        openUnpack,
        decideCurrent,
        editCurrent,
        saveCurrent,
        skip: () => {
            if (!locked()) move()
        },
        close: () => {
            if (!locked()) setDialog(null)
        },
        clear: () => {
            pending.current = null
            setView(null)
        },
        receive,
    }
}
