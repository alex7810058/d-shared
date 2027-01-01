import {Search, X} from 'lucide-react'
import {useRef} from 'react'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'

/** Показывает поле поиска с иконкой для вкладок справочников. */
export function CatalogSearchInput({
    label,
    value,
    onChange,
    placeholder = 'Поиск',
    clearable = false,
}: {
    label: string
    value: string
    onChange: (value: string) => void
    placeholder?: string
    clearable?: boolean
}) {
    const input = useRef<HTMLInputElement>(null)
    return (
        <div className="relative">
            <Input
                aria-label={label}
                ref={input}
                placeholder={placeholder}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="border-gray-40 h-11 rounded-[8px] bg-white py-2.5 pr-10 pl-4 placeholder:text-black"
            />
            {clearable && value ? (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Очистить поиск"
                    title="Очистить поиск"
                    className="text-gray-70 absolute top-1/2 right-1 -translate-y-1/2"
                    onClick={() => {
                        onChange('')
                        input.current?.focus()
                    }}
                >
                    <X aria-hidden="true" />
                </Button>
            ) : (
                <Search
                    aria-hidden="true"
                    className="text-gray-70 pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2"
                />
            )}
        </div>
    )
}
