# Optional Azure architecture

PolIAyuda can be reviewed locally without live Azure resources. The cloud path was built for the hackathon and later decommissioned to avoid ongoing costs.

## Current status

| Area | Status |
| --- | --- |
| Expo mobile app | Active in repo; runs locally with seeded SQLite data. |
| Azure Functions code | Preserved in `poliayuda/azure-func/` as a reactivable backend reference. |
| Azure SQL schema | Preserved in `poliayuda/azure-func/schema/init.sql`. |
| Live Azure resources | Stopped/decommissioned after the hackathon for cost control. |
| Secrets | Not committed; expected in local `.env` files or Azure App Settings if reactivated. |

## Architecture used during the hackathon

```mermaid
flowchart LR
  App["Expo mobile app"] --> LocalDb["SQLite local data"]
  App --> Ask["Azure Function: ask"]
  App --> Bootstrap["Azure Function: bootstrap"]
  App --> Sync["Azure Function: sync/push"]
  Ask --> AiProvider["Server-side AI provider"]
  Ask --> AzureSql["Azure SQL Database"]
  Bootstrap --> AzureSql
  Sync --> AzureSql
```

## Why keep the Azure code?

- It documents the intended production-style backend boundary.
- It shows separation between mobile public configuration and server-side secrets.
- It keeps the project reviewable without forcing cloud spend.
- It gives future maintainers a concrete starting point if the backend needs to be reactivated.

## Reactivation checklist

Only do this if you intentionally want to run the cloud path again.

1. Create new Azure resources: Function App and Azure SQL Database.
2. Apply the SQL schema from `poliayuda/azure-func/schema/init.sql`.
3. Configure backend App Settings, including provider API key and Azure SQL connection string.
4. Deploy `poliayuda/azure-func/` to the Function App.
5. Copy the new public Function URLs into `poliayuda/.env`.
6. Run:

   ```bash
   cd poliayuda
   npm run check
   npm run build:web
   ```

7. Smoke-test `ask`, `bootstrap`, and `sync/push` with non-sensitive demo data.

## Cost-control note

The original hackathon resources are not required for portfolio review. Keeping them off is a good decision: unused cloud infrastructure can generate surprise costs, and portfolio projects should be reproducible without relying on a personal paid environment.
