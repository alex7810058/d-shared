import {X} from 'lucide-react'
import type {ReactNode} from 'react'

import {Button} from '@/shared/ui/button'

import type {useAggregateSchemes} from '../../hooks/useAggregateSchemes'
import {schemeModes} from '../../model/schemes'
import {schemeElementName} from '../../utils/aggregate-schemes'

type Props = Pick<
    ReturnType<typeof useAggregateSchemes>,
    'mode' | 'rows' | 'selected' | 'update' | 'selectElement' | 'removeText' | 'addText'
> & {editable: boolean; controls?: ReactNode}

export function SchemeElementList({
    mode,
    rows,
    selected,
    update,
    selectElement,
    removeText,
    addText,
    editable,
    controls,
}: Props) {
    return (
        <>
            <div className="space-y-3">
                <div
                    className="w-30 space-y-1 rounded-xl bg-gray-100 p-1"
                    aria-label="Тип элемента"
                >
                    <p className="px-2 py-0.5 text-[10px] font-medium text-black">Тип элемента</p>
                    {schemeModes.map((row) => (
                        <Button
                            key={row.id}
                            variant={mode === row.id ? 'secondary' : 'ghost'}
                            aria-pressed={mode === row.id}
                            className={
                                mode === row.id
                                    ? 'flex h-8 w-full justify-start gap-2 rounded-lg bg-white px-2 text-sm font-normal shadow-sm hover:bg-white'
                                    : 'flex h-8 w-full justify-start gap-2 rounded-lg px-2 text-sm font-normal'
                            }
                            style={
                                mode === row.id
                                    ? {
                                          color: {
                                              shaft: '#10B981',
                                              fulcrum: '#F59E0B',
                                              transmission: '#8B5CF6',
                                              supplement: '#EC4899',
                                              text: '#000000',
                                          }[row.id],
                                      }
                                    : undefined
                            }
                            onClick={() => update('dbSchemeType', row.id, true)}
                        >
                            <span aria-hidden="true" className={`size-3 rounded-sm ${row.color}`} />
                            {row.label}
                        </Button>
                    ))}
                </div>
                {controls}
            </div>
            <div className="w-48 max-w-full space-y-1 rounded-xl bg-gray-100 p-1">
                <p className="px-2 py-0.5 text-[10px] font-medium text-black">
                    {
                        {
                            shaft: 'Выберите вал',
                            fulcrum: 'Выберите опору',
                            transmission: 'Выберите передачу',
                            supplement: 'Выберите довесок',
                            text: 'Выберите текст',
                        }[mode]
                    }
                </p>
                {mode === 'text' && editable && (
                    <Button
                        variant="ghost"
                        aria-label="Добавить текст"
                        className="h-7 w-full justify-start rounded-lg bg-blue-50 px-2 text-xs font-normal text-blue-700 hover:bg-[#dbeafe] hover:text-blue-700"
                        onClick={() => addText()}
                    >
                        + Добавить текст
                    </Button>
                )}
                {mode !== 'text' &&
                    rows.map((item) => (
                        <Button
                            key={item.id}
                            variant={selected === item.id ? 'secondary' : 'ghost'}
                            aria-pressed={selected === item.id}
                            className={
                                selected === item.id
                                    ? 'flex h-auto w-full justify-start rounded-lg bg-white px-2 py-1 text-left text-xs font-normal whitespace-normal shadow-sm hover:bg-white'
                                    : 'flex h-auto w-full justify-start rounded-lg px-2 py-1 text-left text-xs font-normal whitespace-normal'
                            }
                            style={
                                selected === item.id
                                    ? {
                                          color: {
                                              shaft: '#10B981',
                                              fulcrum: '#F59E0B',
                                              transmission: '#8B5CF6',
                                              supplement: '#EC4899',
                                              text: '#000000',
                                          }[mode],
                                      }
                                    : undefined
                            }
                            onClick={() => selectElement(item)}
                        >
                            {schemeElementName(item, mode)}
                        </Button>
                    ))}
                {mode === 'text' &&
                    rows.map((item) => (
                        <div
                            key={item.id}
                            className={
                                selected === item.id
                                    ? 'flex min-w-0 items-center gap-1 rounded-lg bg-white shadow-sm'
                                    : 'flex min-w-0 items-center gap-1'
                            }
                        >
                            <Button
                                type="button"
                                variant={selected === item.id ? 'secondary' : 'ghost'}
                                aria-pressed={selected === item.id}
                                title={schemeElementName(item, mode)}
                                className="h-7 min-w-0 flex-1 justify-start bg-transparent px-2 text-left text-xs font-normal shadow-none hover:bg-transparent"
                                onClick={() => selectElement(item)}
                            >
                                <span className="block min-w-0 truncate">
                                    {schemeElementName(item, mode)}
                                </span>
                            </Button>
                            {editable && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    className="shrink-0 text-red-500"
                                    aria-label={`Удалить текст ${schemeElementName(item, mode)}`}
                                    title="Удалить текст"
                                    onClick={() => removeText(item.id)}
                                >
                                    <X className="size-3" aria-hidden="true" />
                                </Button>
                            )}
                        </div>
                    ))}
                {!rows.length && <p className="text-muted-foreground text-xs">Нет элементов</p>}
            </div>
        </>
    )
}
