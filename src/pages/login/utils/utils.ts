import type {FieldErrors, Resolver} from 'react-hook-form'

import {loginFormSchema} from '../model/schemas'
import type {LoginRequest} from '../model/types'

/** Передаёт ошибки схемы Zod в существующую форму входа React Hook Form. */
export const resolveLoginForm: Resolver<LoginRequest> = (values) => {
    const result = loginFormSchema.safeParse(values)
    if (result.success) return {values: result.data, errors: {}}
    const errors: FieldErrors<LoginRequest> = {}
    for (const issue of result.error.issues) {
        const field = issue.path[0]
        if ((field === 'login' || field === 'password') && !errors[field])
            errors[field] = {type: issue.code, message: issue.message}
    }
    return {values: {}, errors}
}
