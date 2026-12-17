# Vendor Registration Review

**Routes:** `/vendors/registration/:id`, `/vendors/registrations/:id`  
**Access:** Protected; authorized review roles only.

Purpose is supplier registration/compliance review. Sections include identity evidence, contacts, compliance/bank documents, review comments and registration state. Actions are approve/reject/request clarification and document review where backend permits; validation is identity conflict, required evidence and server response. Dependency is `VendorRegistrationReview`, vendor registration APIs and document components. Back returns to the exact vendor/dashboard review context. States are loading, pending, conflict, approved/rejected, denied and error. Acceptance preserves existing supplier identity and does not silently merge duplicates.
