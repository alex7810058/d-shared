import {DataState} from '@/shared/ui/data-state'

import {useAutomaticSelection} from '../hooks/useAutomaticSelection'
import {Action, Window} from './OrderControls'
import type {EditorProps} from './RepairSelection'

export function AutomaticSelection({
    uid,
    runId,
    busy,
    close,
    save,
    original,
}: EditorProps & {uid: number; runId: number}) {
    const {result, rows, minPrb, minStrength} = useAutomaticSelection(uid, runId)
    return (
        <Window
            title="Автоподбор работ"
            close={close}
            busy={busy}
            description={
                'По текущему справочнику. Вероятность от ' +
                (minPrb * 100).toLocaleString('ru-RU') +
                ' %, сила от ' +
                minStrength.toLocaleString('ru-RU') +
                '.'
            }
        >
            {result.isFetching ? (
                <DataState tone="loading" title="Подбор работ" />
            ) : result.isError ? (
                <DataState
                    tone="error"
                    title="Не удалось подобрать работы"
                    action={
                        <Action tip="Повторить" onClick={() => void result.refetch()}>
                            Повторить
                        </Action>
                    }
                />
            ) : !rows.length ? (
                <DataState title="Подходящих работ нет. Текущий список сохранится" />
            ) : (
                <div className="max-h-[45dvh] overflow-auto">
                    {rows.map((row, i) => (
                        <div className="flex gap-4 border-b py-3" key={i}>
                            <span>{row.code}</span>
                            <p className="wrap-anywhere whitespace-pre-line">{row.name}</p>
                        </div>
                    ))}
                </div>
            )}
            {!!original.length && !!rows.length && (
                <p>При подтверждении новый список заменит текущий, включая ручные изменения.</p>
            )}
            <div className="flex justify-end gap-2">
                <Action tip="Отмена" onClick={close} disabled={busy}>
                    Отмена
                </Action>
                <Action
                    tip="Применить автоподбор"
                    variant="default"
                    disabled={busy || result.isError || result.isFetching || !rows.length}
                    onClick={() => save(rows)}
                >
                    {original.length ? 'Заменить список' : 'Применить'}
                </Action>
            </div>
        </Window>
    )
}
