/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BRAND?: string
  readonly VITE_API_BASE_URL?: string
  readonly VITE_HUB_URL?: string
  readonly VITE_DEV_API_TARGET?: string
  readonly VITE_DEFAULT_RECONNECT_DELAYS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
