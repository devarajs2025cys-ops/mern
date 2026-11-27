import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import SystemBanner from '@/components/SystemBanner';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import LandingPage from '@/pages/LandingPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import SocialFeedPage from '@/pages/SocialFeedPage';
import TasksPage from '@/pages/TasksPage';

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-svh flex-col bg-slate-50 text-slate-900">
        <SystemBanner appName="PulseWorks-AI" />
        <Navbar />
        <div className="flex-1">
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/feed" element={<SocialFeedPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
        <Footer />
      </div>
    </BrowserRouter>
  );
}
