import {ru} from 'date-fns/locale'
import {CalendarDays} from 'lucide-react'
import {useState, type ComponentProps} from 'react'
import type {DateRange} from 'react-day-picker'

import {Button} from './button'
import {Calendar} from './calendar'
import {Popover, PopoverContent, PopoverTrigger} from './popover'

type Props = Pick<
    ComponentProps<typeof PopoverContent>,
    'onCloseAutoFocus' | 'onPointerDownOutside'
> & {
    value: DateRange | undefined
    onChange: (range: DateRange | undefined) => void
    futureYears?: number
    required?: boolean
}

/** Выбор периода по двум календарным датам, включая однодневный интервал. */
export function DateRangePicker({
    value,
    onChange,
    futureYears = 0,
    required = false,
    onCloseAutoFocus,
    onPointerDownOutside,
}: Props) {
    const [calendarYear] = useState(() => new Date().getFullYear())
    return (
        <div className="grid gap-1">
            <span className="text-sm">Период</span>
            <Popover>
                <PopoverTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        aria-label="Период"
                        className="h-(--field-height) w-64 justify-between font-normal"
                    >
                        {value?.from ? value.from.toLocaleDateString('ru-RU') : 'Начало'}
                        {' — '}
                        {value?.to ? value.to.toLocaleDateString('ru-RU') : 'Конец'}
                        <CalendarDays />
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    className="w-auto p-0 select-none"
                    align="start"
                    onCloseAutoFocus={onCloseAutoFocus}
                    onPointerDownOutside={onPointerDownOutside}
                >
                    <Calendar
                        locale={ru}
                        captionLayout="dropdown"
                        startMonth={new Date(calendarYear - 100, 0)}
                        endMonth={new Date(calendarYear + futureYears, 11)}
                        labels={{
                            labelMonthDropdown: () => 'Месяц',
                            labelYearDropdown: () => 'Год',
                            labelPrevious: () => 'Предыдущий месяц',
                            labelNext: () => 'Следующий месяц',
                        }}
                        defaultMonth={value?.from}
                        mode="range"
                        resetOnSelect
                        selected={value}
                        onSelect={onChange}
                        required={required}
                    />
                </PopoverContent>
            </Popover>
        </div>
    )
}
