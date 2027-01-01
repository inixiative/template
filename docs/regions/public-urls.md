<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

## 1. What this Warden covers

**Public URLs and SSRF-safe fetch**: Is this about validating user-supplied external URL fields on a model or making SSRF-safe outbound HTTP requests to untrusted URLs: publicUrlFetch, PUBLIC_URL_MODELS, PublicUrlEntry?

### 4b. Code entries

- **publicUrlFetch** `apps/api/src/lib/publicUrl/publicUrlFetch.ts#publicUrlFetch` why: a preconnect would open a connection to an address nobody checked.
- **PublicUrlEntry** `apps/api/src/hooks/publicUrl/registry.ts#PublicUrlEntry` export type PublicUrlEntry = {
- **PUBLIC_URL_MODELS** `apps/api/src/hooks/publicUrl/registry.ts#PUBLIC_URL_MODELS` export const PUBLIC_URL_MODELS: Partial<Record<ModelName, PublicUrlEntry[]>> = {

### 4b. Code entries

- **normalizePublicUrl** `apps/api/src/hooks/publicUrl/hook.ts#normalizePublicUrl` const normalizePublicUrl = (
- **registerPublicUrlHook** `apps/api/src/hooks/publicUrl/hook.ts#registerPublicUrlHook` export const registerPublicUrlHook = () => {
