# Trip Request

**Route:** `/trip-request`  
**Access:** Protected; logistics permissions apply.

Purpose is trip-request creation. Sections include journey, passenger/vendor, vehicle/driver, dates, purpose, documents and submit controls. Actions are create/edit/submit where authorized; validation is logistics API and required-field validation. Dependency is `TripRequest`, logistics APIs and shared dialogs. Back preserves source context; responsive forms stack. States are draft, pending, validation error, loading, denied and server error. Acceptance covers stable trip identity and authorized workflow transitions.
