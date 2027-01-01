import {ChevronDown, Info, Search} from 'lucide-react'
import {useState} from 'react'
import {ru} from 'react-day-picker/locale'

import {Button} from '@/shared/ui/button'
import {Calendar} from '@/shared/ui/calendar'
import {Checkbox} from '@/shared/ui/checkbox'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'
import {SelectField} from '@/shared/ui/select-field'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

const sources = [
    {value: 'device', label: 'Прибор'},
    {value: 'files', label: 'Файл'},
]

const channels = [{value: 'three-component', label: '3 комп. датчик'}]

const options = [
    {id: 'with-route', label: 'Приём с маршрутом', checked: false, disabled: true},
    {id: 'auto-unpack', label: 'Автораспаковка', checked: true, disabled: false},
    {id: 'save-file', label: 'Сохранить в файле', checked: true, disabled: false},
    {id: 'interactive', label: 'Интерактивность', checked: true, disabled: false},
    {id: 'step-unpack', label: 'Пошаговая распаковка', checked: false, disabled: true},
]

export function ReceptionPreview({
    source,
    onSourceChange,
    readonlySnapshot,
}: {
    source: string
    onSourceChange: (value: string) => void
    readonlySnapshot: boolean
}) {
    const [date, setDate] = useState(() => new Date(2025, 6, 25))
    const [dateOpen, setDateOpen] = useState(false)

    return (
        <div className="bg-surface min-h-96 flex-1 rounded p-4">
            <div className="text-ink w-full max-w-[680px]">
                <div className="mb-4 flex items-center gap-2 text-lg">
                    <span>Дата</span>
                    <Popover open={dateOpen} onOpenChange={setDateOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                variant="link"
                                size="sm"
                                className="text-icon-action px-0 text-lg"
                                aria-label={`Дата: ${date.toLocaleDateString('ru-RU')}`}
                            >
                                {date.toLocaleDateString('ru-RU')}
                                <ChevronDown aria-hidden="true" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-auto p-0">
                            <Calendar
                                locale={ru}
                                mode="single"
                                defaultMonth={date}
                                selected={date}
                                onSelect={(value) => {
                                    if (value) setDate(value)
                                    setDateOpen(false)
                                }}
                            />
                        </PopoverContent>
                    </Popover>
                </div>
                <div className="grid grid-cols-[minmax(5rem,1fr)_minmax(0,16rem)] items-center gap-x-2 gap-y-1 text-sm">
                    <label htmlFor="preview-source">Данные</label>
                    <SelectField
                        id="preview-source"
                        className="w-full"
                        value={source}
                        onValueChange={onSourceChange}
                        options={sources}
                        size="sm"
                    />
                    <div className="flex items-center justify-between gap-2">
                        <label htmlFor="preview-channels">Каналы</label>
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        className="text-icon-action"
                                        aria-label="Чувствительность датчиков по каналам"
                                    >
                                        <Info aria-hidden="true" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent className="bg-surface text-ink border-stroke max-w-44 border">
                                    Чувствительность датчиков по каналам
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>
                    <SelectField
                        id="preview-channels"
                        className="w-full"
                        value="three-component"
                        onValueChange={() => {}}
                        options={channels}
                        size="sm"
                    />
                    <span className="col-start-2">мВ/g</span>
                </div>
                <div className="my-4 flex flex-col gap-2">
                    {options.map(({id, label, checked, disabled}) => (
                        <label
                            key={id}
                            className="has-disabled:text-ink-disabled flex min-h-8 items-center gap-2 text-sm"
                        >
                            <Checkbox
                                defaultChecked={readonlySnapshot ? false : checked}
                                disabled={disabled || readonlySnapshot}
                            />
                            {label}
                        </label>
                    ))}
                </div>
                <div className="flex min-w-0 items-center gap-2">
                    <Button
                        aria-label="Выбрать папку"
                        title="Выбор папки пока не подключён"
                        variant="outline"
                        size="icon-sm"
                        disabled
                    >
                        <Search aria-hidden="true" />
                    </Button>
                    <span className="text-ink-muted min-w-0 truncate text-sm">C:\Downloads\</span>
                </div>
            </div>
        </div>
    )
}
