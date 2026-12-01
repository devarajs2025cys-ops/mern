# PulseWorks-AI

PulseWorks-AI is a full-stack MERN workspace application (MongoDB + Mongoose, Express, React 19, Tailwind CSS, shadcn/ui).

## Completed Tasks

1. **Task 1 — GitHub Setup & Dynamic System Banner** ([SystemBanner.jsx](src/components/SystemBanner.jsx))
   - Displays `PulseWorks-AI`, runtime environment, live MongoDB health indicator, conditional status banners (`Operational`, `Degraded`, `Maintenance`), and clock.
2. **Task 2 — Landing, Login & Registration Pages** ([LandingPage.jsx](src/pages/LandingPage.jsx), [LoginPage.jsx](src/pages/LoginPage.jsx), [RegisterPage.jsx](src/pages/RegisterPage.jsx))
   - Responsive navigation bar ([Navbar.jsx](src/components/Navbar.jsx)) with checklist logo ([AppLogo.jsx](src/components/AppLogo.jsx)), `shadcn/ui` auth forms connected to `/api/auth/login` and `/api/auth/register`.
3. **Tasks 3 & 4 — Create New Task Form (React Hook Form + Zod)** ([CreateTaskForm.jsx](src/components/CreateTaskForm.jsx), [TasksPage.jsx](src/pages/TasksPage.jsx), [taskSchema.js](src/lib/taskSchema.js))
   - Form validation via `zodResolver(taskSchema)`, browser console logging, and persistence to MongoDB via `POST /api/tasks`.
4. **Task 5 — Client-Side Routing (`react-router-dom`)** ([App.jsx](src/App.jsx))
   - Seamless client-side routing across `/`, `/dashboard`, `/tasks`, `/login`, and `/register`.
5. **Task 6 — Axios Setup & MongoDB API Integration** ([api.js](src/lib/api.js), [DashboardPage.jsx](src/pages/DashboardPage.jsx), [backend/server.js](backend/server.js))
   - Configured Axios client (`/api` proxied to Express on port `5000`) connected to MongoDB via Mongoose ([dbConfig.js](backend/config/dbConfig.js)).
   - Includes automatic in-memory MongoDB fallback (`ENABLE_IN_MEMORY_FALLBACK=true`) and initial seeding when no local `mongod` is running.

## Scripts

```bash
# Install backend dependencies (once)
npm --prefix backend install

# Run both Express MongoDB API (port 5000) and Vite React UI (port 5173)
npm run dev:all

# Individual commands
npm run dev:backend
npm run dev
npm run seed
npm test
npm run lint
npm run build
```

Configure `backend/.env` (`MONGODB_URI`) to point to a local `mongod` instance or MongoDB Atlas cluster.
