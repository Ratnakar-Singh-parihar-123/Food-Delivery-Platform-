# Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> placed
  placed --> confirmed
  confirmed --> preparing
  preparing --> ready_for_pickup
  ready_for_pickup --> rider_assigned
  rider_assigned --> picked_up
  picked_up --> on_the_way
  on_the_way --> delivered
  placed --> cancelled
  confirmed --> cancelled
  placed --> rejected
  preparing --> rejected
```

Status values are declared in `server/models/order.js`. Customer/user endpoints create/cancel/reorder; Vendor endpoints accept/reject/update status; Rider endpoints accept/reject/update/complete; Admin endpoints inspect/assign/update/cancel.

COD becomes paid only after OTP-verified delivery by the assigned rider.
