export type SessionUser = {id: number; login: string; name: string; isSuperAdministrator?: boolean}
export type UserSession = {user: SessionUser; token: string}
