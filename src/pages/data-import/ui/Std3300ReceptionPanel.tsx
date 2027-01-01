import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {DataImportPageModel} from '../hooks/useDataImport'
import {useStdReceptionFileSource} from '../hooks/useReceptionFileSource'
import type {useStd3300DeviceReception} from '../hooks/useStd3300DeviceReception'
import type {useStd3300ReceptionPacket} from '../hooks/useStd3300ReceptionPacket'
import {ReceptionPanel} from './ReceptionPanel'
import {Std3300ReceptionPreview} from './Std3300ReceptionPreview'
import {Std3300RouteInventory} from './Std3300RouteInventory'
import {Std3300UnpackDialog} from './Std3300UnpackDialog'
import {StdUsbConnectionState} from './StdUsbConnectionState'

export function Std3300ReceptionPanel({
    model,
    reception,
    packet,
    fileReceptionSupported = false,
}: {
    model: Pick<DataImportPageModel, 'std3300Connection'>
    reception: ReturnType<typeof useStd3300DeviceReception>
    packet: ReturnType<typeof useStd3300ReceptionPacket>
    fileReceptionSupported?: boolean
}) {
    const {dialog} = reception
    const {settings, exportFolder} = packet
    const file = useStdReceptionFileSource(fileReceptionSupported, packet.loadFile)
    const preview = file.selected ? packet.filePreview : reception.preview
    const canEditPacketOptions = settings.supported && !reception.busy && !packet.busy
    const canUnpack = packet.canUnpack && !dialog && file.selected === Boolean(packet.fileName)

    return (
        <>
            <ReceptionPanel
                device="СТД-3300"
                busy={reception.busy || packet.busy}
                connection={
                    !file.selected && (
                        <StdUsbConnectionState message={model.std3300Connection?.message} />
                    )
                }
                fileSource={file.fileSource && {...file.fileSource, name: packet.fileName}}
                loadParameters={{
                    checked: reception.loadParameters,
                    update: reception.setLoadParameters,
                }}
                autoUnpack={{checked: reception.persist, update: reception.setPersist}}
                saveFile={{
                    checked: settings.saveFile,
                    update: canEditPacketOptions ? settings.setSaveFile : undefined,
                }}
                interactive={{
                    checked: settings.interactive,
                    update:
                        file.selected || canEditPacketOptions ? settings.setInteractive : undefined,
                }}
                stepByStep={{
                    checked: settings.stepByStep,
                    update:
                        file.selected || canEditPacketOptions ? settings.setStepByStep : undefined,
                }}
                folder={{
                    name: settings.saveFile ? exportFolder.name : undefined,
                    pick:
                        settings.saveFile && canEditPacketOptions && exportFolder.available
                            ? exportFolder.pick
                            : undefined,
                    retry: settings.saveFile && packet.canRetryFile ? packet.retryFile : undefined,
                }}
                onReceive={
                    file.selected
                        ? file.pick
                        : reception.canOpen && !packet.busy
                          ? reception.open
                          : undefined
                }
                previewAction={
                    <Std3300ReceptionPreview
                        key={preview?.references[0]?.token}
                        capture={preview}
                        disabled={reception.busy || packet.busy || !!dialog}
                    />
                }
                onUnpack={canUnpack ? packet.unpack : undefined}
            />
            <Std3300UnpackDialog reception={packet} />
            <Dialog
                open={!!dialog}
                onOpenChange={(open) => {
                    if (!open) reception.close()
                }}
            >
                <DialogContent className="sm:max-w-2xl" showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Маршруты</DialogTitle>
                        <DialogDescription>Выберите задания в памяти СТД-3300.</DialogDescription>
                    </DialogHeader>
                    {dialog?.inventory?.routes && (
                        <Std3300RouteInventory
                            inventory={dialog.inventory}
                            selection={{
                                mode: 'receive',
                                selected: dialog.selected,
                                onToggle: reception.toggle,
                            }}
                        />
                    )}
                    {dialog?.inventory?.state === 'empty' && (
                        <DataState title="В памяти прибора нет заданий" />
                    )}
                    {dialog && !dialog.inventory && (
                        <DataState tone="loading" title="Читаем список маршрутов…" />
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={reception.close}>
                            Отмена
                        </Button>
                        <Button disabled={!reception.canReceive} onClick={reception.receive}>
                            Принять
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
