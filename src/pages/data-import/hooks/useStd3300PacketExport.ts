import {useState} from 'react'
import {toast} from 'sonner'

import {exportStd3300Packet, type Std3300ReceptionPacket} from '../api/std3300-reception-packet'
import {useStd500ExportFolder} from './useStd500ExportFolder'

/** Сохраняет файл из принятого пакета СТД-3300 и запоминает результат экспорта. */
export function useStd3300PacketExport() {
    const folder = useStd500ExportFolder('STD3300')
    const [savedBatchId, setSavedBatchId] = useState<string>()

    async function save(packet: Std3300ReceptionPacket, isCurrent: () => boolean) {
        try {
            const file = await exportStd3300Packet(packet, isCurrent)
            if (!isCurrent()) return
            await folder.save(file)
            if (!isCurrent()) return
            setSavedBatchId(packet.batchId)
            toast.success('Файл СТД-3300 сохранён')
        } catch (error) {
            if (isCurrent())
                toast.error('Не удалось сохранить файл СТД-3300', {
                    description: error instanceof Error ? error.message : undefined,
                })
        }
    }

    return {folder, savedBatchId, save}
}
