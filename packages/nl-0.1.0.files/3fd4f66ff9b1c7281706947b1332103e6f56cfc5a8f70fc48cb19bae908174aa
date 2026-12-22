import * as z from 'zod'

/*
 * What the module's calls and routes speak: a Dutch postcode and house number in, an address out; a company's name or
 * KvK number in, a company with its address out. Shared with the modules that call (`./shared`).
 */

/** A Dutch postcode as people type it (`1234 ab`) becomes `1234AB`; anything else stays as typed, for the schema to refuse. */
export const normalisePostcode = (value: string): string => /^\s*[1-9]\d{3}\s?[A-Za-z]{2}\s*$/.test(value) ? value.replace(/\s+/g, '').toUpperCase() : value

export const Postcode = z.string().max(20).transform(normalisePostcode).pipe(z.string().regex(/^[1-9]\d{3}[A-Z]{2}$/, 'A Dutch postcode, such as 1234 AB'))

/** A house number: digits only here; a letter or addition does not change the street or the town. */
export const HouseNumber = z.string().trim().regex(/^[1-9]\d{0,4}$/, 'A house number, such as 12').or(z.number().int().min(1).max(99999).transform(String))

/** A KvK number: eight digits. */
export const KvkNumber = z.string().trim().regex(/^\d{8}$/, 'A KvK number has eight digits')

export const Address = z.object({
  street: z.string(),
  houseNumber: z.string(),
  postcode: z.string(),
  town: z.string(),
  municipality: z.string().nullable()
})
export type Address = z.infer<typeof Address>

export const Company = z.object({
  kvkNumber: z.string(),
  name: z.string(),
  street: z.string().nullable(),
  houseNumber: z.string().nullable(),
  postcode: z.string().nullable(),
  town: z.string().nullable()
})
export type Company = z.infer<typeof Company>

/** Which services an admin switched on, and are ready (KvK needs its key). What a page asks before it shows a lookup. */
export const NlStatus = z.object({
  address: z.boolean(),
  company: z.boolean()
})
export type NlStatus = z.infer<typeof NlStatus>
