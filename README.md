# CampusSathi AI

CampusSathi AI is a student-focused campus companion built for HackVerse 2026. It includes a Gemini-powered study chat, complaint analysis, study-note generation, and personalized career guidance. Complaint records, chat history, theme preference, and activity are stored in the browser's LocalStorage; the server does not save student records.

## Requirements

- Node.js 20 or newer
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and add your API key:

   ```env
   GEMINI_API_KEY=your_actual_api_key
   PORT=3000
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

   Keep `.env` private; it is excluded from Git. The Gemini key is read only by the backend and is never sent to the browser.

3. Start the server:

   ```bash
   npm start
   ```

4. Open [http://localhost:3000](http://localhost:3000).

For development with automatic server restarts, run `npm run dev`.

## Tests

Run `npm test` for HTTP smoke tests covering the served app, input validation, and clear missing-key errors. These tests deliberately do not call Gemini; to verify generated answers end to end, configure a valid API key and try each feature in the app.

## What is included

- **Study assistant:** Ask academic questions in English or Hindi, with recent conversation context.
- **Campus complaints:** Submit an issue; Gemini suggests its category, urgency, summary, and a practical next step. View reports and mark them resolved.
- **Smart notes:** Generate structured, simple-English notes and exam questions for a chosen topic and study level.
- **Career guidance:** Receive career-path suggestions and a staged learning roadmap tailored to interests and skills.
- **Dashboard:** Complaint totals, pending and resolved counts, and recent AI activity.
- **Experience:** Responsive navigation, dark/light theme, loading/error states, and browser-local data.

## API

- `POST /api/chat` — `{ "message": "...", "language": "English", "history": [] }`
- `POST /api/complaints/analyze` — `{ "title": "...", "description": "...", "category": "Auto-detect" }`
- `POST /api/notes` — `{ "subject": "...", "topic": "...", "level": "College" }`
- `POST /api/career` — `{ "interests": "...", "skills": "...", "goals": "..." }`

All AI endpoints use the official `@google/genai` SDK on the server. They validate input, return clear configuration/service errors, and are rate-limited. Gemini responses can be inaccurate; verify important academic, campus, and career information.

## Data and deployment notes

LocalStorage is a prototype-only storage choice: records stay in the current browser and are not shared with campus staff or other students. For a production deployment, replace it with an authenticated, access-controlled database and add campus complaint workflows before treating a report as officially submitted. Serve the app over HTTPS and configure appropriate request limits and monitoring.
