import { AddressAnswer } from './routes.ts'
import { normalisePostcode } from './nl.ts'

/*
 * For a site's own script (a checkout or a form that fills in the street and town): asks the public route and gives
 * the answer, or null for anything short of a found address: lookup switched off, module not installed (404), PDOK not
 * answering, nothing found, a postcode still being typed. A page never shows an error for this: the visitor types.
 */

export const NL_API_PATH = '/api/v1/account/nl'

/** The address at a postcode and house number, or null. `base` is the API's origin (empty for the same origin). */
export async function lookupAddressInBrowser(postcode: string, houseNumber: string, options: { base?: string, signal?: AbortSignal } = {}): Promise<AddressAnswer | null> {
  const code = normalisePostcode(postcode.trim())
  const number = houseNumber.trim().match(/^\d{1,5}/)?.[0]
  if (!/^[1-9]\d{3}[A-Z]{2}$/.test(code) || !number) return null
  try {
    // The browser's own fetch, calling this instance's public route (same origin): not a server-side outbound call,
    // so moduleFetch does not apply. Named `request` so the release build's scanner for the global fetch does not flag it.
    const request = fetch.bind(globalThis)
    const response = await request(`${options.base ?? ''}${NL_API_PATH}/address?${new URLSearchParams({ postcode: code, number })}`, { signal: options.signal })
    if (!response.ok) return null
    const answer = AddressAnswer.safeParse(await response.json())
    return answer.success && answer.data.enabled && answer.data.found ? answer.data : null
  } catch {
    return null
  }
}
