# Admin Panel — Personal Portfolio Project

A production-style administration dashboard built to demonstrate frontend architecture, authentication, role-based access control, data management workflows, internationalized user interfaces, and AI-powered chat with streaming responses.

**Live demo:** https://admin-panel-portfolio-ui.vercel.app/
**Source code:** https://github.com/Sarayousefi66/admin-panel

> This is an independent portfolio project. Its backend is a mock REST API powered by JSON Server and Next.js Route Handlers; it is not a production business backend.

## Demo Account

The project includes a public demonstration administrator account:

| Field | Value |
|---|---|
| Username | `admin.demo` |
| Email | `demo.admin@example.com` |
| Password | `Demo@Admin#2026` |
| Role | Administrator |

The seeded Administrator account has 15 permissions covering the dashboard, products, users, and roles. Use this account only for exploring the demo. Do not enter real personal or confidential information. Demo data may be reset.

## Features

### Authentication and account security

- Login and logout flows
- Protected application routes and authenticated API handlers
- Session-aware authentication
- Password credential storage using password hashing
- Forced credential-change support

### Dashboard

- Summary statistics
- Data visualizations and charts

### User management

- View, search, sort, and paginate users
- Create, edit, and delete users
- Manage user status
- View user profiles
- Assign and revoke user roles

### Role and access management

- Create, view, update, and delete roles
- Assign and revoke permissions for roles
- View user roles and available roles
- Permission-aware navigation and actions

### Product management

- View, search, sort, and paginate products
- Create, edit, and delete products
- Product image handling

### AI Chat

- AI-powered conversations using the OpenAI API
- Server-side model integration through the Vercel AI SDK
- Incremental text streaming responses
- Conversation history and persistent message storage
- Conversation ownership checks so users can access only their own conversations
- Stop generation and preserve partial responses
- Retry interrupted or failed responses without duplicating user messages
- Conversation-specific retry state, persisted across page refreshes
- Conversation deletion with sequential database writes
- English and Persian chat interface

The configured model is controlled through the `OPENAI_MODEL` environment variable.

AI Chat is a portfolio demonstration. Conversation messages are stored in the mock database and sent to the configured AI provider. Do not submit sensitive or confidential information.

### User experience

- English and Persian interfaces
- Left-to-right and right-to-left layouts
- Responsive dashboard interface
- Form validation with React Hook Form and Zod
- Loading, error, and empty states
- Toast notifications
- URL-based list state for supported filters and pagination

### Accessibility

Accessibility has been addressed across the implemented form, navigation, dialog, and data-table workflows.

- Form controls use associated labels and accessible validation/error feedback.
- Keyboard interaction and visible focus management are implemented for the covered interactive flows.
- Dialogs include focus management and keyboard interaction support.
- Data tables and pagination include accessibility-related semantics and interaction support.
- RBAC disclosure controls expose their state and accessible interaction behavior.
- English and Persian interfaces support both LTR and RTL layouts.
- Automated accessibility checks use axe-core through Playwright.

The recorded accessibility test run completed with **28 passing Playwright tests**. axe-core reported **zero violations within the pages and components covered by those tests**. This result is limited to the tested scope and is not a claim of full WCAG conformance. Broader manual keyboard and screen-reader testing is still recommended.

## Technology Stack

| Area | Technologies |
|---|---|
| Framework | Next.js 16.4.6, App Router |
| UI | React 19, TypeScript |
| Styling and components | Tailwind CSS 4, shadcn/ui, Radix UI |
| Server state and data fetching | TanStack Query, Axios |
| Client state | Zustand |
| Forms and validation | React Hook Form, Zod, `@hookform/resolvers` |
| Tables and charts | TanStack Table, Recharts |
| Internationalization | next-intl |
| AI integration | Vercel AI SDK, `@ai-sdk/react`, `@ai-sdk/openai` |
| AI provider | OpenAI API |
| Streaming | AI SDK `streamText` and `TextStreamChatTransport` |
| Notifications and icons | Sonner, Lucide React |
| Mock backend | JSON Server, Next.js Route Handlers |
| Testing and accessibility | Playwright, `@playwright/test`, `@axe-core/playwright` |
| Package manager | pnpm |

## Architecture

The application uses a feature-based structure. Feature-specific APIs, hooks, components, schemas, and types are kept close to the use cases that consume them. Cross-feature infrastructure and reusable UI live in shared modules.

```text
src/
├── app/
│   ├── [locale]/                 # Locale-aware App Router pages and layouts
│   └── api/
│       ├── ai/                   # AI chat and conversation API endpoints
│       └── auth/                 # Authentication API endpoints
├── components/                   # Reusable UI primitives
├── features/
│   ├── access-control/           # Assign/revoke roles and view role assignments
│   ├── ai-chat/                  # AI chat UI, hooks, API, types and utilities
│   ├── auth/                     # Authentication and session workflows
│   ├── dashboard/                # Dashboard data and visualizations
│   ├── products/                 # Product CRUD use cases
│   ├── profile/                  # Current-user profile
│   ├── roles/                    # Role and permission management
│   └── users/                    # User management workflows
├── i18n/                         # next-intl routing and request configuration
├── lib/                          # Shared application utilities
├── messages/                     # English and Persian translation messages
├── providers/                    # Application-level providers
├── services/                     # Shared services
├── shared/                       # Shared components, hooks, libraries and types
└── store/                        # Client-side application stores

mock-api/
└── db.json                       # JSON Server seed and demo data

patches/
└── steno@0.4.4.patch             # Windows file-rename retry compatibility patch
```

### API and data flow

The browser communicates with the application's `/api` endpoints. Next.js Route Handlers apply server-side authentication and authorization checks, then communicate with the JSON Server through a shared mock API client.

```text
Browser
   │
   ▼
Next.js UI and feature hooks
   │
   ▼
Next.js Route Handlers (/api/*)
   │  Authentication / authorization
   ▼
Mock API client
   │
   ▼
JSON Server (mock-api/db.json)
```

### AI Chat request flow

The chat interface uses AI SDK UI on the client and the OpenAI provider on the server.

```text
AI Chat UI
   │
   ▼
useAiChat
   │
   ▼
useChat + TextStreamChatTransport
   │
   ▼
POST /api/ai/chat
   │
   ├── Authenticate the user
   ├── Verify conversation ownership
   ├── Load stored conversation history
   ├── Save the incoming user message
   │
   ▼
Vercel AI SDK streamText
   │
   ▼
OpenAI API
   │
   ▼
Text stream to the browser
   │
   ▼
Persist assistant response and response status
```

The latest 20 stored messages are used as model context. Responses are saved in the mock database, including partial responses when generation is interrupted.

Each conversation stores its latest response state:

| State | Meaning |
|---|---|
| `pending` | Response generation started |
| `completed` | Response completed successfully |
| `interrupted` | Generation was stopped or interrupted |
| `failed` | Response generation failed |

This state allows the interface to restore retry availability for the correct conversation after navigation or a page refresh.

## Getting Started

### Prerequisites

- Node.js 20.9 or later
- pnpm
- An OpenAI API key for AI Chat

### 1. Clone the repository

```bash
git clone https://github.com/Sarayousefi66/admin-panel.git
cd admin-panel
```

### 2. Install dependencies

```bash
pnpm install
```

The repository includes a pnpm patch for Steno 0.4.4. It retries transient Windows file-lock errors during JSON Server database file replacement.

### 3. Configure environment variables

Create a `.env.local` file in the project root:

```env
MOCK_API_URL=http://localhost:4000

OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=your_supported_model_id
```

`MOCK_API_URL` points to the JSON Server instance.

`OPENAI_API_KEY` is required for real AI responses.

`OPENAI_MODEL` selects the model supported by your OpenAI API account. The application has a server-side default if this variable is omitted.

Keep API keys on the server. Never expose them through `NEXT_PUBLIC_` variables, frontend code, source control, or public logs. Do not commit `.env.local`.

### 4. Start JSON Server

Open a terminal and run:

```bash
pnpm dev:api
```

JSON Server starts at `http://localhost:4000` and reads its data from `mock-api/db.json`.

Keep this terminal running while using the application.

### 5. Start the Next.js application

Open a second terminal and run:

```bash
pnpm dev
```

Open http://localhost:3000 in your browser.

### 6. Use AI Chat

Sign in with the demonstration account and open **AI Chat** from the navigation menu.

The chat uses the configured OpenAI model. Conversation history and messages are stored by the mock API.

## Available Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start the Next.js development server |
| `pnpm dev:api` | Start the local JSON Server |
| `pnpm build` | Create an optimized production build |
| `pnpm start` | Start the production server |
| `pnpm lint` | Run ESLint |
| `pnpm exec tsc --noEmit` | Run TypeScript type checking |
| `pnpm exec playwright test` | Run the Playwright test suite, including the configured accessibility checks |

## Testing and quality checks

Run the following checks from the project root:

```bash
# TypeScript type checking
pnpm exec tsc --noEmit

# ESLint
pnpm lint

# Playwright tests
pnpm exec playwright test

# Production build
pnpm build
```

### Playwright and accessibility test coverage

- Playwright is used for automated browser-level testing of implemented application workflows.
- `@axe-core/playwright` is used to run automated accessibility checks in the covered tests.
- The recorded accessibility run passed **28 Playwright tests** and reported **zero axe-core violations in the tested scopes**.
- Test results apply only to the routes, components, and states exercised by the suite. Automated checks do not prove complete WCAG compliance.
- Additional manual keyboard-only and screen-reader testing is recommended, especially for flows and states not covered by automated tests.

Run the full suite with `pnpm exec playwright test`. Re-run it after changing UI behavior, focus handling, dialogs, forms, tables, or navigation.

## Production Deployment

The demo is deployed using:

- **Frontend:** Vercel — https://admin-panel-portfolio-ui.vercel.app/
- **Mock API:** Render — https://dashboard-ui-mock-api.onrender.com

For the deployed frontend, configure these environment variables in Vercel:

```env
MOCK_API_URL=https://dashboard-ui-mock-api.onrender.com
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=your_supported_model_id
```

The Render service runs JSON Server using the repository's `mock-api/db.json` data file. The frontend and mock API are separate services.

Keep the OpenAI API key in Vercel server-side environment variables. It must not be added to the Render database service or exposed to the browser.

## Notes About the Demo Backend

- JSON Server is used as a lightweight mock backend for portfolio demonstration.
- Next.js Route Handlers provide the application's API layer and perform the implemented authentication and permission checks.
- The mock database is seeded with demonstration data; it should not be used for real user accounts or sensitive information.
- The demo account has administrator permissions for exploring the implemented features. Public demo credentials are not intended to protect sensitive data.
- AI conversations and messages are stored in the JSON Server database.
- AI messages are sent to the configured OpenAI API provider to generate responses.
- The project demonstrates application-level integration; it is not a production-grade AI platform or persistent production database.

## License

This repository is a personal portfolio project. No open-source license is granted unless a license file is added to the repository.

## Author

**Sara Yousefi** — Senior Frontend Developer

GitHub: https://github.com/Sarayousefi66
LinkedIn: https://linkedin.com/in/sara-youseffi
