# Journey Feedback

**Route:** `/journeys/:id/feedback`  
**Access:** Protected; journey participation and feedback permissions apply.

Purpose is post-journey feedback. Sections include journey summary, rating/comment fields and submission confirmation. Dependency is `JourneyFeedbackPage` and logistics API. Validation covers required feedback and server errors. Back returns to the originating journey/trip context; responsive form controls stack. States are loading, invalid, submitted, duplicate/closed and error. Acceptance does not alter trip approval state unless the backend explicitly persists that result.
