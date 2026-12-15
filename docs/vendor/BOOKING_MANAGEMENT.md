# Booking management

## Table bookings

Approved vendors can read schedules and update schedule/booking status under `/api/2026/table-bookings/vendor`.

Table booking fields include slot time, capacity, table data, guest count, fees, and status.

## Event bookings

Approved vendors can read/update event configuration and bookings under `/api/2026/event-bookings/vendor`. Customers request packages; the vendor/Admin lifecycle must be followed.

## Room reservations

Room reservation routes are mounted at `/api/2026/room-reservations`; vendor/Hotel House operations require the role-specific middleware declared by the route.

## Cancellation

Use the route-specific cancellation endpoint. Do not promise an automatic refund unless a provider refund record is created and completed.
