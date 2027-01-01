import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'

import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {referenceValue, textValue, type DraftItem} from '../../utils/utils'

export function BulkDefectFulcrums({
    editor,
    defects,
    apply,
}: {
    editor: AggregateEditorState
    defects: DraftItem[]
    apply: (ids: string[]) => void
}) {
    const [ids, setIds] = useState<string[]>([])
    return (
        <fieldset className="flex w-full flex-col gap-2 lg:w-112.5 lg:shrink-0 lg:px-4">
            <p className="text-sm font-medium">Выбрано дефектов: {defects.length}</p>
            <p className="text-sm">
                Выберите опоры по порядку. Применение заменит прежние опоры всех выбранных дефектов.
            </p>
            <div className="flex gap-2">
                <h3 className="w-1/5 shrink-0 text-base font-semibold">Опоры</h3>
                <div className="flex max-h-50 min-w-0 flex-1 flex-col overflow-y-auto rounded-sm border border-gray-200 bg-white">
                    {editor.draft.fulcrums.length === 0 && (
                        <p className="px-3 py-2 text-sm">Опоры не найдены</p>
                    )}
                    {editor.draft.fulcrums.map((f) => {
                        const index = ids.indexOf(f.id)
                        const shaft = editor.draft.shafts.find(
                            (s) => s.id === referenceValue(f.shaft),
                        )
                        return (
                            <label
                                key={f.id}
                                className={`flex cursor-pointer items-center gap-2 border-b border-gray-100 px-1 py-1 last:border-b-0 has-focus-visible:outline-2 ${index >= 0 ? 'bg-blue-20 hover:bg-blue-20' : 'hover:bg-accent-10'}`}
                            >
                                <Checkbox
                                    aria-label={`Опора ${textValue(f.number) || f.id}`}
                                    checked={index >= 0}
                                    onCheckedChange={() =>
                                        setIds((current) =>
                                            current.includes(f.id)
                                                ? current.filter((id) => id !== f.id)
                                                : [...current, f.id],
                                        )
                                    }
                                    className="sr-only"
                                />
                                <span
                                    aria-hidden="true"
                                    className="inline-flex size-5 shrink-0 items-center justify-center text-[11px] font-bold"
                                >
                                    {index >= 0 ? index + 1 : ''}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-[13px]">{`Опора ${textValue(f.number) || f.id}: ${shaft ? `вал ${textValue(shaft.number) || shaft.id}` : 'вал не назначен'}`}</span>
                            </label>
                        )
                    })}
                </div>
            </div>
            <div className="flex justify-end">
                <Button disabled={ids.length === 0} onClick={() => apply(ids)}>
                    Применить
                </Button>
            </div>
        </fieldset>
    )
}
