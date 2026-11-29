# PulseWorks-AI

PulseWorks-AI is a React + Tailwind CSS + shadcn/ui operations workspace application built with Vite.

## Completed Tasks

1. **Task 1 — GitHub Setup & Dynamic System Banner** ([SystemBanner.jsx](src/components/SystemBanner.jsx))
   - Displays `PulseWorks-AI`, runtime environment, conditional status banners (`Operational`, `Degraded`, `Maintenance`), and a live updating clock.
2. **Task 2 — Landing, Login & Registration Pages** ([LandingPage.jsx](src/pages/LandingPage.jsx), [LoginPage.jsx](src/pages/LoginPage.jsx), [RegisterPage.jsx](src/pages/RegisterPage.jsx))
   - Responsive navigation bar ([Navbar.jsx](src/components/Navbar.jsx)) with the checklist logo ([AppLogo.jsx](src/components/AppLogo.jsx)), hero/feature cards, and `shadcn/ui` (`Card`, `Input`, `Label`, `Button`, `Badge`) authentication views.
3. **Tasks 3 & 4 — Create New Task Form (React Hook Form + Zod)** ([CreateTaskForm.jsx](src/components/CreateTaskForm.jsx), [TasksPage.jsx](src/pages/TasksPage.jsx), [taskSchema.js](src/lib/taskSchema.js))
   - Task creation at `/tasks` using `register()`, `handleSubmit()`, `zodResolver(taskSchema)`, field-level error messages, and console logging on valid submit.
4. **Task 5 — Client-Side Routing (`react-router-dom`)** ([App.jsx](src/App.jsx))
   - Seamless navigation across `/`, `/dashboard`, `/tasks`, `/login`, and `/register`.
5. **Task 6 — Axios Setup & Mock API Integration** ([api.js](src/lib/api.js), [DashboardPage.jsx](src/pages/DashboardPage.jsx))
   - Configured Axios client (`apiClient`) integrating `/todos` and `/users` mock REST endpoints with loading skeletons, error/retry handling, and interactive completion toggles.

## Scripts

```bash
npm install
npm run dev
npm run lint
npm run build
```
