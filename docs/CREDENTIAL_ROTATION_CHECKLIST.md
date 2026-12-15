# Credential Rotation Checklist

`server/.env`, `web-panel/.env`, `customerApp/.env`, and `riderApp/.env` must remain untracked.

If any environment file was previously committed or exposed:
1. Revoke and rotate database credentials.
2. Rotate JWT secrets for all roles.
3. Rotate Razorpay keys and webhook secrets.
4. Rotate Firebase service-account credentials.
5. Rotate email/SMS provider credentials.
6. Remove the file from Git tracking with `git rm --cached <path>` without deleting the local file.
7. Confirm `.gitignore` rules cover environment files.
8. Review deployment secret stores and redeploy with rotated values.
