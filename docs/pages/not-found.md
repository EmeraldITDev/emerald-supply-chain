# Not Found

**Route:** `*`  
**Access:** Public fallback.

Purpose is safe handling of unknown routes. Sections include explanation and navigation to a safe public or authenticated landing destination based on current session. Dependency is `NotFound` and router/auth context. It must not expose protected record data or create redirect loops. States are unknown route and expired/deep-link fallback. Acceptance provides a usable recovery path.
