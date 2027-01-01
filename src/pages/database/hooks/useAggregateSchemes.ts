import {useEffect} from 'react'
import {useSearchParams} from 'react-router'

import {schemeTextRect} from '@/entities/aggregate'
import {useSchemeSelection} from '@/shared/lib/scheme-selection'
import {createUuid} from '@/shared/lib/uuid'

import {
    schemeModes,
    type AggregateSchemesProps,
    type SchemeKind,
    type SchemeMode,
} from '../model/schemes'
import {
    patchSchemeText,
    schemeElements,
    schemePlacementPatch,
    selectSchemeElementParams,
    sortedSchemeElements,
    withSchemeTexts,
    withNoteChange,
    withFulcrumSchemePlacement,
    withoutSchemeMarkup,
} from '../utils/aggregate-schemes'
import type {DraftItem} from '../utils/utils'

/** Связывает выбор схемы через URL и изменения пометок в общем черновике. */
export function useAggregateSchemes({unit, onChange, onImageChange}: AggregateSchemesProps) {
    const [params, setParams] = useSearchParams()
    const selectedScheme = useSchemeSelection((state) => state.kind)
    const selectScheme = useSchemeSelection((state) => state.select)
    const schemeParam = params.get('dbScheme')
    const scheme: SchemeKind =
        schemeParam === 'cinematic' || schemeParam === 'functional'
            ? schemeParam
            : (selectedScheme ?? 'functional')
    useEffect(() => {
        if (schemeParam && selectedScheme !== scheme) selectScheme(scheme)
    }, [schemeParam, scheme, selectedScheme, selectScheme])
    const mode = schemeModes.find((row) => row.id === params.get('dbSchemeType'))?.id ?? 'shaft'
    const selected = params.get(`dbSchemeElement_${mode}`) ?? params.get('dbSchemeElement')
    const update = (key: string, value: string, clearSelection = false) => {
        if (key === 'dbScheme' && (value === 'functional' || value === 'cinematic'))
            selectScheme(value)
        setParams((current) => {
            const nextMode =
                key === 'dbSchemeType' ? schemeModes.find((row) => row.id === value)?.id : undefined
            const candidates = nextMode ? sortedSchemeElements(unit, nextMode) : []
            const first = candidates.find((item) => !schemeTextRect(item, scheme)) ?? candidates[0]
            const next =
                first && nextMode
                    ? selectSchemeElementParams(current, unit, nextMode, first)
                    : new URLSearchParams(current)
            next.set(key, value)
            if (clearSelection) next.delete('dbSchemeElement')
            if (nextMode && !first) next.delete(`dbSchemeElement_${nextMode}`)
            return next
        })
    }
    const rows = sortedSchemeElements(unit, mode)
    const texts = schemeElements(unit, 'text')
    const selectedText = mode === 'text' ? rows.find((row) => row.id === selected) : undefined
    const selectedItem = rows.find((row) => row.id === selected)
    const changeTexts = (next: DraftItem[]) => onChange?.(withSchemeTexts(unit, next))
    const patchText = (patch: Record<string, unknown>) => {
        if (selectedText) changeTexts(patchSchemeText(rows, selectedText.id, patch))
    }
    const selectElement = (item: DraftItem) =>
        setParams((current) => selectSchemeElementParams(current, unit, mode, item))
    const selectArea = (type: SchemeMode, item: DraftItem) =>
        setParams((current) => {
            const next = selectSchemeElementParams(current, unit, type, item)
            next.set('dbSchemeType', type)
            return next
        })
    const selectText = (id: string) =>
        setParams((current) => {
            const next = new URLSearchParams(current)
            next.set('dbSchemeType', 'text')
            next.set('dbSchemeElement_text', id)
            return next
        })
    const removeText = (id: string) => {
        changeTexts(rows.filter((row) => row.id !== id))
        if (selected === id) update('dbSchemeElement_text', '')
    }
    const addText = (placement = '(35%, 40%)(65%, 52%)') => {
        const id = createUuid()
        changeTexts([
            ...rows,
            {
                id,
                text: '',
                fontSize: 14,
                color: '#1f2937',
                placement: {[scheme]: placement},
            },
        ])
        update('dbSchemeElement_text', id)
    }
    const changeText = (id: string, text: string) => changeTexts(patchSchemeText(texts, id, {text}))
    const changePlacement = (key: SchemeKind, id: string, placement: string | null) => {
        const item = rows.find((row) => row.id === id)
        if (!item) return
        const patch =
            mode === 'text'
                ? schemePlacementPatch(item, key, placement)
                : {
                      placement: {
                          functional: '',
                          cinematic: '',
                          ...(item.placement &&
                          typeof item.placement === 'object' &&
                          !Array.isArray(item.placement)
                              ? item.placement
                              : {}),
                          [key]: placement ?? '',
                      },
                  }
        if (mode === 'text') changeTexts(patchSchemeText(texts, id, patch))
        else {
            const collection = {
                shaft: 'shafts',
                fulcrum: 'fulcrums',
                transmission: 'transmissions',
                supplement: 'supplements',
            }[mode] as 'shafts' | 'fulcrums' | 'transmissions' | 'supplements'
            const source = unit[collection]
            if (Array.isArray(source)) {
                const next = {
                    ...unit,
                    [collection]: source.map((row) =>
                        row && typeof row === 'object' && 'id' in row && row.id === id
                            ? {...row, ...patch}
                            : row,
                    ),
                }
                onChange?.(
                    mode === 'fulcrum'
                        ? withFulcrumSchemePlacement(next, id, patch.placement as object)
                        : next,
                )
            }
        }
    }
    const changeNoteOffset = (id: string, key: SchemeKind, offset: {dx: number; dy: number}) => {
        const item = schemeElements(unit, 'fulcrum').find((row) => row.id === id)
        if (item) onChange?.(withNoteChange(unit, item, key, offset))
    }
    const changeImage = (key: SchemeKind, value: string) => {
        if (!value) onChange?.(withoutSchemeMarkup(unit, key))
        onImageChange?.(key, value)
    }
    return {
        scheme,
        mode,
        selected,
        rows,
        texts,
        selectedText,
        selectedItem,
        unit,
        selectArea,
        update,
        selectElement,
        selectText,
        removeText,
        addText,
        changeText,
        changePlacement,
        changeNoteOffset,
        changeImage,
        patchText,
    }
}
