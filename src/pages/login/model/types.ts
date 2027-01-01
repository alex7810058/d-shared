import type {z} from 'zod'

import type {loginFormSchema} from './schemas'

export type LoginRequest = z.infer<typeof loginFormSchema>
