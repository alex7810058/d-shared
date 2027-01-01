import {Controller} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import type {EditorForm, Std500Direction, Std500Mode} from '../../../model/editor-mutation'
import type {EditorCapabilities} from '../../../model/types'
import type {RouteItem} from '../../../model/types'
import {FulcrumSelector} from '../../../ui/FulcrumSelector'
import {RouteFunctionNameFields} from '../../../ui/RouteFunctionNameFields'
import {
    directionLabel,
    functionLabel,
    inputKindLabel,
    std500Identifier,
    std500ModeLabel,
    unwrap,
} from '../../../utils/utils'
import {useStd500Form} from '../hooks/useStd500Form'
import {std500AnalyzerPointName, std500FunctionComment} from '../utils/editor-forms'

const titles = {
    'add-fulcrum-standard': 'Добавить маршрут опоры',
    'add-direction-standard': 'Добавить маршрут направления',
    'add-function': 'Добавить функцию измерения',
    'edit-function': 'Параметры функции СТД-500',
}

const parameterRow = 'grid min-w-0 items-center gap-x-4 gap-y-1 @md:grid-cols-[2fr_3fr]'

export function Std500EditorForm({
    initial,
    item,
    disabled,
    busy,
    capabilities,
    fulcrums = [],
    fulcrumsMessage = '',
    setDirty,
    submit,
    cancel,
    edit,
    editName,
}: {
    initial: EditorForm
    item?: RouteItem
    disabled: boolean
    busy: boolean
    capabilities: EditorCapabilities | undefined
    fulcrums?: number[]
    fulcrumsMessage?: string
    setDirty: (dirty: boolean) => void
    submit: (form: EditorForm) => Promise<void>
    cancel: () => void
    edit: (mode: Std500Mode) => void
    editName: (name: string) => void
}) {
    const {register, control, handleSubmit, formState, mode} = useStd500Form(initial, setDirty)
    const addingFulcrum = initial.action === 'add-fulcrum-standard'
    const addingFunction = initial.action === 'add-function'
    const editing = initial.action === 'edit-function'
    const body =
        editing && item
            ? (unwrap(item.measurementConfig)?.body ?? item.measurementConfig)
            : undefined
    const modeField = (
        <Controller
            name="mode"
            control={control}
            render={({field}) => (
                <SelectField
                    id="std500-mode"
                    aria-label="Режим измерения"
                    className="w-full min-w-0 text-sm"
                    value={field.value}
                    onValueChange={(value) => {
                        const mode = value as Std500Mode
                        field.onChange(mode)
                        if (editing) edit(mode)
                    }}
                    disabled={disabled || busy}
                    options={(capabilities?.modes ?? []).map((value) => ({
                        value,
                        label: value === 'Ordinary' ? 'НЧ' : std500ModeLabel(value),
                    }))}
                />
            )}
        />
    )
    return (
        <form
            noValidate
            aria-label={editing ? 'Параметры функции СТД-500' : titles[initial.action]}
            onSubmit={editing ? (event) => event.preventDefault() : handleSubmit(submit)}
            className="@container max-w-180 p-5"
        >
            {editing && item && (
                <p className="text-ink-muted mb-2 text-xs">
                    Опора {initial.fulcrumNo} / {directionLabel(initial.direction)} / Функция
                    измерения
                </p>
            )}
            <h2 className="mb-4 text-lg font-semibold">
                {editing && item ? functionLabel(item) : titles[initial.action]}
            </h2>
            <fieldset disabled={disabled || busy} className="grid min-w-0 gap-2 text-sm">
                {addingFulcrum && (
                    <Controller
                        name="fulcrumNo"
                        control={control}
                        rules={{
                            validate: (value) =>
                                (Number.isInteger(value) && value >= 1 && value <= 32767) ||
                                'Укажите целый номер опоры от 1 до 32767',
                        }}
                        render={({field, fieldState}) => (
                            <div className={parameterRow}>
                                <label htmlFor="std500-fulcrum">Номер опоры</label>
                                <FulcrumSelector
                                    id="std500-fulcrum"
                                    value={field.value}
                                    fulcrums={fulcrums}
                                    adding
                                    disabled={disabled || busy}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                    invalid={fieldState.invalid}
                                    defaultSource="number"
                                    max={32767}
                                />
                            </div>
                        )}
                    />
                )}
                {addingFulcrum && fulcrumsMessage && (
                    <output className="text-ink-muted text-sm">{fulcrumsMessage}</output>
                )}
                {!editing && !addingFulcrum && (
                    <label htmlFor="std500-fulcrum" className={parameterRow}>
                        Номер опоры
                        <Input
                            id="std500-fulcrum"
                            className="text-sm"
                            type="number"
                            min={1}
                            max={32767}
                            step={1}
                            readOnly={!addingFulcrum}
                            aria-invalid={!!formState.errors.fulcrumNo}
                            {...register('fulcrumNo', {
                                valueAsNumber: true,
                                validate: (value) =>
                                    (Number.isInteger(value) && value >= 1 && value <= 32767) ||
                                    'Укажите целый номер опоры от 1 до 32767',
                            })}
                        />
                    </label>
                )}
                {formState.errors.fulcrumNo && (
                    <p role="alert" className="text-critical-text text-sm">
                        {formState.errors.fulcrumNo.message}
                    </p>
                )}
                {!editing && !addingFulcrum && (
                    <Controller
                        name="direction"
                        control={control}
                        render={({field}) => (
                            <label htmlFor="std500-direction" className={parameterRow}>
                                Направление
                                <SelectField
                                    id="std500-direction"
                                    aria-label="Направление"
                                    className="w-full min-w-0 text-sm"
                                    value={field.value}
                                    onValueChange={(value) =>
                                        field.onChange(value as Std500Direction)
                                    }
                                    disabled={disabled || busy || initial.action === 'add-function'}
                                    options={(capabilities?.directions ?? []).map((value) => ({
                                        value,
                                        label: directionLabel(value),
                                    }))}
                                />
                            </label>
                        )}
                    />
                )}
                {(editing || addingFunction) && (
                    <Controller
                        name="displayName"
                        control={control}
                        render={({field}) => (
                            <RouteFunctionNameFields
                                rowClassName={parameterRow}
                                analyzerClassName="bg-gray-5 text-sm"
                                analyzerName={std500AnalyzerPointName(mode)}
                                routeName={{
                                    className: 'text-sm',
                                    value:
                                        field.value ??
                                        std500Identifier(
                                            mode,
                                            body?.upperFreq ?? 1000,
                                            body?.filterFreq ?? 12.5,
                                        ),
                                    onBlur: field.onBlur,
                                    onChange: (event) => {
                                        const name = event.target.value
                                        field.onChange(name)
                                        if (editing) editName(name)
                                    },
                                }}
                            />
                        )}
                    />
                )}
                {editing && body && (
                    <>
                        <label htmlFor="std500-type" className={parameterRow}>
                            Тип данных
                            <SelectField
                                id="std500-type"
                                aria-label="Тип данных"
                                value={inputKindLabel(body.inputKind)}
                                onValueChange={() => {}}
                                disabled
                                options={[
                                    {
                                        value: inputKindLabel(body.inputKind),
                                        label: inputKindLabel(body.inputKind),
                                    },
                                ]}
                            />
                        </label>
                        <label htmlFor="std500-mode" className={parameterRow}>
                            Режим снятия
                            {modeField}
                        </label>
                    </>
                )}
                {addingFunction && (
                    <div className={parameterRow}>
                        <label htmlFor="std500-mode">Режим измерения</label>
                        {modeField}
                    </div>
                )}
                {(editing || addingFunction) && (
                    <label htmlFor="std500-function-comment" className={parameterRow}>
                        Комментарий
                        <Input
                            id="std500-function-comment"
                            readOnly
                            className="bg-gray-5 text-sm"
                            value={body ? std500FunctionComment(body) : ''}
                        />
                    </label>
                )}
                {!editing && (
                    <div className="flex gap-2">
                        <Button type="submit" size="sm">
                            {busy ? 'Добавление…' : 'Добавить'}
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={cancel}>
                            Отмена
                        </Button>
                    </div>
                )}
            </fieldset>
        </form>
    )
}
