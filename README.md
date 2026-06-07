# PolIAyuda

PolIAyuda is a mobile-first academic support app for students who need help outside the classroom. It combines a local-first Expo app, SQLite demo data, offline fallback answers, and an optional Azure Functions backend path that was built for the hackathon.

> Portfolio context: this project was built as a university/hackathon prototype by an ESCOM IPN student and is being polished as a professional junior-developer portfolio project.

## What problem does it solve?

Students often get stuck after class, without a tutor available or with limited connectivity. Teachers also need better signals about which topics generate confusion and which students may need follow-up.

PolIAyuda closes that loop: students can ask academic questions by subject/topic, and teachers can review usage signals to identify areas that need reinforcement.

## Current portfolio status

PolIAyuda is reviewable without live Azure resources. The mobile app is local-first and uses seeded SQLite data for the main demo path.

The Azure resources used during the hackathon have been stopped/decommissioned to avoid ongoing cloud costs. The Azure Functions and Azure SQL integration code remains in the repository as a technical reference and can be reactivated by configuring new Azure resources and environment variables.

## Main features

- Student and teacher login flow for demo users.
- Subject and topic catalog organized for academic navigation.
- Question flow with local/offline fallback answers.
- Optional online answer generation through an Azure Function.
- Local SQLite persistence for demo data, history, feedback, and sync state.
- Student feedback states: understood, partially understood, not understood.
- Teacher dashboard with metrics for questions, topics, and follow-up.
- Verification scripts for SQLite schema and backend safe-failure behavior.

## Tech stack

| Area | Technology |
| --- | --- |
| Mobile app | React Native, Expo, Expo Router, TypeScript |
| Local data | Expo SQLite, seed scripts, local-first services |
| State/network | React Context, AsyncStorage, NetInfo |
| Optional backend | Azure Functions, Node.js |
| Optional cloud data | Azure SQL Database |
| Quality | ESLint, TypeScript, custom verification scripts, GitHub Actions |

## Repository structure

```txt
.
|-- README.md                 # Portfolio-facing project overview
|-- docs/
|   |-- case-study.md         # Case study for recruiters/interviewers
|   `-- cloud-architecture.md # Optional Azure architecture and decommissioning notes
`-- poliayuda/                # Expo app and Azure Function backend
    |-- app/                  # Expo Router routes
    |-- src/                  # App screens, services, state, database, theme
    |-- azure-func/           # Optional Azure Functions backend
    |-- scripts/              # Verification and maintenance scripts
    `-- openspec/             # Technical specification artifacts
```

## Requirements

- Node.js and npm
- Expo through `npx expo`
- Android Studio, Xcode, or Expo Go for mobile testing
- Azure account only if you want to reactivate the optional online backend path

## Quick start

```bash
git clone https://github.com/cuaniz/Ajolotizadores.git
cd Ajolotizadores/poliayuda
npm install
cp .env.example .env
npm run start
```

Then open the app with Expo Go or an emulator.

## Environment variables

Create `poliayuda/.env` from `poliayuda/.env.example`.

The app can be reviewed locally without real Azure values. Leave the example placeholders if you only want to inspect the local/offline path.

| Variable | Required | Description |
| --- | --- | --- |
| `EXPO_PUBLIC_POLIAYUDA_ASK_URL` | Only for online answers | Public Azure Function URL for asking a question. Contains a Function code, so do not commit the real value. |
| `EXPO_PUBLIC_POLIAYUDA_BOOTSTRAP_URL` | Only for cloud bootstrap | Public Azure Function URL used to bootstrap cloud data. |
| `EXPO_PUBLIC_POLIAYUDA_SYNC_PUSH_URL` | Only for cloud sync | Public Azure Function URL used to push local sync records. |
| `EXPO_PUBLIC_FORCE_RESEED` | No | Set to `true` only when intentionally reseeding local demo data. |

Backend local settings are documented in `poliayuda/azure-func/local.settings.example.json`. Real provider keys and Azure SQL connection strings must live in local files or Azure App Settings, never in Git.

## Demo data

The app seeds local demo data on first run.

```txt
Students: 202401001 to 202401010
Teachers: IPN-7001 to IPN-7005
```

## Useful commands

Run commands from `poliayuda/`. Install backend dependencies once before running the Azure Function verification script from a clean clone:

```bash
npm --prefix azure-func ci
```

```bash
npm run start             # Start Expo
npm run android           # Start on Android
npm run ios               # Start on iOS
npm run web               # Start web dev mode
npm run build:web         # Export the web build to dist/
npm run lint              # Run ESLint
npm run typecheck         # Run TypeScript checks
npm run verify:schema     # Validate the SQLite schema
npm run verify:azure-func # Validate backend safe-failure behavior
npm run check             # Run all non-interactive checks
```

## Relevant technical decisions

- **Local-first architecture:** SQLite keeps the demo usable even without network access or active cloud services.
- **Optional cloud backend:** Azure integration remains in code as a reactivable backend path, but live resources are not required for portfolio review.
- **Backend-owned AI provider:** the mobile app only stores public endpoint URLs; provider keys stay on the backend.
- **Explicit verification scripts:** schema and backend failure behavior are checked without needing live cloud credentials.
- **Portfolio scope control:** the project favors clarity and maintainability over large rewrites.

## Known limitations

- The project is a prototype, not a production learning-management system.
- Authentication is demo-oriented and not a real identity provider.
- The online AI path requires new valid Azure Function configuration because the original hackathon resources were decommissioned to avoid costs.
- Web support is secondary; the core target is mobile Expo/React Native.

## More documentation

- [`docs/case-study.md`](docs/case-study.md) - recruiter-friendly project narrative.
- [`docs/cloud-architecture.md`](docs/cloud-architecture.md) - optional Azure architecture, cost-control notes, and reactivation checklist.
