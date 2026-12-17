# Trips List

**Route:** `/trips`  
**Access:** Protected; logistics permissions apply.

Purpose is trip discovery and operational queue review. Sections include search/filter/pagination, trip status, dates, passengers and vendor/vehicle summaries. Actions open records and permitted workflow actions. Dependency is `AllTrips` and logistics APIs. Back preserves filters and page; responsive tables scroll. States are loading, empty, API error, denied and populated. Acceptance preserves query context through detail navigation.
