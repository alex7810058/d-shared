import {useRef, type MouseEventHandler, type ReactNode} from 'react'

import {TabsContent} from '@/shared/ui/tabs'

import type {DataImportPageModel} from '../hooks/useDataImport'
import {useStdReceptionFileSource} from '../hooks/useReceptionFileSource'
import {useStd500Reception} from '../hooks/useStd500Reception'
import {useStd510InteractiveReception} from '../hooks/useStd510InteractiveReception'
import {useStd3300DeviceReception} from '../hooks/useStd3300DeviceReception'
import {useStd3300ReceptionPacket} from '../hooks/useStd3300ReceptionPacket'
import {ReceptionPanel, type ReceptionPanelProps} from './ReceptionPanel'
import {Std500ReceptionDialog} from './Std500ReceptionDialog'
import {Std500StagedReceptionDialog} from './Std500StagedReceptionDialog'
import {Std510InteractiveDialog} from './Std510InteractiveDialog'
import {Std3300ReceptionPanel} from './Std3300ReceptionPanel'
import {StdUsbConnectionState} from './StdUsbConnectionState'

export function ReceptionTab({
    model,
    stagedReceptionSupported,
    std500InteractiveReceptionSupported,
    std3300PacketSupported,
    std3300ArchiveReplacementSupported,
    children,
}: {
    model: DataImportPageModel
    stagedReceptionSupported: boolean
    std500InteractiveReceptionSupported: boolean
    std3300PacketSupported: boolean
    std3300ArchiveReplacementSupported: boolean
    children: ReactNode
}) {
    const receiving = model.mode === 'receive'
    const reception500 = useStd500Reception(
        receiving && model.family === 'STD500',
        stagedReceptionSupported,
        std500InteractiveReceptionSupported,
    )
    const {snapshot, staged} = reception500
    const receiveButton = useRef<HTMLButtonElement>(null)
    const dialogTrigger = useRef<HTMLButtonElement>(null)
    const reception510 = useStd510InteractiveReception(receiving && model.family === 'STD510')
    const file510 = useStdReceptionFileSource(
        model.std510FileReceptionSupported,
        reception510.loadFile,
    )
    const file500 = useStdReceptionFileSource(
        model.std500FileReceptionSupported,
        reception500.loadFile,
    )
    const sameSource500 = file500.selected === Boolean(reception500.fileName)
    const sameSource510 = file510.selected === Boolean(reception510.session?.fileName)
    const isStd3300 = model.family === 'STD3300'
    const analyzer3300 = isStd3300 ? model.deviceId : undefined
    const device3300 = isStd3300 ? (model.device?.deviceKey ?? undefined) : undefined
    const packet3300 = useStd3300ReceptionPacket(
        analyzer3300,
        device3300,
        isStd3300 && std3300PacketSupported,
        isStd3300 && std3300ArchiveReplacementSupported,
    )
    const {settings: packetSettings} = packet3300
    const reception3300 = useStd3300DeviceReception(analyzer3300, device3300, receiving, {
        supported: packetSettings.supported,
        usePacket: packetSettings.saveFile || packetSettings.interactive,
        replaceArchive: std3300ArchiveReplacementSupported && !packetSettings.interactive,
        startReception: packet3300.startReception,
        onReceived: packet3300.onReceived,
    })

    const receive500: MouseEventHandler<HTMLButtonElement> = (event) => {
        receiveButton.current = event.currentTarget
        dialogTrigger.current = event.currentTarget
        if (file500.selected) file500.pick()
        else void reception500.receive()
    }

    const view500: MouseEventHandler<HTMLButtonElement> = (event) => {
        dialogTrigger.current = event.currentTarget
        reception500.openView?.()
    }

    const unpack500: MouseEventHandler<HTMLButtonElement> = (event) => {
        dialogTrigger.current = event.currentTarget
        void reception500.openUnpack?.()
    }

    function restoreDialogFocus(event: Event) {
        event.preventDefault()
        const trigger = dialogTrigger.current
        if (trigger?.isConnected && !trigger.disabled) trigger.focus()
        else receiveButton.current?.focus()
    }

    let panel: ReceptionPanelProps | undefined
    switch (model.family) {
        case 'STD500':
            panel = {
                device: 'СТД-500',
                busy: reception500.busy,
                connection: !file500.selected && (
                    <StdUsbConnectionState message={model.std500Connection} />
                ),
                fileSource: file500.fileSource && {
                    ...file500.fileSource,
                    name: reception500.fileName,
                },
                includeSignal: {checked: snapshot.includeSignal, update: snapshot.setIncludeSignal},
                autoUnpack: {
                    checked: staged.autoUnpack,
                    update:
                        staged.supported || !staged.autoUnpack ? staged.setAutoUnpack : undefined,
                },
                saveFile: {
                    checked: staged.saveFile,
                    update: staged.supported || staged.saveFile ? staged.setSaveFile : undefined,
                },
                interactive: {
                    checked: staged.interactive,
                    update:
                        file500.selected || staged.interactiveSupported || staged.interactive
                            ? staged.setInteractive
                            : undefined,
                },
                stepByStep: {
                    checked: staged.step,
                    update:
                        file500.selected ||
                        Boolean(reception500.fileName) ||
                        staged.supported ||
                        staged.step
                            ? staged.setStep
                            : undefined,
                },
                folder: {
                    name: staged.exportFolder.name,
                    pick:
                        staged.saveFile && staged.supported && staged.exportFolder.available
                            ? staged.exportFolder.pick
                            : undefined,
                },
                onReceive: file500.selected || reception500.canReceive ? receive500 : undefined,
                onView: sameSource500 && reception500.openView ? view500 : undefined,
                onUnpack: sameSource500 && reception500.openUnpack ? unpack500 : undefined,
            }
            break
        case 'STD510':
            panel = {
                device: 'СТД-510',
                busy: reception510.busy || reception510.exportFolder.picking,
                connection: <StdUsbConnectionState message={model.std510Connection} />,
                includeSignal: {
                    checked: reception510.includeSignal,
                    update: reception510.setIncludeSignal,
                },
                autoUnpack: {checked: reception510.autoUnpack, update: reception510.setAutoUnpack},
                fileSource: file510.fileSource && {
                    ...file510.fileSource,
                    name: reception510.session?.fileName,
                },
                saveFile: {
                    checked: reception510.saveFile,
                    update: reception510.setSaveFile,
                },
                folder: {
                    name: reception510.exportFolder.name,
                    pick:
                        reception510.saveFile && reception510.exportFolder.available
                            ? () => void reception510.exportFolder.pick()
                            : undefined,
                },
                interactive: {
                    checked: !model.std510AutomaticUnpackSupported || reception510.interactive,
                    update: model.std510AutomaticUnpackSupported
                        ? reception510.setInteractive
                        : undefined,
                },
                stepByStep: {checked: reception510.stepByStep, update: reception510.setStepByStep},
                onReceive: file510.selected ? file510.pick : reception510.open,
                onView:
                    sameSource510 && reception510.canView
                        ? () => reception510.showRecords()
                        : undefined,
                onUnpack: sameSource510 && reception510.canUnpack ? reception510.start : undefined,
            }
            break
    }

    return (
        <>
            <TabsContent
                value="receive"
                className="data-[state=active]:flex data-[state=active]:flex-col"
            >
                {isStd3300 ? (
                    <Std3300ReceptionPanel
                        model={model}
                        reception={reception3300}
                        packet={packet3300}
                        fileReceptionSupported={model.std3300FileReceptionSupported}
                    />
                ) : panel ? (
                    <ReceptionPanel {...panel} />
                ) : (
                    children
                )}
            </TabsContent>
            <Std500ReceptionDialog
                report={snapshot.showReport ? snapshot.report : null}
                onClose={snapshot.close}
                onCloseAutoFocus={restoreDialogFocus}
            />
            <Std500StagedReceptionDialog reception={staged} onCloseAutoFocus={restoreDialogFocus} />
            <Std510InteractiveDialog reception={reception510} />
        </>
    )
}
