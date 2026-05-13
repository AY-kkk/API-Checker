# API Checker

A powerful, secure, and developer-friendly tool for inspecting, analyzing, and managing API requests based on cURL commands.

## Features

- **cURL Parsing & Fixing**: Automatically repairs malformed cURL commands and extracts request options.
- **Request Execution**: Executes requests with SSRF protection, redirection limits, and precise timeout controls.
- **Response Analysis**: Auto-generates TypeScript interfaces and assertions for the API response.
- **History Management**: Safely records requests and responses with sensitive data redaction (e.g., Bearer tokens, API keys).
- **Security Built-in**: Protects against SSRF attacks and handles API authentication efficiently.

## Project Structure

- `src/` - Backend source code (TypeScript, Express).
  - `src/security/` - Security modules like `urlPolicy` and `redactor`.
  - `src/middleware/` - Express middlewares (Auth, RateLimit).
- `public/` - Frontend assets (HTML, CSS, JS).
- `tests/` - Unit and integration tests (Jest).
  - `tests/fixtures/` - Mock data and sample resources for testing.
- `scripts/` - Utility scripts and tools.
- `docs/` - Project documentation, plans, and specs.
- `data/` - Runtime data directory (e.g., Request history). **Note: Ignored in version control**.
- `dist/` - Compiled backend code. **Note: Ignored in version control**.

## Getting Started

### Prerequisites

- Node.js (v16+)
- npm

### Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Build the project:
   ```bash
   npm run build
   ```

### Running the Application

To start the server locally:

```bash
npm start
```

For development mode (with hot-reloading):

```bash
npm run dev
```

### Testing

Run the test suite:

```bash
npm test
```

For Continuous Integration:

```bash
npm run test:ci
```

## Security

This project implements:
1. **SSRF Protection**: Blocks requests to internal, loopback, and reserved IP ranges.
2. **Data Redaction**: Masks sensitive tokens and keys before writing to history logs or responding with error details.
3. **CORS & Auth**: Limits origin access and requires `Authorization: Bearer <token>` in production environments.
