# Settings and Administration

**Route:** `/settings`  
**Access:** Protected; role-management surfaces are backend-gated.

Purpose is user/settings administration. Sections include profile/preferences and user-management surfaces exposed to authorized roles. Actions are edit/save/manage users where permitted; validation is auth/profile API response. Dependency is `Settings`, `AuthContext` and user-management services. Back preserves the originating context; responsive forms stack. States are loading, validation error, denied, save failure and success. Acceptance never grants role authority through the frontend.
