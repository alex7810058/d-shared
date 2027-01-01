import {expect, test} from 'vitest'

import {parseLoginResponse} from '@/entities/session'

test('проверяет токен и возвращает только безопасные поля пользователя', () => {
    expect(
        parseLoginResponse({
            id: 7,
            login: 'operator',
            full_name: 'Оператор',
            token: 'session-token',
            password: 'hash',
        }),
    ).toEqual({user: {id: 7, login: 'operator', name: 'Оператор'}, token: 'session-token'})
})

test('пустые данные при Success:true означают отказ входа по контракту реального API', () => {
    expect(() => parseLoginResponse(null)).toThrow('Неверный логин или пароль')
})

test.each([undefined, null, '', 42])('использует логин при неподходящем full_name %j', (name) => {
    expect(parseLoginResponse({id: 7, login: 'operator', token: 'token', full_name: name})).toEqual(
        {user: {id: 7, login: 'operator', name: 'operator'}, token: 'token'},
    )
})

test.each([
    undefined,
    {},
    {id: 7, login: 'operator'},
    {id: '7', login: 'operator', token: 'token'},
])('отклоняет некорректный ответ %j', (response) => {
    expect(() => parseLoginResponse(response)).toThrow('Некорректный ответ авторизации')
})
