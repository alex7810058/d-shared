import {ru} from 'date-fns/locale'
import {ChevronLeft, ChevronRight} from 'lucide-react'
import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Calendar} from '@/shared/ui/calendar'

const monthFormat = new Intl.DateTimeFormat('ru-RU', {month: 'long', year: 'numeric'})

export function ForecastDateCalendar({
    date,
    firstAvailableDate,
    onSelect,
}: {
    date: Date
    firstAvailableDate: Date
    onSelect: (date: Date) => void
}) {
    const [month, setMonth] = useState(date)
    const monthLabel = monthFormat.format(month).replace(/ г\.$/, '')

    return (
        <section
            aria-labelledby="forecast-calendar-heading"
            className="border-gray-10 w-full max-w-84.75 rounded border bg-white px-2 pb-2 shadow-sm"
        >
            <h2 id="forecast-calendar-heading" className="py-2 text-xl leading-7 font-medium">
                Дата для прогноза
            </h2>
            <div className="flex min-h-9 flex-wrap items-center justify-between gap-1">
                <div className="flex items-center">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="@min-[85rem]:size-8"
                        aria-label="Предыдущий месяц"
                        onClick={() =>
                            setMonth(new Date(month.getFullYear(), month.getMonth() - 1))
                        }
                    >
                        <ChevronLeft />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="@min-[85rem]:size-8"
                        aria-label="Следующий месяц"
                        onClick={() =>
                            setMonth(new Date(month.getFullYear(), month.getMonth() + 1))
                        }
                    >
                        <ChevronRight />
                    </Button>
                </div>
                <span className="text-sm font-medium whitespace-nowrap first-letter:uppercase @min-[85rem]:text-xl">
                    {monthLabel}
                </span>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-blue-80 text-blue-80 hover:bg-blue-10 rounded px-2 font-normal"
                    onClick={() => {
                        onSelect(firstAvailableDate)
                        setMonth(firstAvailableDate)
                    }}
                >
                    Завтра
                </Button>
            </div>
            <Calendar
                locale={ru}
                showOutsideDays={false}
                hideNavigation
                month={month}
                onMonthChange={setMonth}
                mode="single"
                required
                disabled={{before: firstAvailableDate}}
                selected={date}
                onSelect={onSelect}
                className="mt-4 w-full p-0 [--cell-size:1.75rem]"
                classNames={{
                    month_caption: 'sr-only',
                    month: 'w-full',
                    weekdays: 'grid grid-cols-7',
                    weekday: 'text-gray-70 py-2 text-center text-sm',
                    week: 'grid grid-cols-7',
                    day: 'flex h-10 items-center justify-center [&>button]:size-8 [&>button]:rounded [&>button]:data-[selected-single=true]:bg-blue-80',
                    today: 'text-blue-80 font-medium',
                }}
                formatters={{
                    formatWeekdayName: (day) => {
                        const name = day.toLocaleDateString('ru-RU', {weekday: 'short'})
                        return name.charAt(0).toUpperCase() + name.slice(1)
                    },
                }}
            />
        </section>
    )
}
