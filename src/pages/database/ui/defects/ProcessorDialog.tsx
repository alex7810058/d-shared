import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/shared/ui/dialog'
import {RadioGroup, RadioGroupItem} from '@/shared/ui/radio-group'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useProcessorChoices} from '../../hooks/useProcessorChoices'
import type {ProcessorChoice} from '../../utils/processor-choices'
import {DefectBrowser} from './DefectBrowser'

export function ProcessorDialog({
    close,
    apply,
    selectedId,
    sourceId,
    mode = 'add',
}: {
    close: () => void
    apply: (rows: ProcessorChoice[]) => void
    selectedId?: number
    sourceId?: number
    mode?: 'add' | 'replace'
}) {
    const [browserOpen, setBrowserOpen] = useState(false)
    const {
        catalog,
        category,
        changeFilters,
        type,
        showAll,
        orderedCats,
        rows,
        choices,
        selected,
        all,
        loading,
        error,
        canApply,
        retry,
        setType,
        toggle,
        selectAll,
    } = useProcessorChoices(mode, selectedId, sourceId)
    return (
        <Dialog
            open
            onOpenChange={(v) => {
                if (!v) close()
            }}
        >
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-200">
                <DialogTitle className="m-0 text-[19px]">Выберите процессор</DialogTitle>
                <DialogDescription className="sr-only">
                    Выберите дефекты из справочника.
                </DialogDescription>
                <div className="flex h-125 min-h-0">
                    <aside className="flex w-62.5 min-w-0 shrink-0 flex-col gap-4 border-r p-4 max-sm:w-2/5">
                        <div className="flex min-h-0 flex-1 flex-col gap-2">
                            <div className="flex items-center justify-between gap-2 text-[13px]">
                                <span className="font-medium">Целевые элементы</span>
                                <label
                                    htmlFor="processor-show-all"
                                    className="flex cursor-pointer items-center gap-2 text-xs"
                                >
                                    <Checkbox
                                        id="processor-show-all"
                                        checked={showAll}
                                        onCheckedChange={(value) =>
                                            changeFilters(
                                                value === true
                                                    ? {showAll: true, category: ''}
                                                    : {showAll: false},
                                            )
                                        }
                                    />
                                    Все
                                </label>
                            </div>
                            <ScrollArea
                                aria-label="Целевые элементы"
                                className="min-h-0 flex-1 rounded-lg border bg-white"
                            >
                                {orderedCats.map((cat) => (
                                    <Button
                                        key={cat.id}
                                        variant="ghost"
                                        aria-pressed={!showAll && category === String(cat.id)}
                                        className={`aria-pressed:bg-blue-80 h-auto w-full justify-start rounded-none px-3 py-2 text-left text-[13px] font-normal whitespace-normal aria-pressed:text-white ${cat.parent_id ? 'pl-6' : ''}`}
                                        onClick={() =>
                                            changeFilters({
                                                category: String(cat.id),
                                                showAll: false,
                                            })
                                        }
                                    >
                                        {cat.name}
                                    </Button>
                                ))}
                            </ScrollArea>
                        </div>
                        <RadioGroup
                            aria-label="Вид дефектов"
                            value={type}
                            onValueChange={setType}
                            className="gap-4 text-[13px]"
                        >
                            <label
                                htmlFor="processor-main"
                                className="flex cursor-pointer items-center gap-2"
                            >
                                <RadioGroupItem id="processor-main" value="main" />
                                Основные
                            </label>
                            <label
                                htmlFor="processor-additional"
                                className="flex cursor-pointer items-center gap-2"
                            >
                                <RadioGroupItem id="processor-additional" value="additional" />
                                Дополнительные
                            </label>
                        </RadioGroup>
                    </aside>
                    <div className="flex min-w-0 flex-1 flex-col p-4">
                        <div className="mb-2 flex items-center justify-between gap-2 text-[13px]">
                            <span className="font-medium">Процессор</span>
                            {mode === 'add' && (
                                <label
                                    htmlFor="processor-select-all"
                                    className="flex cursor-pointer items-center gap-2 text-xs"
                                >
                                    <Checkbox
                                        id="processor-select-all"
                                        checked={all}
                                        onCheckedChange={(v) => selectAll(v === true)}
                                    />
                                    Добавить все
                                </label>
                            )}
                        </div>
                        {loading ? (
                            <p>Загрузка…</p>
                        ) : error ? (
                            <div role="alert">
                                Не удалось загрузить справочник дефектов.
                                <Button onClick={retry}>Повторить</Button>
                            </div>
                        ) : (
                            <ScrollArea className="min-h-0 flex-1">
                                {rows.map((row) => (
                                    <label
                                        key={row.key}
                                        className={`flex cursor-pointer items-center gap-2 rounded border-b px-3 py-2 ${selected.has(row.key) ? 'bg-blue-20 hover:bg-blue-20' : 'hover:bg-accent-10'}`}
                                    >
                                        <Checkbox
                                            checked={selected.has(row.key)}
                                            disabled={!row.available && !selected.has(row.key)}
                                            onCheckedChange={(value) => toggle(row, value === true)}
                                        />
                                        {row.label}
                                    </label>
                                ))}
                                {!rows.length && (
                                    <p className="text-muted-foreground px-3 py-4 text-[13px]">
                                        Дефекты не найдены
                                    </p>
                                )}
                            </ScrollArea>
                        )}
                    </div>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-3 border-t px-6 py-4">
                    <Button onClick={() => setBrowserOpen(true)}>Справочник</Button>
                    <div className="flex gap-3">
                        <Button variant="outline" onClick={close}>
                            Отмена
                        </Button>
                        <Button disabled={!canApply} onClick={() => apply(choices)}>
                            Сохранить
                        </Button>
                    </div>
                </div>
            </DialogContent>
            {browserOpen && (
                <DefectBrowser
                    items={catalog.items}
                    selectedId={choices.length ? choices[0]?.catalogItemId : selectedId}
                    close={() => setBrowserOpen(false)}
                />
            )}
        </Dialog>
    )
}
