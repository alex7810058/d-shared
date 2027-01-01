import {useMutation} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {receiveStdFile} from '../api/std-file-reception'
import type {Std3300DeviceReceptionReport} from '../api/std3300-device-reception'
import {useStd3300PacketExport} from './useStd3300PacketExport'
import {useStd3300PacketUnpack, type Std3300AcceptedPacket} from './useStd3300PacketUnpack'

type PendingPacket = Std3300AcceptedPacket & {
    analyzerId: string | undefined
    deviceKey?: string
    fileName?: string
    saveFile: boolean
}

/** Управляет действиями с принятым пакетом СТД-3300 и блокировкой операций. */
export function useStd3300ReceptionPacket(
    analyzerId: string | undefined,
    deviceKey: string | undefined,
    supported: boolean,
    replacementSupported: boolean,
) {
    const [saveFile, setSaveFile] = useState(false)
    const [interactive, setInteractive] = useState(false)
    const [stepByStep, setStepByStep] = useState(false)
    const [pending, setPending] = useState<PendingPacket>()
    const lock = useRef(false)
    const era = useRef(0)
    useLayoutEffect(
        () => () => {
            era.current += 1
        },
        [analyzerId],
    )
    const mutation = useMutation({
        mutationKey: queryKeys.dataImport.acquire,
        mutationFn: (command: (isCurrent: () => boolean) => Promise<void>) => {
            const generation = era.current
            return command(() => generation === era.current)
        },
        retry: false,
        gcTime: 0,
    })
    const current =
        pending &&
        pending.analyzerId === analyzerId &&
        (pending.fileName || !deviceKey || pending.deviceKey === deviceKey)
            ? pending
            : undefined
    const packetExport = useStd3300PacketExport()
    const packetUnpack = useStd3300PacketUnpack(current, stepByStep, replacementSupported, run)
    const busy = mutation.isPending || packetExport.folder.picking

    function startReception() {
        setPending(undefined)
        packetUnpack.reset()
    }

    async function run(
        command: (isCurrent: () => boolean) => Promise<void>,
        errorTitle = 'Не удалось распаковать записи СТД-3300',
    ) {
        if (lock.current) return
        lock.current = true
        const generation = era.current
        try {
            await mutation.mutateAsync(command)
        } catch (error) {
            if (generation === era.current)
                toast.error(errorTitle, {
                    description: error instanceof Error ? error.message : undefined,
                })
        } finally {
            lock.current = false
        }
    }

    function loadFile(file: File) {
        if (lock.current) return
        startReception()
        return run(async (isCurrent) => {
            const {packet} = await receiveStdFile('STD3300', file, isCurrent)
            if (!isCurrent()) return
            setPending({
                analyzerId,
                fileName: file.name,
                packet,
                saveFile: false,
                preview: {
                    fileBatchId: packet.batchId,
                    references: [{token: packet.batchId, recordCount: packet.recordCount}],
                    incomplete: false,
                },
            })
        }, 'Не удалось открыть файл СТД-3300')
    }

    async function onReceived(
        report: Std3300DeviceReceptionReport,
        autoUnpack: boolean,
        replaceArchive: boolean,
    ) {
        if (!report.packet) {
            if (report.results.some((item) => item.measuredPointCount > 0))
                toast.warning('Принятый пакет СТД-3300 недоступен для файла и распаковки')
            return
        }
        const accepted = {
            analyzerId,
            deviceKey: report.deviceKey,
            packet: report.packet,
            preview: report.packet.preview
                ? {
                      deviceKey: report.deviceKey,
                      hubUid: report.hubUid,
                      references: report.packet.preview,
                      incomplete: false,
                  }
                : undefined,
            saveFile,
        }
        setPending(accepted)
        if (!saveFile && !autoUnpack) return
        await run(async (isCurrent) => {
            if (saveFile) await packetExport.save(accepted.packet, isCurrent)
            if (!autoUnpack || !isCurrent()) return
            if (interactive) await packetUnpack.open(accepted, isCurrent)
            else await packetUnpack.applyAll(accepted, isCurrent, replaceArchive)
        })
    }

    return {
        settings: {
            supported,
            saveFile,
            setSaveFile,
            interactive,
            setInteractive,
            stepByStep,
            setStepByStep,
        },
        busy,
        fileName: current?.fileName,
        filePreview: current?.fileName ? current.preview : undefined,
        exportFolder: packetExport.folder,
        canUnpack: !!current && !busy,
        canRetryFile:
            !!current?.saveFile && packetExport.savedBatchId !== current.packet.batchId && !busy,
        opening: packetUnpack.opening,
        view: packetUnpack.view,
        startReception,
        onReceived,
        loadFile,
        close: () => {
            if (!lock.current) packetUnpack.reset()
        },
        unpack: () => {
            if (current) void run((isCurrent) => packetUnpack.open(current, isCurrent))
        },
        retryFile: () => {
            if (current) void run((isCurrent) => packetExport.save(current.packet, isCurrent))
        },
        handleRecord: packetUnpack.handleRecord,
        handleReplacement: packetUnpack.handleReplacement,
        editTarget: packetUnpack.editTarget,
        checkCurrent: packetUnpack.checkCurrent,
    }
}
