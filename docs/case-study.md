# PolIAyuda - case study

## Context

PolIAyuda was created as a university/hackathon project to explore how a mobile academic assistant could support students outside the classroom while giving teachers better visibility into learning friction.

The project is intentionally presented as a realistic junior-developer portfolio project: functional, maintainable, and honest about its prototype boundaries.

## Objective

Build a mobile-first academic support app where students can ask questions by subject/topic, receive offline or online guidance, and generate feedback signals that teachers can review later.

## My role

As a student developer, I worked across the main product layers:

- React Native/Expo navigation and screens.
- Local-first data modeling with SQLite.
- TypeScript services for questions, feedback, sync, and teacher metrics.
- Azure Functions backend integration for online responses during the hackathon.
- Verification scripts and repository documentation.

## Main technical decisions

### Local-first mobile experience

The app uses SQLite so demo content, question history, feedback, and teacher-facing data can work without depending on a live backend during every interaction.

### Optional Azure backend

During the hackathon, the project included Azure Functions and Azure SQL for online answers, bootstrap data, and sync. Those live resources were later stopped/decommissioned to avoid unnecessary cloud costs.

The backend code remains in the repository because it demonstrates the architecture and can be reactivated with new Azure resources, but the portfolio review path does not depend on active cloud infrastructure.

### Backend-owned AI credentials

The mobile app only receives public endpoint URLs. Provider credentials and Azure SQL connection strings belong on the backend or in Azure App Settings. This keeps secrets out of the client repository.

### Explicit demo data

Instead of committing a real database, the project seeds local demo data. That makes the repo easier to clone, review, and reset.

### Small verification surface

The project includes scripts that validate the SQLite schema and backend safe-failure behavior without requiring live Azure credentials. This gives reviewers a fast way to check project health.

## Challenges

- Designing an offline-friendly question flow while still supporting an online backend path.
- Keeping student-facing simplicity while preserving enough data for teacher metrics.
- Avoiding secret leakage in a project that integrates cloud functions and provider keys.
- Managing cloud cost responsibly after the hackathon ended.
- Making a hackathon prototype understandable for people who did not see the original pitch.

## What I learned

- A portfolio repo is judged by more than code: setup, docs, secrets, history, and reproducibility matter.
- Local-first architecture is useful when connectivity or cloud availability is uncertain.
- Backend integration should fail safely: the app should still provide a useful path when cloud services are unavailable.
- Cloud resources need explicit lifecycle management; shutting down unused infrastructure is part of engineering responsibility.
- Good documentation reduces reviewer effort and makes technical decisions visible.

## What I would improve next

- Replace demo authentication with a real identity provider.
- Add automated unit/integration tests around services and sync behavior.
- Keep expanding CI beyond lint/typecheck/build into service-level tests.
- Harden the backend with production-grade observability, rate limiting, and secret rotation if cloud resources are reactivated.
- Improve accessibility and polish the mobile UI for a broader user group.

## Why this project demonstrates employable skills

PolIAyuda shows practical full-stack thinking without pretending to be a finished production system. It demonstrates:

- TypeScript and React Native/Expo development.
- Data modeling with SQLite and Azure SQL concepts.
- Cloud backend integration through Azure Functions.
- Security awareness around environment variables and secrets.
- Cost awareness around decommissioning unused cloud resources.
- Maintainable project structure, reproducible setup, CI, and verification scripts.
- Product thinking: student flow, teacher feedback loop, and realistic limitations.
