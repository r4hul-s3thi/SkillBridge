# SkillBridge

**Find someone who can teach what you want to learn, and offer a skill in return.** Aarav knows React and wants to learn Figma. Priya knows Figma and wants to learn React. SkillBridge explains the match, lets them plan a session and keeps their conversation and reviews together.

[Open the live browser demo](https://skill-bridge-5g45.vercel.app/preview/index.html) · [Quick start](#run-the-app-locally) · [Browser demo](#try-the-browser-demo) · [How it works](#how-it-works) · [Deployment](#deployment) · [Tests](#tests)

## Try one exchange in two minutes

1. Open the [sample app](https://skill-bridge-5g45.vercel.app/preview/index.html) in two tabs of the same browser. Pick **Aarav** and **Priya**.
2. In **Messages**, choose the other person in each tab. Send a short message and watch it arrive.
3. As Aarav, open **Sessions → Schedule** and choose Priya. Pick a future time and enter a topic.
4. Accept the request in Priya’s tab. Both calendars update. Choose **Add to calendar** to download an iCalendar file.
5. Mark the session complete to unlock a peer review.

The [connected app](https://skill-bridge-5g45.vercel.app/) uses a separate account and PostgreSQL. [Check API health](https://skillswap-backend-r27s.onrender.com/api/health) if sign-in is slow.

| Where to try it | Identity | Data and transport |
| --- | --- | --- |
| Browser demo | Three sample profiles | Browser storage and cross-tab events |
| Local server | Disposable example accounts | PGlite and Socket.IO |
| Hosted app | Your registered account | PostgreSQL and Socket.IO |

## Run the app locally

Install **Node.js 22.12+ with npm**. From the repository root run the following, or double-click **Start-Demo.cmd** on Windows.

```sh
node local-demo/start.cjs
```

The launcher installs missing dependencies on first use, builds the frontend if necessary and starts Express, Socket.IO and an in-memory PostgreSQL database via PGlite. The first launch needs internet access for npm. Wait for the server address, then open [127.0.0.1:8080](http://127.0.0.1:8080). The server listens only on this machine. Use fictional data.

| Local demo account | Email | Demo password |
| --- | --- | --- |
| Aarav Patel | aarav.patel@example.com | password123 |
| Priya Sharma | priya.sharma@example.com | password123 |

1. Sign in as Aarav in a normal window. Use a private window for Priya so the two sessions stay separate.
2. Open **Matches** and check which skills each person offers. Send a message, then open the other inbox to see the message and unread count.
3. Request a future session. The recipient can accept it. Complete the accepted session to unlock feedback.
4. In **Collab Board**, try requesting a spot on another person's project. Switch to its owner to review the request.

Press **Ctrl+C** to stop. This demo resets its database and signing key on restart. Sign in again if needed. Run `node local-demo/start.cjs --build` after editing the frontend or reusing a build previously configured for another API.

## Try the browser demo

To run the UI without a database, build both frontends in the [skillswap](skillswap) directory.

```sh
cd skillswap
npm ci
npm run build
npm run preview
```

Open [the preview](http://localhost:4173/preview/index.html) using the port printed by Vite. Pick one of three fictional profiles. Open the same address in a second tab **in the same browser profile**, choose another person and use **Messages**. Each tab keeps its identity in session storage. The tabs share local demo records and use BroadcastChannel for events. **Switch profile** returns to the chooser. **Reset sample data** clears the example records for that browser.

This mode uses the same React screens with a [local data adapter](skillswap/src/services/showcase.mjs). It cannot contact real members or establish a server session. Use the local server above to demonstrate the API and live sockets.

## How it works

| Feature | Implementation and design choice |
| --- | --- |
| Skill matching | [Matching logic](skillswap-backend/utils/generateMatches.js) compares offers with wants in both directions. It trims spaces, ignores case and counts each label once per direction. The displayed score is a heuristic capped at 99. Removing a skill refreshes recommendations while preserving existing connections. |
| Chat and presence | [Socket.IO server](skillswap-backend/index.js) binds connections to a signed identity. [Messages](skillswap-backend/routes/messages.js) stores chat history and marks a conversation read only through the last incoming message shown. |
| Session lifecycle | [Sessions](skillswap-backend/routes/sessions.js) checks the requesting user, recipient and previous status before approving a change. Repeating completion cannot award another session. |
| Reviews | [Ratings](skillswap-backend/routes/ratings.js) requires a completed session with the other person and limits feedback to one review per direction for the pair. |
| Collaboration | [The board](skillswap-backend/routes/collabs.js) separates public project posts from private join requests. The owner makes the decision. |
| Help | [The assistant](skillswap-backend/routes/assistant.js) can use a server-side Gemini key. Without it or if the provider fails, the app uses built-in guidance. |

React 19, TypeScript, Vite, Tailwind CSS and Zustand power the frontend. Express handles HTTP requests, PostgreSQL stores records, and Socket.IO delivers live events. The frontend loads feature screens on demand.

## Scheduling across time zones

A time entered as 12 noon in Kolkata represents 06:30 UTC. The API checks the time, stores it in UTC and returns the same instant to both members. Each screen displays local time. A session change sends an ID to the participants, who reload their own session details. Focus and periodic refresh cover missed updates.

The [calendar exporter](skillswap/src/services/calendar.mjs) includes the topic, partner name, start and end in a private `.ics` file. Importing it adds a snapshot. It sends no invitations and does not sync later edits.

## Development with persistent PostgreSQL

Use a separate empty development database. Install dependencies with `npm ci` in each of `skillswap-backend` and `skillswap`. Create a local `skillswap-backend/.env` with your connection string and a randomly generated secret. Keep this file private.

```dotenv
PORT=8080
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/skillbridge_dev
JWT_SECRET=REPLACE_WITH_A_LONG_RANDOM_VALUE
JWT_EXPIRES_IN=7d
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
```

In `skillswap/.env.local`, set `VITE_API_URL=http://localhost:8080/api`. Run `npm run dev` in each directory in separate terminals. Visit the address printed by Vite. Check [API health](http://localhost:8080/api/health) if the page cannot connect.

The optional assistant uses `GEMINI_API_KEY` and `GEMINI_MODEL` on the server. Choose a model enabled for your account. When enabled, the request to Google includes the question, offered skills and up to eight previous assistant-chat turns. Private conversations between members stay outside that request. The server limits assistant calls to ten per minute per user per process.

## Deployment

- **Backend** — Set the service root to `skillswap-backend`, install with `npm ci` and run `npm start`. Configure a PostgreSQL database, a unique `JWT_SECRET`, `NODE_ENV=production` and the exact HTTPS frontend origin in `FRONTEND_URL`. The [Render blueprint](render.yaml) describes the services. Keep the API and database in the same region. [Database settings](skillswap-backend/database-options.js) require TLS for production by default, with an exception for certificate validation only on Render’s private Postgres hostnames. An explicit connection-string SSL mode takes precedence. Check your host’s plan and database expiry before storing important data.
- **Frontend** — Set the project root to `skillswap`. Build with `npm run build` and serve `dist`. Set `VITE_API_URL` to the HTTPS backend URL ending in `/api` **before building**. The default production value is `/api` for same-origin deployments. Forward Socket.IO traffic at `/socket.io/` and keep static files under `/preview/` ahead of SPA fallback routing.
- **Existing data** — Back up the database first. Startup creates missing tables, widens older avatar columns when needed and adds read tracking. Empty development and test databases receive sample records. Production skips this step. Review any demo accounts from previous deployments before allowing real users.
- **Scope** — Email and password sign-in is enabled. Social login and email recovery need a verified provider. Presence and rate limits are held in one process. Multi-instance deployments need shared state.

## Tests

Run these from the repository root after installing the frontend and backend dependencies.

```sh
node --test tests/assistant.test.cjs tests/showcase.test.mjs tests/database-options.test.cjs tests/calendar.test.mjs
```

For the integration suite, create a disposable, empty PostgreSQL database on localhost whose name ends in `_test`. Set `TEST_DATABASE_URL` to its connection URL. Leave port 18091 free.

```sh
node tests/integration.cjs
```

The [integration suite](tests/integration.cjs) starts the real API, opens multiple socket connections and checks registration, profile updates, matching, delivery, history, permissions, reviews and the assistant fallback. The assistant unit test substitutes a local provider response and does not require a paid key.

[MIT licence](LICENSE) · Rahul Sethi
