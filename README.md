[![Merge](https://github.com/bcgov/nr-scs/actions/workflows/merge.yml/badge.svg)](https://github.com/bcgov/nr-scs/actions/workflows/merge.yml)
[![Analysis](https://github.com/bcgov/nr-scs/actions/workflows/analysis.yml/badge.svg)](https://github.com/bcgov/nr-scs/actions/workflows/analysis.yml)

# Scale Administration and Control System (SCS)

SCS supports the ministry's administrative and data control requirements for scale sites, scalers,
and mark/site designations. This is the modernized application (React frontend, Spring Boot
backend), deployed to OpenShift with the BC Gov [quickstart-openshift](https://github.com/bcgov/quickstart-openshift)
pipeline. It was moved here from `bcgov-c/nr-scs`, where it was a single WAR deployed to on-prem
Tomcat by the Polaris pipeline.

## Architecture

- **Frontend** (`frontend/`): React 19 + TypeScript SPA built with Vite, served by Caddy with the
  Coraza WAF. Caddy also proxies `/api` to the backend, so the browser talks to one origin.
- **Backend** (`backend/`): Java 21 Spring Boot REST API. OpenAPI-first: the spec in
  `backend/src/main/resources/openapi/` generates the API interfaces and models. Data access is
  `JdbcTemplate` calls to Oracle PL/SQL packages.
- **Database**: the shared ministry Oracle database (no database is deployed by this repo),
  reached over TCPS.
- **Integrations**: JasperReports Server (reports), CHES (email), BC Gov SSO / Keycloak (sign-in,
  with roles from FAM).
- **End-to-end tests** (`frontend/e2e/`): a BDD browser suite (Gherkin + Playwright) that drives a
  running stack against a seeded Oracle.

See [AGENTS.md](./AGENTS.md) for the technical overview: routing, security model, OpenAPI workflow
and conventions.

## Run locally

### Prerequisites

- Java 21+ and Maven 3.9+
- Node.js 22+ and npm (CI and the production image use Node 24)
- Access to the Oracle DEV instance (VPN) and the SCS CSS (Keycloak) integration's dev client id,
  with `http://localhost:3000/authCallback` registered as a redirect URI

### Backend

```bash
cd backend
# Fill in the Oracle, Keycloak, Jasper and CHES values first: create
# src/main/resources/application-local.yml (gitignored) with the keys listed in .env.example
SPRING_PROFILES_ACTIVE=local mvn spring-boot:run
```

Listens on **http://localhost:8080**. `/api/**` answers `401` until you sign in; `/actuator/health`
and `/actuator/prometheus` are open.

```bash
mvn clean install   # regenerates the OpenAPI code, builds, runs the tests
mvn test            # unit tests
```

### Frontend

```bash
cd frontend
cp .env.example .env.local   # set VITE_KEYCLOAK_CLIENT_ID (same value as the backend's KEYCLOAK_CLIENT_ID)
npm ci
npm start
```

Serves **http://localhost:3000** and proxies `/api` to the backend. Sign-in goes through BC Gov SSO
(IDIR), exactly as in the deployed zones.

The end-to-end suite is the exception: it runs against a seeded Oracle container with a mock user
instead of SSO. See [frontend/e2e/README.md](./frontend/e2e/README.md).

### Containers

`docker compose up --build` builds and runs both images, the same ones OpenShift runs. Oracle stays
external; configure the backend in `backend/.env` (copy `backend/.env.example`).

## Testing

| Suite | Where | Command |
|---|---|---|
| Backend (JUnit + MockMvc) | `backend/src/test/java/**` | `mvn test` (from `backend/`) |
| Frontend unit (Vitest, node) | `frontend/src/**/*.unit.test.{ts,tsx}` | `npm run test:unit` (from `frontend/`) |
| Frontend component (Vitest, browser) | `frontend/src/**/*.browser.test.{ts,tsx}` | `npm run test:browser` |
| End-to-end (Gherkin + Playwright) | `frontend/e2e/` | `npm run test:e2e`; read [frontend/e2e/README.md](./frontend/e2e/README.md) first |

## Deployment

GitHub Actions deploys every pull request to its own preview in the DEV namespace
(`nr-scs-<PR>.apps.gold.devops.gov.bc.ca`, OpenShift Gold), then on merge to TEST and, after the TEST smoke
tests pass, to PROD. Workflows are in `.github/workflows/` and described in the
[quickstart-openshift README](https://github.com/bcgov/quickstart-openshift#workflows).

### Secrets and variables

Set per GitHub environment (`dev`, `test`, `prod`). How to create `oc_token` and the other generic
values is in the [quickstart-openshift README](https://github.com/bcgov/quickstart-openshift#secrets-and-variables).

| Secret | Purpose |
|---|---|
| `oc_namespace`, `oc_token` | OpenShift namespace and deployer token |
| `database_host`, `database_service_name` | Oracle listener (TCPS, port 1543) |
| `database_user`, `database_password` | Oracle proxy account |
| `keystore_secret` | Passphrase for the Oracle TCPS trust store built at pod start |
| `jasper_server_username`, `jasper_server_password` | JasperReports Server account |
| `ches_client_id`, `ches_client_secret` | CHES service client (only when `MAIL_ENABLED=true`) |
| `sonar_token_backend`, `sonar_token_frontend` | SonarCloud (optional) |

| Variable | Purpose |
|---|---|
| `oc_server` | OpenShift API server |
| `KEYCLOAK_ISSUER_URI`, `KEYCLOAK_CLIENT_ID` | BC Gov SSO (Keycloak, standard realm) issuer, e.g. `https://dev.loginproxy.gov.bc.ca/auth/realms/standard`, and the CSS integration's client id. Used by both the backend (token validation, `azp` check) and the frontend (sign-in). Each zone's `<route>/authCallback` must be registered on the integration |
| `JASPER_SERVER_LOGIN_URL`, `JASPER_SERVER_FETCH_URL` | JasperReports Server REST endpoints |
| `MAIL_ENABLED`, `CHES_EMAIL_URL`, `CHES_TOKEN_URL`, `CHES_FROM_EMAIL` | Email delivery (off unless `MAIL_ENABLED=true`) |
| `SONAR_PROJECT_KEY_BACKEND`, `SONAR_PROJECT_KEY_FRONTEND` | SonarCloud project keys (optional) |
| `ROUTE_HOST` | PROD vanity hostname (optional, repository variable). `cert-keeper.yml` issues and renews its Let's Encrypt certificate |

## License

Copyright 2026 Province of British Columbia

Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in
compliance with the License. You may obtain a copy of the License at

   http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License is
distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
implied. See the License for the specific language governing permissions and limitations under the
License.
