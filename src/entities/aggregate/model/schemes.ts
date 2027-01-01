export type SchemeKind = 'functional' | 'cinematic'
export type SchemeAnnotation =
    | {kind: 'note'; id: string; scheme: SchemeKind; showArrow: boolean}
    | {kind: 'text'; id: string; text: string}
export type SchemeMode = 'shaft' | 'fulcrum' | 'transmission' | 'supplement' | 'text'
export type SchemeRect = {x: number; y: number; width: number; height: number}
