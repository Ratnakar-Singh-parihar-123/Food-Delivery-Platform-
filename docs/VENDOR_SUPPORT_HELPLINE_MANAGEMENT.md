# Vendor Support Helpline Management

Admin configuration is persisted in `PlatformConfiguration.operations`. Vendor web support fetches `/api/2026/platform/public` on screen load.

Supported channels are phone, WhatsApp, email and optional ticket. The support form creates a real `SupportTicket` record and returns the persisted ticket ID/status. Channel availability remains controlled by PlatformConfiguration.
