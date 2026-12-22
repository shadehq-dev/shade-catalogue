import type { ModuleCallContract } from '@shadestack/module-sdk/shared'
import * as z from 'zod'
import { Address, Company, HouseNumber, KvkNumber, NlStatus, Postcode } from './nl.ts'

/** The caller's page language (nl, en), for the texts of a refusal. */
const Language = z.string().max(10).optional()

/*
 * The calls this module offers the modules that require it (SHADE decision 0012 point 25): a calling module imports this
 * contract from `@shadestack/module-nl/shared` and calls `callModule(ctx, 'nl', NL_CALLS, name, input)`. A call to a
 * service that is switched off is a CONFLICT (`nl.errors.disabled`); ask `status` first. Pages in a browser use the
 * module's public routes instead (see the README).
 */
export const NL_CALLS = {
  status: {
    description: 'Which services are switched on and ready',
    input: z.object({}),
    answer: NlStatus
  },
  addressLookup: {
    description: 'The street and town of a postcode and house number (PDOK), or null when there is no such address',
    input: z.object({ postcode: Postcode, houseNumber: HouseNumber, language: Language }),
    answer: Address.nullable()
  },
  companySearch: {
    description: 'Companies in the KvK register by name (at most ten), with their address (the operator\'s KvK key)',
    input: z.object({ query: z.string().trim().min(2).max(100), language: Language }),
    answer: z.array(Company).max(10)
  },
  companyGet: {
    description: 'One company by its KvK number, or null when there is none',
    input: z.object({ kvkNumber: KvkNumber, language: Language }),
    answer: Company.nullable()
  }
} satisfies ModuleCallContract
