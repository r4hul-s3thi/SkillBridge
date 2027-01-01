# SkillBridge frontend

The same React 19 and TypeScript screens serve the connected app and a browser-only walkthrough. React Router loads feature pages on demand. Zustand manages state and Tailwind CSS provides the styling.

## Run locally

Install Node.js 22.12+ and run `npm ci` in this folder. Start the API with the [backend setup instructions](../README.md#development-with-persistent-postgresql). Set `VITE_API_URL=http://localhost:8080/api` in `.env.local`, then run `npm run dev`.

| Command | Result |
| --- | --- |
| `npm run build` | Type-checks the application, builds the connected app in `dist` and writes a standalone sample app to `dist/preview`. |
| `npm run preview` | Serves the build. Open `/preview/index.html` for three fictional profiles without a backend. |
| `npm run build:showcase` | Rebuilds only the sample app. Set `VITE_RETURN_LABEL` to customise the link to its parent directory. |
| `npm run lint` | Runs ESLint on the source tree. |

## Calendar and live updates

[Sessions](src/pages/Sessions.tsx) displays local dates and exports confirmed bookings through the [iCalendar writer](src/services/calendar.mjs). [AppLayout](src/components/layout/AppLayout.tsx) listens for session and inbox updates and refreshes on reconnect. See the [two-tab walkthrough](../README.md#try-one-exchange-in-two-minutes).

## Where to start

- [App routes](src/App.tsx) choose browser history for the connected app and hash routing for the portable demo.
- [API client](src/services/api.ts) adds the session token and rejects an HTML fallback page masquerading as an API response.
- [Chat transport](src/services/socketService.ts) connects to the API origin for normal sessions. The [showcase adapter](src/services/showcase.mjs) connects tabs in a single browser profile.
- [Deployment and tests](../README.md#deployment) cover hosting, sample data and the PostgreSQL integration suite.

Only public build settings belong in Vite variables. Keep database credentials, signing keys and the optional assistant key on the server.
