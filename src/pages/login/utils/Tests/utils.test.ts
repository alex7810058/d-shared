import {expect, test} from 'vitest'

import {resolveLoginForm} from '../utils'

test('resolver возвращает первые ошибки полей и не изменяет пароль', async () => {
    const options = {fields: {}, shouldUseNativeValidation: false}
    const empty = await resolveLoginForm({login: '', password: ''}, undefined, options)
    expect(empty.errors).toMatchObject({
        login: {message: 'Введите логин'},
        password: {message: 'Введите пароль'},
    })
    const short = await resolveLoginForm({login: ' ab ', password: '12'}, undefined, options)
    expect(short.errors).toMatchObject({
        login: {message: 'Минимум 3 символа'},
        password: {message: 'Минимум 3 символа'},
    })
    const values = {login: ' operator ', password: '  secret  '}
    expect(await resolveLoginForm(values, undefined, options)).toEqual({values, errors: {}})
})
