import {zodResolver} from '@hookform/resolvers/zod'
import {useEffect, useLayoutEffect, useRef} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {nestedFormSchemas, type NestedForm, type NestedKind} from '../model/nested-form'
import {changeSupplementType, motorKind} from '../utils/supplement'

type Item = NestedForm['item']
export type NestedFormOptions = {
    kind: NestedKind
    item: Item
    blockType: string
    setNestedOpen: (open: boolean) => void
    apply: (item: Item) => void
}

function warnAnchor(blockType: string) {
    if (!['async', 'sync', 'dc'].includes(motorKind(blockType)))
        toast.warning(
            'Установите один из типов двигателя типом блока, иначе параметры якоря при расчётах использованы не будут.',
        )
}

/** Ведёт карточку довеска или подшипника и передаёт в черновик проверенные значения. */
export function useNestedForm({kind, item, blockType, setNestedOpen, apply}: NestedFormOptions) {
    useLayoutEffect(() => {
        setNestedOpen(true)
        return () => setNestedOpen(false)
    }, [setNestedOpen])
    const anchor = kind === 'supplements' && item.type === 'anchor'
    const form = useForm<NestedForm>({
        resolver: zodResolver(nestedFormSchemas[kind]),
        defaultValues: {item: anchor ? {...item, kind: motorKind(blockType)} : item},
    })
    const warned = useRef(false)
    useEffect(() => {
        if (anchor && !warned.current) {
            warned.current = true
            warnAnchor(blockType)
        }
    }, [anchor, blockType])
    const current = useWatch({control: form.control, name: 'item'})
    const change = (key: string, value: unknown) => {
        const previous = form.getValues('item')
        form.clearErrors('item')
        if (kind === 'supplements' && key === 'type' && typeof value === 'string') {
            if (value === 'anchor') warnAnchor(blockType)
            form.setValue('item', changeSupplementType(previous, value, blockType))
            return
        }
        form.setValue('item', key === '__catalog__' ? (value as Item) : {...previous, [key]: value})
    }
    const submit = form.handleSubmit(
        ({item}) => apply({...item, isNew: false}),
        ({item}) => {
            if (kind === 'supplements' && typeof item?.message === 'string')
                toast.warning(item.message)
        },
    )
    const message = form.formState.errors.item?.message
    return {current, change, submit, error: typeof message === 'string' ? message : undefined}
}
