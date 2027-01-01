import {useRef} from 'react'

import {Button} from '@/shared/ui/button'

import {CheckResultsDialog} from './CheckResultsDialog'
import {configurationIssueText, uncheckedMessage} from './configuration-messages'
import {type ConfigurationIssue, useConfigurationCheck} from './useConfigurationCheck'

function Problem({issue}: {issue: ConfigurationIssue}) {
    return <li className="wrap-anywhere">{configurationIssueText(issue)}</li>
}

function checkedScope(
    result: NonNullable<ReturnType<typeof useConfigurationCheck>['result']>,
    masterShaftNo?: number | null,
) {
    if (result.draftChecked)
        return 'Проверена конфигурация из редактора на момент запуска проверки.'
    if (result.contractVersion === 1)
        return masterShaftNo === undefined
            ? 'Проверена сохранённая конфигурация эталона.'
            : 'Проверен состав эталона с выбранным задающим валом.'
    return 'Проверена сохранённая конфигурация. Изменения формы не учтены.'
}

export function ConfigurationCheck({
    id,
    draft,
    masterShaftNo,
    standardRevision,
    blockId,
    properties,
}: {
    id: number
    draft?: () => Promise<Record<string, unknown>> | Record<string, unknown>
    properties?: () => {name: string; unitid: string}
    masterShaftNo?: number | null
    standardRevision?: number
    blockId?: string
}) {
    const buttonRef = useRef<HTMLButtonElement>(null)
    const isBlockCheck = blockId !== undefined
    const check = useConfigurationCheck(
        id,
        draft,
        masterShaftNo,
        standardRevision,
        blockId,
        properties,
    )
    const report = check.result && (
        <output className="block space-y-2 wrap-anywhere">
            <p>
                {check.result.validationComplete &&
                check.result.status !== 'incomplete' &&
                !check.result.unchecked.length
                    ? 'Проверка завершена.'
                    : 'Проверка неполная.'}{' '}
                {!isBlockCheck && checkedScope(check.result, masterShaftNo)}
            </p>
            <p>Обнаруженные ошибки: {check.result.issues.length}</p>
            <ul>
                {check.result.issues.map((issue) => (
                    <Problem key={JSON.stringify(issue)} issue={issue} />
                ))}
            </ul>
            {check.result.warnings.length > 0 && (
                <>
                    <p>Предупреждения:</p>
                    <ul>
                        {check.result.warnings.map((warning) => (
                            <Problem key={JSON.stringify(warning)} issue={warning} />
                        ))}
                    </ul>
                </>
            )}
            {check.result.unchecked.length > 0 && <p>Не проверено:</p>}
            <ul>
                {check.result.unchecked.map((item) => (
                    <li key={item}>{uncheckedMessage(item)}</li>
                ))}
            </ul>
        </output>
    )
    return (
        <div className="space-y-2">
            <Button
                ref={buttonRef}
                type="button"
                variant="outline"
                disabled={check.busy}
                onClick={() => void check.check()}
            >
                Проверка конфигурации
            </Button>
            {check.error && <p role="alert">{check.error}</p>}
            {(properties || isBlockCheck) && report ? (
                <CheckResultsDialog
                    title={
                        isBlockCheck
                            ? 'Результаты проверки конфигурации блока'
                            : 'Результаты проверки конфигурации'
                    }
                    dismiss={check.dismiss}
                    restoreFocus={() => buttonRef.current?.focus()}
                >
                    {report}
                </CheckResultsDialog>
            ) : (
                report
            )}
        </div>
    )
}
