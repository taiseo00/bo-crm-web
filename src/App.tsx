import React, { useState } from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { AppProvider } from './context/AppContext';
import { ReactQueryProvider } from './lib/ReactQueryProvider';
import { store } from './store/store';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import IssueList from './pages/IssueList';
import MeetingAgendas from './pages/MeetingAgendas';
import Internalizations from './pages/Internalizations';
import UserManagement from './pages/UserManagement';
import SiteManagement from './pages/SiteManagement';
import NotFound from './pages/NotFound';
import { useApp } from './context/AppContext';

// 보호된 라우트 컴포넌트
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useApp();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

// 메인 레이아웃 컴포넌트
const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const getPageTitle = () => {
    const path = window.location.pathname.replace('/cms', '') || '/dashboard';
    if (path === '/dashboard' || path === '/') return '대시보드';
    if (path === '/issues') return '이슈 목록';
    if (path === '/meetings') return '회의 안건';
    if (path === '/internalizations') return '완료된 이슈';
    if (path.startsWith('/admin/users')) return '유저 관리';
    if (path.startsWith('/admin/site')) return '사이트 관리';
    return '대시보드';
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar isMobileOpen={sidebarOpen} onMobileClose={() => setSidebarOpen(false)} />
      <div className="flex-1 ml-0 md:ml-64 min-w-0">
        <Header title={getPageTitle()} onMenuClick={() => setSidebarOpen(true)} />
        <main className="pt-14 md:pt-16">{children}</main>
      </div>
    </div>
  );
};

function App() {
  return (
    <>
    <ToastContainer position="bottom-right" autoClose={5000} hideProgressBar={false} newestOnTop style={{ zIndex: 99999 }} />
    <ReactQueryProvider>
      <Provider store={store}>
        <Router basename="/cms">
          <AppProvider>
            <Routes>
              {/* 로그인 페이지 */}
              <Route path="/login" element={<LoginPage />} />

              {/* 보호된 라우트 */}
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Navigate to="/dashboard" replace />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Dashboard />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/issues"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <IssueList />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/meetings"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <MeetingAgendas />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/internalizations"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Internalizations />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              {/* 총괄 관리자 전용 라우트 */}
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <UserManagement />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/site"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <SiteManagement />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              {/* 404 처리 - 인증 여부와 관계없이 표시 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AppProvider>
        </Router>
      </Provider>
    </ReactQueryProvider>
    </>
  );
}

export default App;
