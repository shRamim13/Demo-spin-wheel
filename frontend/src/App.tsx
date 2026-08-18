import { App as AntApp, ConfigProvider, theme } from 'antd';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SessionProvider } from './store/SessionContext';
import AppShell from './layout/AppShell';
import WheelPage from './pages/WheelPage';
import RewardsPage from './pages/RewardsPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: '#f5a623',
          colorInfo: '#f5a623',
          colorBgBase: '#070b16',
          borderRadius: 12,
          fontFamily: "'Poppins', 'Segoe UI', sans-serif",
          colorText: '#e8eefc',
          colorTextSecondary: '#93a3c4',
        },
        components: {
          Card: { colorBgContainer: 'rgba(13,20,40,0.55)' },
          Table: { colorBgContainer: 'transparent', headerBg: 'rgba(70,90,140,0.18)' },
          Modal: { contentBg: '#0d1428', headerBg: '#0d1428' },
        },
      }}
    >
      <AntApp>
        <SessionProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/" element={<WheelPage />} />
                <Route path="/rewards" element={<RewardsPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </SessionProvider>
      </AntApp>
    </ConfigProvider>
  );
}