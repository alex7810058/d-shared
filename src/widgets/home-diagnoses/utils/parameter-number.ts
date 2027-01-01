import {z} from 'zod'

/** Уставка и значение ДП допускают ненулевой float. Пустая строка имеет отдельный смысл. */
export const parameterNumber = z
    .string()
    .trim()
    .regex(/^(?:[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?)?$/)
    .transform((text) => (text === '' ? null : Math.fround(Number(text.replace(',', '.')))))
    .refine((value) => value === null || (Number.isFinite(value) && value !== 0))
