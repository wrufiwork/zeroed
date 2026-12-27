# Zeroed

Zeroed is an expense-sharing app for friends, roommates, and travel groups. It helps people record shared costs, split bills in different ways, track balances, and settle up.

> This repository contains the Expo / React Native application, its Supabase backend schema and Edge Functions, and brand assets.

## Features

- Create groups and record expenses with friends or group members.
- Split costs equally, by exact amounts, percentages, shares, adjustments, or items.
- Support multiple payers, refunds, partial payments, and settlements.
- Track balances and view expense history.
- Add recurring expenses and receive notifications.
- Attach private receipt images to expenses.
- Work with multiple currencies and optional currency conversion.
- Import expenses from a Splitwise CSV export.
- Use the app offline and sync changes when connectivity returns.
- Switch between light and dark appearance.
- Access a home-screen balance widget on supported Android devices.

Feature availability can depend on backend configuration and platform setup.

## Repository layout

```text
.
├── brand/                  # App logos, icons, and brand assets
├── supabase/
│   ├── functions/          # Supabase Edge Functions
│   ├── migrations/         # Ordered database migrations
│   ├── optional/           # Optional SQL features
│   ├── config.toml         # Local Supabase configuration
│   └── seed.sql            # Development seed data
└── zeroed/
    ├── src/
    │   ├── app/            # Expo Router screens and routes
    │   ├── components/     # Reusable app components
    │   ├── lib/            # App services and business logic
    │   ├── theme/          # Theme provider and design tokens
    │   ├── ui/             # Shared UI primitives
    │   └── widget/         # Android balance widget
    ├── assets/             # App icons and splash assets
    ├── e2e/                # End-to-end tests
    ├── package.json
    └── app.json
```

## Technology

- React Native
- Expo SDK 57
- Expo Router
- TypeScript
- Supabase (Postgres, Auth, Storage, Realtime, and Edge Functions)
- Playwright for end-to-end testing

## Requirements

- Node.js compatible with the Expo SDK used by this project.
- npm.
- An Expo-compatible device or emulator for native development.
- A Supabase project for online authentication and synchronized data.

## Run locally

1. Clone the repository:

   ```bash
   git clone https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPOSITORY.git
   cd YOUR_REPOSITORY
   ```

2. Install app dependencies:

   ```bash
   cd zeroed
   npm ci
   ```

3. Create your local environment file:

   ```bash
   cp .env.example .env.local
   ```

   On Windows Command Prompt, use:

   ```bat
   copy .env.example .env.local
   ```

4. Add your own Supabase project URL and publishable/anon key to `.env.local`. Do not put a Supabase `service_role` key or any server-side secret in an `EXPO_PUBLIC_` variable.

5. Start the Expo development server:

   ```bash
   npx expo start
   ```

   You can also use:

   ```bash
   npm run android
   npm run ios
   npm run web
   ```

Some native features require a development or production build rather than Expo Go.

## Supabase setup

The backend configuration is in the root `supabase/` directory.

1. Install and authenticate the Supabase CLI.
2. Link the project to your own Supabase project.
3. Review the SQL migrations before applying them.
4. Configure the required Edge Function secrets in your Supabase project.
5. Deploy the functions and configure Auth redirect URLs, providers, storage, and scheduled jobs as required.

The example server environment file is `supabase/.env.example`. Copy it to `supabase/.env` for local use and fill in your own values. Never commit the populated file.

Typical CLI commands (run from the repository root):

```bash
npx supabase start
npx supabase db reset
npx supabase functions serve
```

For a hosted project, link it first and review the changes before pushing migrations:

```bash
npx supabase link
npx supabase db push
npx supabase functions deploy
```

Do not run database changes against a production project until you have reviewed the migrations and confirmed the target project.

## Environment variables and native credentials

- App-side configuration: `zeroed/.env.example`.
- Server-side configuration: `supabase/.env.example`.
- Keep `.env.local`, `.env`, `google-services.json`, signing keys, service-role keys, and provider secrets out of Git.
- The Firebase `google-services.json` file is not included. If you configure Firebase-backed Android push notifications, obtain your own file from Firebase and configure the Expo Android project accordingly.
- Configure EAS build environment variables in the EAS project dashboard or your own secure CI environment. The checked-in `zeroed/eas.json` contains build profiles but no account-specific environment values.

## Tests and quality checks

Run these from the `zeroed/` directory:

```bash
npm test
npm run typecheck
npm run lint
```

End-to-end tests:

```bash
npm run e2e
```

Online end-to-end tests require a separately configured backend and test environment.

## Security

Please do not commit credentials, access tokens, private keys, production database dumps, or real users' personal data. Use test accounts and your own development backend when working on this project.

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Make a focused change.
4. Run the relevant tests and checks.
5. Open a pull request describing the change and how it was tested.

## License

No project-level open-source license has been selected in this repository yet. Until one is added, the default copyright rules apply. If you intend to publish Zeroed as open source, choose a license that matches how you want others to use and redistribute the code.
