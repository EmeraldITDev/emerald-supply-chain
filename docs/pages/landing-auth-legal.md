# Landing, Authentication and Legal

**Routes:** `/`, `/auth`, `/privacy`, `/terms`  
**Access:** Public.

## Contract

Purpose is public entry, authentication, password/recovery access and legal content. `/auth` uses `AuthContext` and preserves a requested protected `returnTo` path. Sections are brand/entry, credentials or recovery, validation feedback and legal content as applicable. Actions are sign in, recovery and navigation to legal pages; validation is handled by the auth form and backend response.

**Dependencies:** `src/App.tsx`, `AuthContext`, auth services and shared legal/auth components. **Navigation:** successful login returns to the preserved destination; legal pages return to the public shell. **Responsive:** form and legal content must remain readable on narrow screens. **States:** loading, invalid credentials, restricted/locked account, service error and successful redirect. **Acceptance:** no protected data is exposed and deep-link restoration works.
