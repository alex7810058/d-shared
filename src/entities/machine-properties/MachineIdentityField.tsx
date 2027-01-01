import {useId, useState} from 'react'
import {useController, useFormContext} from 'react-hook-form'

import {Command, CommandInput, CommandItem, CommandList} from '@/shared/ui/command'
import {Input} from '@/shared/ui/input'

import type {MachineValues} from './model'
import {displayMachineId} from './utils'

/** Свободный ввод с выбором существующего значения из своей базы. */
export function MachineIdentityField({
    name,
    label,
    options,
    duplicate,
}: {
    name: 'name' | 'unitid'
    label: string
    options: string[]
    duplicate?: string
}) {
    const {control, setValue} = useFormContext<MachineValues>()
    const {
        field,
        fieldState: {error},
    } = useController({control, name})
    const [open, setOpen] = useState(false)
    const id = useId()
    const search = field.value.trim().toLocaleLowerCase('ru')
    const matches = open ? options.filter((v) => v.toLocaleLowerCase('ru').includes(search)) : []
    const warning =
        duplicate && search && options.some((v) => v.trim().toLocaleLowerCase('ru') === search)
            ? duplicate
            : undefined
    function change(value: string) {
        field.onChange(name === 'unitid' ? displayMachineId(value) : value)
        if (name === 'name') setValue('isVertical', value.includes('(В)'))
    }
    const input = {
        autoComplete: 'off',
        'aria-invalid': !!error,
        'aria-describedby': error || warning ? id + '-message' : undefined,
    }
    return (
        <div className="grid items-center gap-2 sm:grid-cols-2 sm:gap-x-4">
            <label htmlFor={id}>{label}</label>
            {options.length ? (
                <Command
                    label={label}
                    shouldFilter={false}
                    className="border-input focus-within:ring-ring relative overflow-visible border focus-within:ring-1 [&_[data-slot=command-input-wrapper]]:border-0 [&_svg]:hidden"
                >
                    <CommandInput
                        {...input}
                        id={id}
                        ref={(node) => field.ref(node)}
                        name={field.name}
                        value={field.value}
                        aria-label={label}
                        data-machine-suggestions={matches.length ? 'open' : undefined}
                        onFocus={() => setOpen(true)}
                        onClick={() => setOpen(true)}
                        onBlur={() => {
                            setOpen(false)
                            field.onBlur()
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape' && matches.length) {
                                event.stopPropagation()
                                setOpen(false)
                            }
                            if (!matches.length && event.key === 'Enter') event.stopPropagation()
                        }}
                        onValueChange={(value) => {
                            change(value)
                            setOpen(true)
                        }}
                    />
                    {matches.length > 0 && (
                        <CommandList
                            onMouseDown={(event) => event.preventDefault()}
                            className="bg-popover absolute inset-x-0 top-full z-10 mt-1 max-h-36 rounded-md border shadow-md"
                        >
                            {matches.map((value) => (
                                <CommandItem
                                    key={value}
                                    value={value}
                                    className="hover:bg-accent-10 data-[selected=true]:bg-blue-20 cursor-pointer truncate"
                                    onSelect={() => {
                                        change(value)
                                        setOpen(false)
                                    }}
                                >
                                    {value}
                                </CommandItem>
                            ))}
                        </CommandList>
                    )}
                </Command>
            ) : (
                <Input
                    {...field}
                    {...input}
                    id={id}
                    onChange={(event) => change(event.target.value)}
                />
            )}
            {(error || warning) && (
                <span
                    className="text-sm sm:col-start-2"
                    role={error ? 'alert' : 'status'}
                    id={id + '-message'}
                >
                    {error?.message ?? warning}
                </span>
            )}
        </div>
    )
}
