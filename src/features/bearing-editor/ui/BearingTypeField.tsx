import {Check, Plus, X} from 'lucide-react'
import {useCallback, useRef, useState} from 'react'
import {toast} from 'sonner'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import {hasBearingTypeName} from '../model/mappers'

type Props = {
    options: {value: string; label: string}[]
    value: string
    onChange: (value: string) => void
    onCreate: (name: string) => Promise<number>
    disabled: boolean
    pending: boolean
}

export function BearingTypeField({options, value, onChange, onCreate, disabled, pending}: Props) {
    const [draft, setDraft] = useState<string | null>(null)
    const saving = useRef(false)
    const focusInput = useCallback((input: HTMLInputElement | null) => input?.focus(), [])

    async function save() {
        const name = draft?.trim()
        if (!name || pending || saving.current) return
        if (
            hasBearingTypeName(
                name,
                options.map(({label}) => label),
            )
        ) {
            toast.warning('У этой фирмы уже есть вид с таким названием')
            return
        }
        saving.current = true
        try {
            const id = await onCreate(name)
            onChange(String(id))
            setDraft(null)
        } catch {
            toast.error('Не удалось создать вид подшипника. Попробуйте ещё раз.')
        } finally {
            saving.current = false
        }
    }

    return (
        <div className="catalog-field-row">
            <span className="font-semibold">Вид</span>
            <div className="flex min-w-0 items-center gap-2">
                {draft === null ? (
                    <>
                        <SelectField
                            aria-label="Вид"
                            className="catalog-field h-8 min-w-0 flex-1"
                            disabled={disabled}
                            value={value}
                            onValueChange={onChange}
                            placeholder="Вид недоступен"
                            options={[{value: '', label: 'Не выбрано'}, ...options]}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Добавить новый вид"
                            title="Добавить новый вид"
                            disabled={disabled}
                            onClick={() => setDraft('')}
                        >
                            <Plus />
                        </Button>
                    </>
                ) : (
                    <>
                        <Input
                            ref={focusInput}
                            aria-label="Название вида"
                            placeholder="Введите название вида"
                            className="catalog-field h-8 min-w-0 flex-1"
                            value={draft}
                            disabled={pending}
                            onChange={(event) => setDraft(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault()
                                    void save()
                                } else if (event.key === 'Escape') {
                                    event.stopPropagation()
                                    setDraft(null)
                                }
                            }}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Сохранить вид"
                            title="Сохранить вид"
                            disabled={pending || !draft.trim()}
                            onClick={save}
                        >
                            <Check />
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Отменить создание вида"
                            title="Отменить создание вида"
                            disabled={pending}
                            onClick={() => setDraft(null)}
                        >
                            <X />
                        </Button>
                    </>
                )}
            </div>
        </div>
    )
}
