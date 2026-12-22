import type { FieldDescriptor, InferSettings } from '@shadestack/module-sdk/shared'

/**
 * The module's settings (the Modules page's form). Both services are off until an admin switches them on: PDOK's
 * address lookup needs no key; the KvK company lookup needs the operator's own KvK API key (a secret: sealed in the
 * database and never shown again) and has a daily limit, because KvK charges the operator for every query.
 */
export const SETTINGS_FIELDS = [
  { kind: 'toggle', name: 'pdokEnabled', label: 'nl.settings.pdokEnabled', help: 'nl.settings.pdokEnabledHelp', defaultValue: false },
  { kind: 'toggle', name: 'kvkEnabled', label: 'nl.settings.kvkEnabled', help: 'nl.settings.kvkEnabledHelp', defaultValue: false },
  { kind: 'text', name: 'kvkApiKey', label: 'nl.settings.kvkApiKey', help: 'nl.settings.kvkApiKeyHelp', maxLength: 200 },
  { kind: 'number', name: 'kvkDailyLimit', label: 'nl.settings.kvkDailyLimit', help: 'nl.settings.kvkDailyLimitHelp', min: 1, max: 10000, defaultValue: 200 }
] as const satisfies readonly FieldDescriptor[]

/** The settings that are secrets. */
export const SECRET_SETTINGS = ['kvkApiKey'] as const

export type NlSettingValues = InferSettings<typeof SETTINGS_FIELDS>
