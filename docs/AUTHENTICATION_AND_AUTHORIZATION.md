# Authentication and authorization

## Table of contents

1. Authentication mechanism
2. Role middleware
3. Admin permissions
4. Cookies and bearer tokens
5. Socket authentication
6. Security boundaries

## Authentication mechanism

The API uses JWT secrets by identity role:

| Identity | JWT environment secret |
|---|---|
| Admin | `JWT_ADMIN_SECRET` |
| Vendor | `JWT_VENDOR_SECRET` |
| Customer | `JWT_CUSTOMER_SECRET` |
| Rider | `JWT_RIDER_SECRET` |
| House Tiffin | `JWT_HOUSE_TIFFIN_SECRET` |

Generated tokens and middleware are in `server/utils/generateToken.js` and `server/middleware/{auth,adminAuth,customerAuth,vendorAuth,riderAuth}.js`.

## Role middleware

- `protectAdmin` loads Admin identity and permission state.
- `protectVendor` loads Vendor identity.
- `requireApprovedVendor` blocks vendors that are not approved.
- `protectCustomer` loads Customer identity.
- `protectUser` is a shared role-aware middleware used by some route families.
- Rider routes require both role guarding and rider authentication.
- Tiffin House routes use `protectTiffinHouse` and approval checks where declared.

JWT values may be sent in the Authorization bearer header or in the HTTP cookie configured by the login controller. Cookie settings use `secure` and `sameSite=none` in production and `lax` locally.

## Admin permissions

Admin routes can require named permissions, including:

- `gallery:moderate`
- `financial:read`
- `financial:write`
- `payments:read`
- `payments:manage`
- `orders:manage`
- `orders:exception_cancel`
- `features:manage`

Permission checks do not replace route authentication.

## Socket authentication

`server/socket/socketAuth.js` resolves role-specific JWT secrets for Socket.IO. Clients must authenticate before subscribing to role-specific order/location events. See [architecture](./SYSTEM_ARCHITECTURE.md).
