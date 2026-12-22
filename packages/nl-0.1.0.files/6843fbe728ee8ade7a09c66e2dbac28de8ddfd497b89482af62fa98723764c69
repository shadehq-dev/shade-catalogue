import * as z from 'zod'
import { Company, HouseNumber, KvkNumber, NlStatus, Postcode } from './nl.ts'

/*
 * What the module's public routes take and answer (`/api/v1/account/nl/*`), for a page's script and for the tests. An
 * answer says `enabled: false` while an admin has the lookup off, so a page shows nothing extra and never an error.
 */

/** The page's language (`nl`, `en`), for the texts of a refusal. */
const Language = z.string().max(10).optional()

export const StatusAnswer = NlStatus

export const AddressQuery = z.object({ postcode: Postcode, number: HouseNumber, language: Language })

export const AddressAnswer = z.object({
  enabled: z.boolean(),
  found: z.boolean(),
  street: z.string().nullable(),
  houseNumber: z.string().nullable(),
  postcode: z.string().nullable(),
  town: z.string().nullable(),
  municipality: z.string().nullable()
})
export type AddressAnswer = z.infer<typeof AddressAnswer>

/** A name (two letters or more) or a KvK number. */
export const CompanySearchInput = z.object({ query: z.string().trim().min(2).max(100), language: Language })
export const CompanySearchAnswer = z.object({ enabled: z.boolean(), companies: z.array(Company).max(10) })

export const CompanyGetInput = z.object({ kvkNumber: KvkNumber, language: Language })
export const CompanyGetAnswer = z.object({ enabled: z.boolean(), company: Company.nullable() })
