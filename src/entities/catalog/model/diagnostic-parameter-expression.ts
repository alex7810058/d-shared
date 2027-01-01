import {
    arithmeticOperators,
    parameterExpressionVocabulary,
} from './diagnostic-parameter-expression-vocabulary'

const {variables: variableOptions, constants, functions, operators} = parameterExpressionVocabulary
const variables = new Set([...variableOptions, ...constants].map(({symbol}) => symbol))
const operatorSymbols = new Set(operators.map(({symbol}) => symbol))
const functionArguments = new Map(
    functions.map(({symbol, arguments: count}) => [symbol.toUpperCase(), count]),
)
const numberToken = /\d+(?:\.\d*)?/y
const identifierToken = /[\p{L}_][\p{L}\p{N}_]*'?/uy
const displayToken = new RegExp(
    `(${numberToken.source})|(${identifierToken.source})|[\\s\\S]`,
    'gu',
)

type ExpressionTokenKind = 'number' | 'variable' | 'function' | 'operator' | 'plain'

/** Разбивает текст формулы на фрагменты для подсветки, включая незавершённый ввод. */
export function splitParameterExpression(text: string) {
    return Array.from(text.matchAll(displayToken), ([symbol, number, identifier], index) => {
        const kind: ExpressionTokenKind = number
            ? 'number'
            : identifier
              ? functionArguments.has(identifier.toUpperCase())
                  ? 'function'
                  : 'variable'
              : operatorSymbols.has(symbol)
                ? 'operator'
                : 'plain'
        return {symbol, kind, index}
    })
}

class ExpressionError extends Error {
    readonly start: number
    readonly end: number

    constructor(message: string, start: number, end: number) {
        super(message)
        this.start = start
        this.end = end
    }
}

/** Разбирает формулу диагностического параметра и возвращает причину и диапазон первой ошибки. */
export function findParameterExpressionError(text: string, parameterNames: readonly string[]) {
    if (!text.trim()) return undefined
    const names = parameterNames
        .filter((name) => /^\S+$/u.test(name))
        .sort((a, b) => b.length - a.length)
    let offset = 0

    function read(pattern: RegExp) {
        pattern.lastIndex = offset
        const token = pattern.exec(text)?.[0] ?? ''
        offset += token.length
        return token
    }

    function skipSpace() {
        read(/\s*/y)
    }

    function fail(message: string, start = offset, end = Math.min(start + 1, text.length)): never {
        throw new ExpressionError(`${message} (позиция ${start + 1})`, start, end)
    }

    function expectSymbol(symbol: string) {
        if (text[offset] !== symbol) fail(`Ожидается «${symbol}»`)
        offset++
    }

    function readReference(start: number) {
        if (text[offset] === '`') offset++
        if (text[offset] !== '[') return
        offset++
        const index = read(/\d+/y)
        expectSymbol(']')
        if (!Number.isSafeInteger(Number(index)) || Number(index) < 1)
            fail('Номер опоры должен быть положительным целым числом', start, offset)
    }

    function readExpression() {
        readOperand()
        while (Object.hasOwn(arithmeticOperators, text[offset] ?? '')) {
            offset++
            readOperand()
        }
    }

    function readOperand() {
        skipSpace()
        const start = offset
        const symbol = text[offset]
        if (symbol === '-') {
            offset++
            readOperand()
        } else if (symbol === '(' || symbol === '|') {
            offset++
            readExpression()
            expectSymbol(symbol === '(' ? ')' : '|')
        } else if (!read(numberToken)) {
            // Точка и апостроф могут продолжать операнд деления.
            const reference = names.find(
                (name) =>
                    text.startsWith(name, offset) &&
                    !/[\p{L}\p{N}_.']/u.test(text[offset + name.length] ?? ''),
            )
            if (reference) {
                offset += reference.length
                readReference(start)
            } else {
                const name = read(identifierToken)
                if (!name) fail('Ожидается число, переменная или выражение')
                const argumentsCount = functionArguments.get(name.toUpperCase())
                if (argumentsCount === 2) {
                    expectSymbol('(')
                    readExpression()
                    expectSymbol(',')
                    readExpression()
                    expectSymbol(')')
                } else if (argumentsCount === 1) {
                    readOperand()
                } else if (variables.has(name)) {
                    if (name === 'Fo' || name === 'F0') readReference(start)
                } else {
                    fail(`Неизвестная переменная «${name}»`, start, offset)
                }
            }
        }
        skipSpace()
    }

    try {
        readExpression()
        if (offset < text.length) fail(`Неожиданный символ «${text[offset]}»`)
        return undefined
    } catch (error) {
        if (error instanceof ExpressionError) return error
        if (error instanceof RangeError)
            return new ExpressionError('Слишком глубокая вложенность формулы', offset, offset)
        throw error
    }
}
