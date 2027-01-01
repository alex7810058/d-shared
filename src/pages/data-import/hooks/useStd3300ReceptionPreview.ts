import {useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {
    readStd3300ReceptionPreview,
    type Std3300ReceptionPreviewCapture,
    type Std3300ReceptionPreviewEntry,
} from '../api/std3300-reception-preview'

export function useStd3300ReceptionPreview(capture: Std3300ReceptionPreviewCapture | undefined) {
    const [open, setOpen] = useState(false)
    const [records, setRecords] = useState<Std3300ReceptionPreviewEntry[]>()
    const serial = useRef(0)

    useLayoutEffect(
        () => () => {
            serial.current += 1
        },
        [],
    )

    async function setVisible(visible: boolean) {
        if (!visible) {
            serial.current += 1
            setOpen(false)
            return
        }
        if (!capture || open) return
        setOpen(true)
        if (records) return

        const request = ++serial.current
        const isCurrent = () => request === serial.current
        try {
            const result = await readStd3300ReceptionPreview(capture, isCurrent)
            if (!isCurrent() || !result) return
            setRecords(result.records)
            if (result.warning || capture.incomplete)
                toast.warning('Часть записей СТД-3300 недоступна для просмотра', {
                    description: result.warning,
                })
        } catch (error) {
            if (!isCurrent()) return
            setOpen(false)
            toast.error('Не удалось открыть принятые записи СТД-3300', {
                description: error instanceof Error ? error.message : undefined,
            })
        }
    }

    return {open, records, setVisible}
}
