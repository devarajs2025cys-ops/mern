# PulseWorks-AI

PulseWorks-AI is a React + Tailwind CSS + shadcn/ui operations workspace application built with Vite.

## Implemented Features

1. **Dynamic System Banner** ([SystemBanner.jsx](src/components/SystemBanner.jsx))
   - Displays `PulseWorks-AI`, runtime environment, conditional status banners (`Operational`, `Degraded`, `Maintenance`), and a live updating date/time clock.
2. **Landing, Login & Registration Pages** ([LandingPage.jsx](src/pages/LandingPage.jsx), [LoginPage.jsx](src/pages/LoginPage.jsx), [RegisterPage.jsx](src/pages/RegisterPage.jsx))
   - Responsive navigation bar ([Navbar.jsx](src/components/Navbar.jsx)) with the PulseWorks-AI checklist logo ([AppLogo.jsx](src/components/AppLogo.jsx)), hero section, feature cards, and consistent `shadcn/ui` (`Card`, `Input`, `Label`, `Button`, `Badge`) authentication views.
3. **Create New Task Form with React Hook Form + Zod Validation** ([CreateTaskForm.jsx](src/components/CreateTaskForm.jsx), [TasksPage.jsx](src/pages/TasksPage.jsx), [taskSchema.js](src/lib/taskSchema.js))
   - Task management studio (`/tasks`) using `register()`, `handleSubmit()`, `zodResolver(taskSchema)`, field-level validation error messages, console logging on valid submit, and live session task queue.

## Scripts

```bash
npm install
npm run dev
npm run lint
npm run build
```
