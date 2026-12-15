# Customer App Interaction and Feedback

The app uses `FeedbackProvider` and `ToastViewport` for one global notification system.

## Supported feedback

- Favorites added and removed.
- Cart item added, removed, and quantity changed.
- Coupon applied or rejected.
- Address, profile, order, payment, and network states when the relevant screen invokes the feedback API.
- Accessible announcements and deduplicated toast keys.
- Safe-area positioning and non-blocking action support.

## Rollback behavior

Favorites are updated optimally, then persisted to customer-scoped AsyncStorage. If persistence fails, the previous favorites state is restored and an error toast is shown.

Cart mutations use persisted state and expose user feedback through the shared context. Payment success is not represented by a toast alone; provider/backend verification remains the source of truth.

## Follow-up work

- Remove remaining direct/native alert feedback where it is used as the default success/error mechanism.
- Add screen-level retry actions to all remaining network-dependent legacy screens.
- Add reduced-motion handling for every animated heart, toast, button, and carousel interaction.
