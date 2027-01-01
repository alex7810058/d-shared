import {useState} from 'react'
import {useFieldArray, useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import type {RouteTaskEntry, RouteTaskForm} from '../model/types'
import {getTaskRouteTypeName} from '../utils/utils'
import type {DataImportPageModel} from './useDataImport'

/** Хранит черновик общего задания независимо от выбора агрегата и вкладки. */
export function useRouteTask(
    model: DataImportPageModel,
    {limit, defaultName = ''}: {limit?: number; defaultName?: string} = {},
) {
    const form = useForm<RouteTaskForm>({defaultValues: {name: defaultName, entries: []}})
    const name = useWatch({control: form.control, name: 'name'})
    const {fields, append, remove} = useFieldArray({control: form.control, name: 'entries'})
    const watchedEntries = useWatch({control: form.control, name: 'entries'})
    const [editingId, setEditingId] = useState<string | null>(null)
    const [exchangeId, selectExchangeRoute] = useState('')
    const entries = fields.map((field, index) => {
        const entry = {...field, ...watchedEntries[index], id: field.id} as RouteTaskEntry & {
            id: string
        }
        return {
            ...entry,
            typeName:
                entry.kind === 'contour' ? 'КД' : getTaskRouteTypeName(entry, model.routeTypes),
        }
    })
    const editing = entries.find((entry) => entry.id === editingId && entry.uid === model.uid)
    const selection =
        entries.length === 1 ? entries[0] : entries.find((entry) => entry.id === exchangeId)
    const selected = selection?.kind === 'contour' ? undefined : selection
    const alreadyAdded = entries.some(
        (entry) => entry.uid === model.uid && entry.measureRouteId === model.route?.id,
    )
    const canAdd =
        model.uid !== null &&
        !!model.route &&
        !alreadyAdded &&
        (limit === undefined || fields.length < limit) &&
        !model.routesLoading &&
        !model.routesError

    function add() {
        if (!canAdd || !model.route || model.uid === null) return
        const route = model.route
        const current = form.getValues('entries')
        if (
            (limit !== undefined && current.length >= limit) ||
            current.some((entry) => entry.uid === model.uid && entry.measureRouteId === route.id)
        )
            return
        append(
            {
                uid: model.uid,
                measureRouteId: route.id,
                unitName: model.selectedName ?? `Агрегат №${model.uid}`,
                routeName: route.name,
                routeTypeId: route.routeTypeId,
                functionCount: route.functionCount,
                deviceLabels: route.deviceLabels,
            },
            {shouldFocus: false},
        )
    }

    function addContour(mode: 31 | 32, pointNo: number) {
        if (
            model.uid === null ||
            !Number.isInteger(pointNo) ||
            pointNo < 1 ||
            pointNo > 99 ||
            (mode === 32 && pointNo !== 1)
        )
            return
        if (
            form
                .getValues('entries')
                .some(
                    (entry) =>
                        entry.kind === 'contour' &&
                        entry.uid === model.uid &&
                        entry.mode === mode &&
                        entry.pointNo === pointNo,
                )
        )
            return
        append(
            {
                kind: 'contour',
                uid: model.uid,
                unitName: model.selectedName ?? `Агрегат №${model.uid}`,
                routeName: mode === 31 ? `КД опоры №${pointNo}` : 'КД основания',
                functionCount: mode === 31 ? 13 : 24,
                mode,
                pointNo,
            },
            {shouldFocus: false},
        )
    }

    function edit(index: number) {
        const entry = entries[index]
        if (!entry || entry.kind === 'contour') return
        setEditingId(entry.id)
        model.selectTaskRoute(entry.uid, entry.measureRouteId)
    }

    function changeRoute(value: string) {
        const route = model.routes.find((item) => String(item.id) === value)
        const index = entries.findIndex((entry) => entry.id === editing?.id)
        if (!editing || index < 0 || !route) {
            model.update('route', value)
            return
        }
        if (
            entries.some(
                (entry) =>
                    entry.id !== editing.id &&
                    entry.uid === editing.uid &&
                    entry.measureRouteId === route.id,
            )
        ) {
            toast.warning('Этот маршрут уже добавлен в задание.')
            return
        }
        form.setValue(`entries.${index}.measureRouteId`, route.id)
        form.setValue(`entries.${index}.routeName`, route.name)
        form.setValue(`entries.${index}.routeTypeId`, route.routeTypeId)
        form.setValue(`entries.${index}.functionCount`, route.functionCount)
        form.setValue(`entries.${index}.deviceLabels`, route.deviceLabels)
        model.update('route', value)
    }

    function getSnapshot(): RouteTaskForm {
        const {name, entries} = form.getValues()
        return {name, entries: entries.map((entry) => ({...entry}))}
    }

    function replaceFromFile(next: RouteTaskForm, expected: RouteTaskForm) {
        const current = form.getValues()
        if (
            current.name !== expected.name ||
            current.entries.length !== expected.entries.length ||
            JSON.stringify(current.entries) !== JSON.stringify(expected.entries)
        )
            return false
        form.reset(next, {keepDefaultValues: true})
        setEditingId(null)
        selectExchangeRoute('')
        return true
    }

    return {
        getSnapshot,
        replaceFromFile,
        nameField: form.register('name'),
        name,
        nameEdited: form.formState.dirtyFields.name === true,
        entries,
        selected,
        selectExchangeRoute,
        alreadyAdded,
        editingId: editing?.id,
        edit,
        changeRoute,
        canAdd,
        add,
        addContour,
        remove,
    }
}

export type RouteTaskModel = ReturnType<typeof useRouteTask>
