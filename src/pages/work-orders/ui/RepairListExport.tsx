import {ChevronDown, Download, FileCode, FileSpreadsheet} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'

import type {RepairListData} from '../api/repair-list'
import {useRepairListExport} from '../hooks/useRepairListExport'
import {Action} from './OrderControls'

/** Предлагает форматы экспорта общего списка рядом с просмотром и печатью. */
export function RepairListExport({list, disabled}: {list: RepairListData; disabled: boolean}) {
    const {open, setOpen, save} = useRepairListExport(list)
    return (
        <Popover open={open && !disabled} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-primary text-primary rounded-sm bg-white font-normal"
                    aria-label="Экспорт списка ремонта"
                    title="Экспорт списка ремонта"
                    disabled={disabled}
                >
                    <Download /> Экспорт <ChevronDown />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                aria-label="Формат экспорта"
                className="flex w-max flex-col gap-1 p-1"
            >
                <Action tip="Сохранить в CSV" onClick={() => save('csv')}>
                    <FileSpreadsheet /> CSV
                </Action>
                <Action tip="Сохранить в XML" onClick={() => save('xml')}>
                    <FileCode /> XML
                </Action>
            </PopoverContent>
        </Popover>
    )
}
