import {useState} from 'react'
import {toast} from 'sonner'

import {downloadFile} from '@/shared/lib/download-file'

import type {RepairListData} from '../api/repair-list'
import {repairCsv, repairXml} from '../utils/repair-list-export'

/** Сохраняет показанный список без повторного отбора агрегатов на сервере. */
export function useRepairListExport(list: RepairListData) {
    const [open, setOpen] = useState(false)
    function save(format: 'csv' | 'xml') {
        setOpen(false)
        try {
            const csv = format === 'csv'
            const blob = new Blob([csv ? repairCsv(list) : repairXml(list)], {
                type: csv ? 'text/csv;charset=utf-8' : 'application/xml;charset=utf-8',
            })
            downloadFile({blob, fileName: 'Список ремонта.' + format})
        } catch {
            toast.error('Не удалось сохранить список ремонта в ' + format.toUpperCase())
        }
    }
    return {open, setOpen, save}
}
