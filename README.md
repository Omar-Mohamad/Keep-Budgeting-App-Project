# Keep — Privacy-First Personal Budgeting Web Application

[![Live Demo](https://img.shields.io/badge/Live_App-keep--budgeting--app.pages.dev-22C55E?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://keep-budgeting-app.pages.dev/)
[![Built With](https://img.shields.io/badge/React_19_+_TypeScript-202124?style=for-the-badge&logo=react&logoColor=61DAFB)](#tech-stack)
[![Storage](https://img.shields.io/badge/Storage-Microsoft_OneDrive_(.xlsx)-0D47A1?style=for-the-badge&logo=microsoftonedrive&logoColor=white)](#system-architecture)

> **Your money. Your spreadsheet. Your rules.**  
> **Live Application:** [https://keep-budgeting-app.pages.dev/](https://keep-budgeting-app.pages.dev/)  
> **Course Project:** Introduction to Computers · **Developed by:** Team 6 — **FANTIX**

---

## Table of Contents

1. [Abstract & Problem Statement](#abstract--problem-statement)
2. [Core Features](#core-features)
3. [System Architecture](#system-architecture)
4. [Security & Privacy Model](#security--privacy-model)
5. [Data Model & Workbook Schema](#data-model--workbook-schema)
6. [Tech Stack](#tech-stack)
7. [Screenshots](#screenshots)
8. [Local Installation & Setup](#local-installation--setup)
9. [Known Limitations & Future Work](#known-limitations--future-work)
10. [Team Credits](#team-credits)

---

## Abstract & Problem Statement

Conventional personal finance applications rely on centralized vendor databases to store sensitive user financial records. This creates three persistent challenges for end users:

1. **Privacy Exposure:** Personal income, spending habits, and savings balances reside on third-party servers vulnerable to breaches or monetization.
2. **Vendor Lock-In:** Exporting historical records often produces proprietary or unstructured CSV dumps that break formulas and monthly summaries.
3. **Connectivity Dependence:** Recording daily expenses fails when mobile connectivity is unavailable.

**Keep** solves these problems through a **zero-backend, local-first client architecture**. Instead of maintaining a proprietary application database, Keep runs entirely in the user's browser and reads/writes directly to a standard Microsoft Excel workbook (`Budget_<Year>_<Currency>.xlsx`) stored inside a sandboxed folder (`OneDrive/Apps/Keep`) on the user's own Microsoft OneDrive account.

---

## Core Features

- **User-Owned Excel Storage (`.xlsx`):** Every calendar year is stored as a native Excel workbook in `OneDrive/Apps/Keep` with a summary `Master` sheet and twelve monthly worksheets. Users can open, inspect, back up, or analyze their workbook directly in Microsoft Excel at any time.
- **Zero Keep Backend Servers:** All network traffic flows directly between the client browser and Microsoft identity/storage endpoints. Keep operates no intermediate database or telemetry server.
- **Offline-First Persistence & Sync Queue:** Transactions recorded while offline are cached locally in the browser and automatically synchronized to OneDrive once connectivity returns.
- **Automated Monthly Rollover Engine:** Unspent net balances automatically carry forward from month to month and across fiscal years (`Master!D3` into January's opening balance).
- **Category Budgets & Overspend Alerts:** Users can define spending limits per category, track real-time utilization bars, and receive visual warnings before or upon exceeding thresholds.
- **Instant Cross-Month Search:** Queries execute instantaneously against the local client cache across all twelve months without network latency.
- **Multi-Currency & Bilingual Support (LTR / RTL):** Supports **EGP**, **SAR**, **AED**, **USD**, and **EUR** with localized accounting formats, alongside full **English (LTR)** and **Arabic (RTL)** interface switching.

---

## System Architecture

Keep demonstrates a **Serverless Client-to-Cloud Architecture** hosted statically on Cloudflare Pages. Compute, state management, caching, and spreadsheet manipulation occur on the client device, while Microsoft Entra ID and Microsoft Graph provide identity and durable file storage.

### High-Level Component Architecture

```mermaid
flowchart LR
    subgraph Client["User Browser (React + TypeScript SPA)"]
        UI["UI Layer<br/>(Dashboard, Budgets, Insights, RTL/LTR)"]
        Engine["Budget & Sync Engine<br/>(Rollover Math, Workbook Builder)"]
        Cache[("Local Browser Cache<br/>& Offline Mutation Queue")]
        MSAL["MSAL Auth Client<br/>(OAuth 2.0 + PKCE)"]

        UI <--> Engine
        Engine <--> Cache
        Engine <--> MSAL
    end

    subgraph Edge["Static Hosting"]
        CF["Cloudflare Pages<br/>(keep-budgeting-app.pages.dev)"]
    end

    subgraph Microsoft["Microsoft Cloud"]
        Entra["Microsoft Entra ID<br/>(Identity & Token Endpoint)"]
        Graph["Microsoft Graph API<br/>(OneDrive AppFolder REST)"]
        OneDrive[("User OneDrive<br/>/Apps/Keep/Budget_YYYY_CUR.xlsx")]

        Graph <--> OneDrive
    end

    CF -. "Serves Static Bundle" .-> Client
    MSAL <-->|"Auth Code + PKCE"| Entra
    Engine <-->|"HTTPS + Bearer Token<br/>(Files.ReadWrite.AppFolder)"| Graph
```

### Authentication & Sync Sequence

```mermaid
sequenceDiagram
    actor User
    participant App as Keep Web App (Browser)
    participant Entra as Microsoft Entra ID
    participant Graph as Microsoft Graph API
    participant Cache as Local Storage Cache

    User->>App: Click "Continue with Microsoft"
    App->>Entra: Redirect with OAuth 2.0 PKCE Challenge
    Entra-->>User: Prompt consent (Files.ReadWrite.AppFolder)
    User->>Entra: Approve AppFolder scope
    Entra-->>App: Return Authorization Code
    App->>Entra: Exchange Code + PKCE Verifier for Access Token
    App->>Graph: Check /me/drive/special/approot for Budget_YYYY_CUR.xlsx
    alt Workbook Exists
        Graph-->>App: Download .xlsx binary
        App->>Cache: Hydrate local state & render Dashboard
    else First-Time User
        App->>User: Onboarding (Currency & Starting Rollover)
        App->>Graph: Upload newly generated Budget_YYYY_CUR.xlsx
    end
    User->>App: Add Expense (Online or Offline)
    App->>Cache: Commit immediately & enqueue sync
    opt Network Available
        App->>Graph: Write updated workbook to OneDrive/Apps/Keep
    end
```

---

## Security & Privacy Model

| Security Control | Implementation in Keep | Computing Principle Applied |
| :--- | :--- | :--- |
| **Principle of Least Privilege** | Requests only `Files.ReadWrite.AppFolder`. Keep is sandboxed to `OneDrive/Apps/Keep` and cannot list, read, or modify any other OneDrive files, emails, contacts, or calendars. | Access Control & Sandboxing |
| **PKCE Authentication** | Uses OAuth 2.0 Authorization Code Flow with Proof Key for Code Exchange (PKCE), eliminating the need for a client secret in a public Single-Page Application (SPA). | Cryptographic Token Binding |
| **Zero-Knowledge Infrastructure** | Because Keep has no backend database, financial records never traverse or persist on developer-controlled infrastructure. | Data Minimization |
| **Session Hygiene on Sign-Out** | Signing out revokes active tokens and wipes cached financial data from browser storage. | Secure State Cleanup |

---

## Data Model & Workbook Schema

Each annual workbook (`Budget_<Year>_<Currency>.xlsx`) is structured to remain human-readable in Microsoft Excel while deterministic for programmatic parsing:

- **`Master` Sheet:**
  - Stores workbook metadata, selected currency formatting, initial annual rollover balance (`Master!D3`), and annual rollup totals across all twelve months.
- **Monthly Sheets (`January` – `December`):**
  - Track opening rollover balance, categorized income entries, categorized expense transactions, category budget limits, and closing net balance carried into the subsequent month.

---

## Tech Stack

- **Frontend Framework:** React 19 with TypeScript (strict static typing)
- **Build Tooling:** Vite
- **Styling & Layout:** Tailwind CSS with logical properties for seamless English (`LTR`) and Arabic (`RTL`) rendering
- **Animation & Motion:** Framer Motion & CSS hardware-accelerated transitions
- **Icons:** Lucide React
- **Authentication & Cloud API:** Microsoft Authentication Library (MSAL) & Microsoft Graph API (`Files.ReadWrite.AppFolder`)
- **Deployment & CDN:** Cloudflare Pages ([`keep-budgeting-app.pages.dev`](https://keep-budgeting-app.pages.dev/))

---

## Screenshots

> *Note: Replace the placeholder paths below with captured screenshots stored in a `docs/screenshots/` folder in your repository before final submission.*

| Landing & Privacy Overview | Dashboard & Monthly Analytics |
| :---: | :---: |
| ![Landing Page](docs/screenshots/landing-page.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| *Privacy-first landing page & Microsoft sign-in* | *Net remaining balance, cashflow bars & category breakdown* |

| Onboarding & Currency Setup | OneDrive AppFolder Sandbox |
| :---: | :---: |
| ![Onboarding](docs/screenshots/onboarding.png) | ![OneDrive Workbook](docs/screenshots/onedrive-workbook.png) |
| *Currency selection & starting rollover initialization* | *Generated `.xlsx` workbook inside `OneDrive/Apps/Keep`* |

---

## Local Installation & Setup

To run **Keep** locally for evaluation or development:

### 1. Prerequisites
- **Node.js** `v18+` and **npm**
- A **Microsoft Entra ID (Azure AD)** App Registration configured as a **Single-Page Application (SPA)** with:
  - Redirect URI: `http://localhost:5173`
  - Delegated API Permission: `Microsoft Graph -> Files.ReadWrite.AppFolder` (plus `User.Read` / `openid` / `profile`)

### 2. Clone & Install Dependencies
```bash
git clone https://github.com/<your-username>/<your-repo-name>.git
cd <your-repo-name>
npm install
```

### 3. Configure Environment Variables
Create a `.env` file in the project root and add your Microsoft Entra ID client configuration:
```env
VITE_MSAL_CLIENT_ID=your-microsoft-entra-application-client-id
VITE_MSAL_REDIRECT_URI=http://localhost:5173
```

### 4. Start the Development Server
```bash
npm run dev
```
Open `http://localhost:5173` in your browser to launch the application.

### 5. Build for Production
```bash
npm run build
```

---

## Known Limitations & Future Work

Documenting system boundaries is an important part of software engineering evaluation:

1. **Single-Account Sync Scope:** Because data is bound to a single user's personal `OneDrive/Apps/Keep` directory, real-time multi-user shared household budgets are not supported in the current release.
2. **External Manual Edits Conflict Resolution:** If a user manually modifies formulas or renames sheets inside `Budget_<Year>_<Currency>.xlsx` via desktop Excel while Keep has un-synced offline changes queued, overwriting the file can discard manual structural edits.
3. **Browser Storage Eviction:** Clearing browser site data while offline changes are still queued (before reconnection and OneDrive sync) will permanently erase un-synced local transactions.
4. **No Automated Bank Feeds:** All income and expense entries are entered manually to preserve zero-server privacy without third-party banking aggregators.
5. **Planned Future Enhancements:**
   - Cell-level Microsoft Graph Workbook API patching to reduce full-file upload payloads.
   - Recurring transaction templates and automated monthly bill reminders.
   - Multi-year comparative analytics across archived `.xlsx` workbooks.

---

## Team Credits

- **Team:** Team 6 — **FANTIX**
- **Course:** Introduction to Computers (Final Course Project)
- **Live Deployment:** [https://keep-budgeting-app.pages.dev/](https://keep-budgeting-app.pages.dev/)