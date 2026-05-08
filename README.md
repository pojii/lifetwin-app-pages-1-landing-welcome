# LifeTwin Health Dashboard

Next.js dashboard created from `lifetwin-input-fields.md`.

## Run

Install dependencies first:

```bash
npm install
```

Start the dev server:

```bash
npm run dev
```

Open `http://localhost:3000`.

Seed demo wearable baselines for Arin, Mali, and Kiet:

```bash
npm run seed:demo
```

The seed is repeatable. It only replaces prior `demo-seed` wearable samples and keeps real form submissions.

## MongoDB Backend

Set local MongoDB connection:

```bash
cp .env.example .env.local
```

Default URI:

```bash
MONGODB_URI=mongodb://127.0.0.1:27017/lifetwin
```

Install MongoDB on Windows when needed:

```powershell
winget install MongoDB.Server
```

Backend routes:

- `GET /api/people`
- `POST /api/people`
- `GET /api/wearable-samples?personId=...`
- `POST /api/wearable-samples`
- `GET /api/check-ins?personId=...`
- `POST /api/check-ins`
- `GET /api/recommendations?personId=...`
- `POST /api/recommendations`

MVC structure:

- `app/page.tsx`: view layer for the dashboard UI
- `app/api/**/route.ts`: Next.js route layer; delegates to controllers only
- `controllers/*.controller.ts`: request handling and response shape
- `models/*.ts`: Mongoose schemas and MongoDB collections
- `lib/mongodb.ts`: Mongoose connection cache

Core collections:

- `people`: profile, required wearable status, baseline status
- `wearablesamples`: sleep, HRV, RHR, steps, activity, BP context
- `checkins`: section 2 general health, section 3 mental health, transcript, extracted fields, missing fields
- `recommendations`: generated micro-actions, action response, completed status, reject reason for action generation learning

## Pages

- Overview readiness and drift summary
- Wearable body signals against personal baseline
- Daily check-in context
- Voice check-in extraction preview
- Micro-action and outcome learning loop
