import {useQueryClient} from '@tanstack/react-query'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {
    unpackStd3300Packet,
    type Std3300ReceptionPacket,
    type Std3300Replacement,
    type Std3300UnpackReport,
    type Std3300UnpackTarget,
} from '../api/std3300-reception-packet'
import {
    readStd3300ReceptionPreview,
    type Std3300ReceptionPreviewCapture,
    type Std3300ReceptionPreviewEntry,
} from '../api/std3300-reception-preview'
import {getStd3300PreviewUnit} from '../utils/std3300-reception-preview'

export type Std3300AcceptedPacket = {
    packet: Std3300ReceptionPacket
    preview?: Std3300ReceptionPreviewCapture
}

type UnpackView = {
    pending: Std3300AcceptedPacket
    records: Std3300ReceptionPreviewEntry[]
    index: number
    report: Std3300UnpackReport
    stepByStep: boolean
    editedTarget?: Std3300UnpackTarget
    replacementAccepted?: Std3300Replacement
}

const unpacked = (report: Std3300UnpackReport) =>
    report.status === 'saved' || report.status === 'existing'

/** Проверяет назначение и распаковывает записи принятого пакета СТД-3300. */
export function useStd3300PacketUnpack(
    current: Std3300AcceptedPacket | undefined,
    stepByStep: boolean,
    replacementSupported: boolean,
    run: (command: (isCurrent: () => boolean) => Promise<void>) => Promise<void>,
) {
    const client = useQueryClient()
    const [view, setView] = useState<UnpackView>()
    const [opening, setOpening] = useState(false)
    const checkedSources = useRef(new Set<string>())
    const activeView = view?.pending === current ? view : undefined

    function reset() {
        setView(undefined)
        setOpening(false)
        checkedSources.current.clear()
    }

    async function apply(
        pending: Std3300AcceptedPacket,
        recordIndex?: number,
        target?: Std3300UnpackTarget,
        options: {replaceArchive?: boolean; confirmed?: Std3300Replacement} = {},
    ) {
        try {
            if (recordIndex !== undefined && (replacementSupported || pending.preview?.fileBatchId))
                return await unpackStd3300Packet({
                    action: 'applyInteractive',
                    batchId: pending.packet.batchId,
                    recordIndex,
                    ...(target ? {target} : {}),
                    scope: options.confirmed?.scope ?? 'record',
                    expectedReplacement: options.confirmed?.fingerprint ?? null,
                })
            return await unpackStd3300Packet(
                options.replaceArchive
                    ? {action: 'apply', batchId: pending.packet.batchId, replaceArchive: true}
                    : {
                          action: 'apply',
                          batchId: pending.packet.batchId,
                          ...(recordIndex === undefined ? {} : {recordIndex}),
                          ...(target ? {target} : {}),
                      },
                pending.packet.recordCount,
            )
        } finally {
            void client.invalidateQueries({queryKey: queryKeys.home.acousticPeriodsRoot})
            void client.invalidateQueries({queryKey: queryKeys.home.acousticRecordsRoot})
        }
    }

    function inspect(
        pending: Std3300AcceptedPacket,
        recordIndex: number,
        scope: Std3300Replacement['scope'],
        target?: Std3300UnpackTarget,
    ) {
        const request = {batchId: pending.packet.batchId, recordIndex, ...(target ? {target} : {})}
        return unpackStd3300Packet(
            replacementSupported || pending.preview?.fileBatchId
                ? {action: 'inspectInteractive', scope, ...request}
                : {action: 'inspect', ...request},
        )
    }

    function sourceKey(
        record: Std3300ReceptionPreviewEntry | undefined,
        target?: Std3300UnpackTarget,
    ) {
        if (target) return String(target.uid)
        return record ? getStd3300PreviewUnit(record.record) : ''
    }

    function checkScope(key: string) {
        return checkedSources.current.has(key) ? 'record' : 'aggregate'
    }

    function warn(report: Std3300UnpackReport) {
        if (report.status !== 'ready' && !unpacked(report))
            toast.warning('Запись СТД-3300 требует внимания', {
                description: report.reasons.join('\n') || undefined,
            })
    }

    async function advance(
        pending: Std3300AcceptedPacket,
        records: Std3300ReceptionPreviewEntry[],
        start: number,
        isCurrent: () => boolean,
        stepByStep: boolean,
    ) {
        for (let index = start; index < records.length && isCurrent(); index++) {
            const key = sourceKey(records[index])
            const report = await inspect(pending, index, checkScope(key))
            if (!isCurrent()) return
            if (!report.replacement && report.status === 'ready') checkedSources.current.add(key)
            if (report.status === 'existing' && !stepByStep) continue
            if (report.replacement || stepByStep || report.status !== 'ready') {
                setView({pending, records, index, report, stepByStep})
                warn(report)
                return
            }
            const result = await apply(pending, index)
            if (!isCurrent()) return
            if (unpacked(result)) continue
            setView({pending, records, index, report: result, stepByStep})
            warn(result)
            return
        }
        if (!isCurrent()) return
        setView(undefined)
        toast.success('Распаковка СТД-3300 завершена')
    }

    async function open(pending: Std3300AcceptedPacket, isCurrent: () => boolean) {
        if (!pending.preview) throw new Error('В пакете не найден список записей.')
        checkedSources.current.clear()
        setOpening(true)
        try {
            const preview = await readStd3300ReceptionPreview(pending.preview, isCurrent)
            if (!preview || !isCurrent()) return
            if (preview.warning || preview.records.length !== pending.packet.recordCount)
                throw new Error(preview.warning ?? 'Список записей принят не полностью.')
            await advance(pending, preview.records, 0, isCurrent, stepByStep)
        } finally {
            setOpening(false)
        }
    }

    async function applyAll(
        pending: Std3300AcceptedPacket,
        isCurrent: () => boolean,
        replaceArchive: boolean,
    ) {
        const result = await apply(pending, undefined, undefined, {replaceArchive})
        if (!isCurrent()) return
        if (unpacked(result) && result.reasons.length)
            toast.warning('Измерения СТД-3300 сохранены частично', {
                description: result.reasons.join('\n'),
            })
        else if (unpacked(result)) toast.success('Измерения СТД-3300 сохранены')
        else warn(result)
    }

    function handleRecord(action: 'apply' | 'skip' | 'skipUnit') {
        if (!activeView) return
        const {pending, records, index, editedTarget, replacementAccepted} = activeView
        void run(async (isCurrent) => {
            let next = index + 1
            if (action === 'apply') {
                const report = await apply(pending, index, editedTarget, {
                    confirmed: replacementAccepted,
                })
                if (!isCurrent()) return
                if (!unpacked(report)) {
                    setView({...activeView, report, replacementAccepted: undefined})
                    warn(report)
                    return
                }
                checkedSources.current.add(sourceKey(records[index], editedTarget))
            } else if (action === 'skipUnit') {
                const entry = records[index]
                if (entry) {
                    const unit = getStd3300PreviewUnit(entry.record)
                    let candidate = records[next]
                    while (candidate && getStd3300PreviewUnit(candidate.record) === unit) {
                        next++
                        candidate = records[next]
                    }
                }
            }
            await advance(pending, records, next, isCurrent, activeView.stepByStep)
        })
    }

    function handleReplacement(decision: 'replace' | 'keep') {
        const offer = activeView?.report.replacement
        if (!activeView || !offer) return
        const {pending, records, index, editedTarget, stepByStep} = activeView
        if (decision === 'replace' && stepByStep) {
            setView({...activeView, replacementAccepted: offer})
            return
        }
        void run(async (isCurrent) => {
            const key = sourceKey(records[index], editedTarget)
            if (decision === 'keep') {
                checkedSources.current.add(key)
                if (offer.scope === 'record') {
                    await advance(pending, records, index + 1, isCurrent, stepByStep)
                    return
                }
                const report = await inspect(pending, index, 'record', editedTarget)
                if (!isCurrent()) return
                if (report.replacement || report.status !== 'ready' || stepByStep) {
                    setView({...activeView, report})
                    warn(report)
                    return
                }
            }
            const report = await apply(pending, index, editedTarget, {
                confirmed: decision === 'replace' ? offer : undefined,
            })
            if (!isCurrent()) return
            if (!unpacked(report)) {
                setView({...activeView, report})
                warn(report)
                return
            }
            checkedSources.current.add(key)
            await advance(pending, records, index + 1, isCurrent, stepByStep)
        })
    }

    function inspectCurrent(target = activeView?.editedTarget) {
        if (!activeView) return
        void run(async (isCurrent) => {
            const key = sourceKey(activeView.records[activeView.index], target)
            const report = await inspect(
                activeView.pending,
                activeView.index,
                checkScope(key),
                target,
            )
            if (!isCurrent()) return
            if (report.status === 'existing') {
                await advance(
                    activeView.pending,
                    activeView.records,
                    activeView.index + 1,
                    isCurrent,
                    activeView.stepByStep,
                )
                return
            }
            setView({
                ...activeView,
                report,
                editedTarget:
                    report.status === 'ready' || report.target ? target : activeView.editedTarget,
                replacementAccepted: undefined,
            })
            warn(report)
        })
    }

    return {
        opening: opening && !!current,
        view: activeView,
        reset,
        open,
        applyAll,
        handleRecord,
        handleReplacement,
        editTarget: (target: Std3300UnpackTarget) => inspectCurrent(target),
        checkCurrent: () => inspectCurrent(),
    }
}
