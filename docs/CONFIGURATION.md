# Configuration and deployment notes

This repository intentionally excludes account-specific credentials and deployment artifacts.

## Before running the app

- Configure `zeroed/.env.local` using `zeroed/.env.example`.
- Use a Supabase project you control.
- Configure server-side values from `supabase/.env.example` as Supabase Edge Function secrets.
- Configure Google / Apple sign-in providers and redirect URLs in Supabase if those options are enabled.
- If using Firebase-backed Android push notifications, add your own Firebase Android configuration file and update the Expo config to reference it.
- Add EAS environment variables through the EAS dashboard or secure CI settings.

## Review before publishing

Review the Supabase migrations and seed data before applying them to any hosted database. Confirm that sample data contains no real personal information. Never publish populated environment files, service-role keys, signing credentials, or production exports.
