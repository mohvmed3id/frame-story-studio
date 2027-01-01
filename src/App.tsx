import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { UserProvider } from './context/UserContext';
import { ConnectLetterboxdModal } from './components/ConnectLetterboxdModal';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { EditorPage } from './pages/EditorPage';
import { SettingsPage } from './pages/SettingsPage';
import { ConnectPage } from './pages/ConnectPage';

export default function App() {
  return (
    <ToastProvider>
      <UserProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/editor" element={<EditorPage />} />
            <Route path="/editor/:designId" element={<EditorPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/connect" element={<ConnectPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ConnectLetterboxdModal />
        </BrowserRouter>
      </UserProvider>
    </ToastProvider>
  );
}
