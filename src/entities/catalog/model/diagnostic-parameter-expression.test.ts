import {expect, test} from 'vitest'

import {findParameterExpressionError} from './diagnostic-parameter-expression'
import {parameterExpressionVocabulary} from './diagnostic-parameter-expression-vocabulary'

test.each(parameterExpressionVocabulary.functions)(
    'пример $symbol проходит проверку формул',
    ({example}) => {
        expect(findParameterExpressionError(example, [])).toBeUndefined()
    },
)

test.each(['', '2.5 * Fo + 0.5', 'Fвнут - 0.5 * Fo', "Min(Fo[2], |F'|)", 'Abs(-2)^2'])(
    'принимает формулу %s',
    (expression) => expect(findParameterExpressionError(expression, [])).toBeUndefined(),
)

test('принимает ссылку на имя из справочника с индексом опоры и архивным признаком', () => {
    expect(findParameterExpressionError('R(3*Fo)`[2] + Fo', ['R(3*Fo)'])).toBeUndefined()
})

test.each([
    {expression: 'Fo/2.5', names: ['Fo/2', 'Fo／2']},
    {expression: "Fo/F'", names: ['Fo/F']},
])('различает деление $expression и начало имени ДП', ({expression, names}) => {
    expect(findParameterExpressionError(expression, names)).toBeUndefined()
})

test.each(['Fo/2', 'Fo/2[2]', 'Amp/Ref[2]', 'Amp/Ref.5`[2]'])(
    'принимает полную ссылку %s на ДП с косой чертой',
    (expression) => {
        const names = ['Fo/2', 'Amp/Ref', 'Amp/Ref.5']
        expect(findParameterExpressionError(expression, names)).toBeUndefined()
    },
)

test.each([
    {expression: '2 * nope', fragment: 'nope', start: 4},
    {expression: 'Fo[0]', fragment: 'Fo[0]', start: 0},
    {expression: 'Min(Fo)', fragment: ')', start: 6},
    {expression: '1.2.3', fragment: '.', start: 3},
    {expression: 'Fo +', fragment: '', start: 4},
])('находит ошибку в $expression', ({expression, fragment, start}) => {
    expect(findParameterExpressionError(expression, [])).toMatchObject({
        start,
        end: start + fragment.length,
    })
})
