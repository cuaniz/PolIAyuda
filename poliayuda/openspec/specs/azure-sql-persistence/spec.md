# Azure SQL Persistence Specification

## Purpose

Define the cloud persistence contract that replaces Dataverse writes with Azure SQL persistence through the Azure Function boundary.

## Requirements

### Requirement: Azure Function Persists To Azure SQL

The backend MUST persist online AI/question interaction data to Azure SQL through the Azure Function. The mobile app MUST NOT connect directly to Azure SQL.

#### Scenario: Online AI response is persisted

- GIVEN the app asks for an online AI answer
- WHEN the Azure Function returns an answer
- THEN the interaction data is persisted to Azure SQL
- AND the app receives the AI response independently of direct SQL access

#### Scenario: Cloud persistence failure

- GIVEN the AI response was produced successfully
- WHEN Azure SQL persistence fails
- THEN the function SHOULD still return the AI response when safe
- AND the failure is observable for operations

### Requirement: Dataverse Path Is Replaced

The backend MUST use Azure SQL as the active persistence target for this change and MUST NOT use Dataverse as the active write path for new AI/question interactions.

#### Scenario: New interaction write target

- GIVEN a new AI/question interaction is handled by the Azure Function
- WHEN cloud persistence is attempted
- THEN the active write target is Azure SQL
- AND Dataverse-specific persistence is not used for that interaction

#### Scenario: Legacy Dataverse artifacts

- GIVEN legacy Dataverse scripts or configuration remain in the repository
- WHEN the new backend path runs
- THEN those artifacts MUST NOT be required for successful persistence

### Requirement: Azure SQL Relational Data Contract

Azure SQL MUST represent question, answer, relationship, feedback, teacher assignment, FAQ, subject, and topic data in relational form compatible with the approved local model, excluding local-only queue and migration concerns.

#### Scenario: Answer data is normalized in cloud storage

- GIVEN an AI answer belongs to a question
- WHEN the interaction is persisted to Azure SQL
- THEN the answer is stored as answer data related to the question
- AND answer metadata can be represented separately from the question text

#### Scenario: FAQ relations are represented

- GIVEN FAQ content relates to subjects or topics
- WHEN the cloud schema stores FAQ data
- THEN subject and topic relations can be represented without flattening them into FAQ text

### Requirement: Azure SQL Configuration And Secrets

Azure SQL connection details, credentials, and secrets MUST be supplied through environment or app settings and MUST NOT be committed to source control.

#### Scenario: Missing SQL configuration

- GIVEN required Azure SQL configuration is absent
- WHEN the Azure Function starts or handles a request
- THEN persistence MUST fail safely with an operationally useful error
- AND no secret value is exposed in responses or logs

#### Scenario: Secret handling

- GIVEN Azure SQL credentials or connection strings are configured
- WHEN code or scripts are reviewed
- THEN secret material is referenced by configuration name only
- AND raw secret values are absent from tracked files

### Requirement: Cloud Persistence Verification Evidence

Because no automated test script exists, verification MUST include lint evidence and manual or logged evidence that the Azure Function writes to Azure SQL and no longer depends on Dataverse for new writes.

#### Scenario: Verification without automated tests

- GIVEN the backend persistence change is implemented
- WHEN verification is performed
- THEN `npm run lint` is run from the app workspace
- AND manual evidence documents Azure SQL write behavior and Dataverse non-use
