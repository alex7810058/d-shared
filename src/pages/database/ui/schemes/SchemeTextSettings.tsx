import {useId} from 'react'

import {Input} from '@/shared/ui/input'

import {textValue, type DraftItem} from '../../utils/utils'

export function SchemeTextSettings({
    item,
    patchText,
}: {
    item: DraftItem
    patchText: (patch: Record<string, unknown>) => void
}) {
    const fieldId = useId()
    return (
        <div className="w-fit max-w-full space-y-2 rounded-xl bg-gray-100 p-2">
            <p className="px-1 text-[10px] font-medium text-black">Оформление текста</p>
            <label htmlFor={`${fieldId}-size`} className="flex items-center gap-2 text-xs">
                Размер
                <Input
                    aria-label="Размер текста"
                    className="w-15 bg-white px-1.5 text-xs"
                    id={`${fieldId}-size`}
                    type="number"
                    min={8}
                    max={96}
                    value={item.fontSize == null ? 14 : textValue(item.fontSize)}
                    onChange={(event) =>
                        patchText({
                            fontSize: event.target.value === '' ? '' : Number(event.target.value),
                        })
                    }
                    onBlur={() =>
                        patchText({
                            fontSize: Math.min(96, Math.max(8, Number(item.fontSize) || 14)),
                        })
                    }
                />
            </label>
            <label htmlFor={`${fieldId}-color`} className="flex items-center gap-2 text-xs">
                Цвет
                <Input
                    aria-label="Цвет текста"
                    className="w-12 p-1"
                    id={`${fieldId}-color`}
                    type="color"
                    value={textValue(item.color) || '#1f2937'}
                    onChange={(event) => patchText({color: event.target.value})}
                />
            </label>
        </div>
    )
}
