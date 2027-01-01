import {useCallback, useId, useLayoutEffect, useRef, useState} from 'react'
import {useWatch, type Control, type UseFormRegisterReturn} from 'react-hook-form'

import {splitParameterExpression} from '@/entities/catalog'
import {cn} from '@/shared/lib/utils'
import {Input} from '@/shared/ui/input'
import {Textarea} from '@/shared/ui/textarea'

import type {ParameterDraft} from '../model/diagnostic-parameter-draft'
import {DiagnosticParameterFormulaPicker} from './DiagnosticParameterFormulaPicker'

type Editor = HTMLInputElement | HTMLTextAreaElement

const attachedSymbols = new Set(['(', ')', '[', ']', ',', '.', '`'])
const formulaFont = 'px-2! py-1! font-mono text-sm! leading-5 [font-variant-ligatures:none]'
const tokenColors = {
    number: 'text-red-70',
    variable: 'text-blue-80',
    function: 'text-blue-90',
    operator: 'text-ink',
    plain: 'text-ink',
}

export function DiagnosticParameterExpressionControl({
    input,
    control,
    label,
    id,
    error,
    errorId: providedErrorId,
    describedBy,
    compact,
    formula = true,
    disabled,
}: {
    input: UseFormRegisterReturn<keyof ParameterDraft>
    control: Control<ParameterDraft>
    label: string
    id?: string
    error?: string
    errorId?: string
    describedBy?: string
    compact?: boolean
    formula?: boolean
    disabled?: boolean
}) {
    const generatedErrorId = useId()
    const errorId = providedErrorId ?? generatedErrorId
    const editor = useRef<Editor | null>(null)
    const mirror = useRef<HTMLDivElement>(null)
    const [composing, setComposing] = useState(false)
    const value = useWatch({control, name: input.name, disabled: !formula})
    const expression = typeof value === 'string' ? value : ''
    const syncMirror = useCallback(() => {
        const field = editor.current
        const preview = mirror.current
        if (!field || !preview) return
        preview.style.width = field.clientWidth + 'px'
        preview.style.height = field.clientHeight + 'px'
        preview.scrollTop = field.scrollTop
        preview.scrollLeft = field.scrollLeft
    }, [])

    useLayoutEffect(() => {
        syncMirror()
    }, [expression, syncMirror])
    useLayoutEffect(() => {
        if (!formula || !editor.current || typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(syncMirror)
        observer.observe(editor.current)
        return () => observer.disconnect()
    }, [formula, syncMirror])

    function insert(symbol: string, argumentsCount?: 1 | 2) {
        const field = editor.current
        if (!field || field.disabled) return
        const start = field.selectionStart ?? field.value.length
        const end = field.selectionEnd ?? start
        const selected = field.value.slice(start, end)
        const previous = field.value[start - 1]
        const prefix =
            previous &&
            previous !== '[' &&
            previous !== '.' &&
            !/\s/u.test(previous) &&
            !attachedSymbols.has(symbol)
                ? ' '
                : ''
        let replacement = symbol
        let caret = start + symbol.length
        if (argumentsCount) {
            const rest = argumentsCount === 2 ? ', ' : ''
            replacement = `${symbol}(${selected}${rest})`
            caret = selected
                ? start + replacement.length - (argumentsCount === 2 ? 1 : 0)
                : start + symbol.length + 1
        }
        field.focus()
        field.setSelectionRange(start, end)
        // Команда сохраняет историю отмены браузера и вызывает обычный обработчик onChange.
        if (!field.ownerDocument.execCommand?.('insertText', false, prefix + replacement)) {
            field.setRangeText(prefix + replacement, start, end)
            void input.onChange({target: field, type: 'change'})
        }
        field.setSelectionRange(caret + prefix.length, caret + prefix.length)
        syncMirror()
    }

    const attributes = {
        ...input,
        ref: (field: Editor | null) => {
            editor.current = field
            input.ref(field)
        },
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? [describedBy, errorId].filter(Boolean).join(' ') : describedBy,
        onScroll: syncMirror,
        onCompositionStart: () => setComposing(true),
        onCompositionEnd: () => setComposing(false),
    }
    const formulaStyle = formula && [
        formulaFont,
        'caret-ink',
        !composing &&
            'text-transparent! selection:bg-blue-20 selection:text-transparent! forced-colors:text-[CanvasText]!',
    ]
    return (
        <div className="min-w-0">
            <div className="flex min-w-0 items-start gap-1">
                <div className={cn('relative min-w-0', compact ? 'w-28' : 'flex-1')}>
                    {compact ? (
                        <Input
                            className={cn(
                                'catalog-field aria-invalid:border-destructive! h-8',
                                formulaStyle,
                            )}
                            aria-label={label}
                            placeholder="Центр"
                            disabled={disabled}
                            autoComplete="off"
                            spellCheck={false}
                            {...attributes}
                        />
                    ) : (
                        <Textarea
                            className={cn(
                                'catalog-field aria-invalid:border-destructive! min-h-25 resize-y md:text-base',
                                formulaStyle,
                            )}
                            disabled={disabled}
                            spellCheck={formula ? false : undefined}
                            {...attributes}
                        />
                    )}
                    {formula && (
                        <div
                            ref={mirror}
                            aria-hidden="true"
                            className={cn(
                                'pointer-events-none absolute top-px left-px overflow-hidden forced-colors:hidden',
                                formulaFont,
                                compact ? 'whitespace-pre' : 'wrap-break-word whitespace-pre-wrap',
                                disabled && 'opacity-50',
                                composing && 'invisible',
                            )}
                        >
                            {splitParameterExpression(expression).map(({symbol, kind, index}) => (
                                <span
                                    key={index}
                                    data-formula-token={kind}
                                    className={tokenColors[kind]}
                                >
                                    {symbol}
                                </span>
                            ))}
                            {expression.endsWith('\n') && '\u200b'}
                        </div>
                    )}
                </div>
                {formula && (
                    <DiagnosticParameterFormulaPicker
                        label={label}
                        disabled={disabled}
                        isEditor={(target) => target === editor.current}
                        insert={insert}
                    />
                )}
            </div>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="text-destructive mt-1 text-sm wrap-anywhere"
                >
                    {error}
                </p>
            )}
        </div>
    )
}
