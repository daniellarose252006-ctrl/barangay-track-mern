# Barangay Track (MERN)

Residents report problems (streetlights, noise, garbage/drainage, safety) and get live updates. Barangay staff manage reports and broadcast announcements.

## Requirements

- Node.js 18 or newer
- MongoDB running locally (MongoDB Community Server) or a MongoDB Atlas connection string

## Setup

### 1. Backend

```bash
cd backend
npm install
```

Edit `backend/.env`:

```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/barangay_track
JWT_SECRET=put_a_long_random_string_here
CLIENT_URL=http://localhost:5173
```

For MongoDB Atlas, replace `MONGO_URI` with your Atlas connection string.

Seed the demo accounts, then start the API:

```bash
npm run seed
npm run dev
```

The API runs at http://localhost:5000 (health check: http://localhost:5000/api/health).

**No MongoDB installed?** Run this instead of `npm run seed` and `npm run dev`:

```bash
npm run dev:memory
```

It starts a temporary built-in MongoDB, creates the demo accounts, and runs the API. Data is erased when you stop it (Ctrl+C). The first run downloads the MongoDB binary, so it can take a minute.

### 2. Frontend (in a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Demo accounts (created by `npm run seed`)

| Role     | Email                    | Password       |
| -------- | ------------------------ | -------------- |
| Staff    | admin@barangaytrack.ph   | Password123!   |
| Resident | juan@resident.ph         | Password123!   |

Staff log in through the "Barangay Staff" tab; residents use the "Resident" tab or create an account.

## Notes

- `npm run seed` only adds the demo accounts if they don't exist yet; it doesn't delete existing data.
- Change `JWT_SECRET` before deploying anywhere public.
