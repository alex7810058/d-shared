import type {ConfigurationIssue} from './useConfigurationCheck'

const objectId = /\b(?:[a-z][\w-]*[_-])?[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\b/gi
const position = /^[\w.]+(?:\[[^\]]+\][\w.]*)*/u

function operatorText(text: string) {
    return text
        .replace(objectId, '')
        .replace(/\b(?:sh|bk|ds|fl|tr|br|sp)\d+\b/gi, '')
        .replace(/\s*""/g, '')
        .replace(/ +([.,])/g, '$1')
        .replace(/ {2,}/g, ' ')
        .trim()
}

/** Оставляет текст проверки без ключей записей и путей полей из протокола API. */
export function configurationIssueText(
    issue: Pick<ConfigurationIssue, 'code' | 'detail' | 'path'>,
) {
    return operatorText(issue.detail)
}

/** Выделяет объяснение пропуска без пути до свойства черновика. */
export function uncheckedMessage(item: string) {
    const message = item.replace(position, '').replace(/^:\s*/, '')
    return /[а-яё]/i.test(message)
        ? operatorText(message)
        : 'Не удалось прочитать параметры конфигурации.'
}
