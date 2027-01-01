import {Plus} from 'lucide-react'

import {RepairPickerTree} from '@/features/defect-catalog'
import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {Work} from '../api/orders'
import {useRepairSelection} from '../hooks/useRepairSelection'
import {Action} from './OrderControls'

export type EditorProps = {
    original: Work[]
    save: (items: Work[]) => void
    close: () => void
    busy: boolean
}
export function RepairSelection({original, save, close, busy}: EditorProps) {
    const {loading, error, retry, query, filter, additions, tree} = useRepairSelection(original)
    return (
        <>
            <Input
                placeholder="Поиск по коду или названию"
                aria-label="Поиск ремонтных работ"
                value={query}
                onChange={(e) => filter(e.target.value)}
            />
            <ScrollArea className="h-[46dvh] rounded border">
                {loading ? (
                    <DataState tone="loading" title="Загрузка работ" />
                ) : error ? (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить справочник"
                        action={
                            <Action tip="Повторить" onClick={retry}>
                                Повторить
                            </Action>
                        }
                    />
                ) : !tree.nodes.length ? (
                    <DataState title="Справочник пуст" />
                ) : (
                    <RepairPickerTree {...tree} />
                )}
            </ScrollArea>
            <div className="flex justify-end gap-2">
                <Action tip="Отмена" disabled={busy} onClick={close}>
                    Отмена
                </Action>
                <Action
                    variant="default"
                    tip="Добавить выбранные работы"
                    disabled={busy || error || loading || !additions.length}
                    onClick={() => save([...original, ...additions])}
                >
                    <Plus />
                    Добавить ({additions.length})
                </Action>
            </div>
        </>
    )
}
