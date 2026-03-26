import React, { useState, useEffect } from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { BrowserRouter as Router, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { ReactQueryProvider } from './providers/ReactQueryProvider';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import IssueDetailModal from './components/IssueDetailModal';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import IssueList from './pages/IssueList';
import AsPage from './pages/AsPage';
import MeetingAgendas from './pages/MeetingAgendas';
import Internalizations from './pages/Internalizations';
import CmsAdminLayout from './components/CmsAdminLayout';
import CmsAdminOverview from './pages/CmsAdminOverview';
import CmsAdminUsersPage from './pages/CmsAdminUsersPage';
import CmsAdminIssuesPage from './pages/CmsAdminIssuesPage';
import NotFound from './pages/NotFound';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const { openIssueId, setOpenIssueId } = useApp();

  // 이메일 링크 ?issue=123 → 이슈 상세 모달 자동 오픈
  useEffect(() => {
    const issueParam = searchParams.get('issue');
    if (issueParam) {
      setOpenIssueId(issueParam);
      const next = new URLSearchParams(searchParams);
      next.delete('issue');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setOpenIssueId, setSearchParams]);

  const getPageTitle = () => {
    const path = window.location.pathname.replace('/cms', '') || '/dashboard';
    if (path === '/dashboard' || path === '/') return '대시보드';
    if (path === '/issues') return '이슈 목록';
    if (path === '/meetings') return '회의 안건';
    if (path === '/internalizations') return '완료된 이슈';
    if (path.startsWith('/admin/cms/issues')) return '전체 이슈 (CMS)';
    if (path.startsWith('/admin/cms/users')) return '사용자 관리 (CMS)';
    if (path.startsWith('/admin/cms')) return 'CMS 관리';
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
      {/* 전역 이슈 상세 모달 (알림 클릭 시 등) */}
      <IssueDetailModal
        issueId={openIssueId}
        isOpen={!!openIssueId}
        onClose={() => setOpenIssueId(null)}
      />
    </div>
  );
};

function App() {
  return (
    <>
    <ToastContainer position="bottom-right" autoClose={5000} hideProgressBar={false} newestOnTop style={{ zIndex: 99999 }} />
    <ReactQueryProvider>
      <AppProvider>
        <Router basename="/cms">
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

              {/* AS 전용 페이지: 사이드바·헤더 없음 */}
              <Route
                path="/as"
                element={
                  <ProtectedRoute>
                    <div className="min-h-screen bg-gray-50">
                      <AsPage />
                    </div>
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

              <Route
                path="/admin/cms"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <CmsAdminLayout />
                    </MainLayout>
                  </ProtectedRoute>
                }
              >
                <Route index element={<CmsAdminOverview />} />
                <Route path="users" element={<CmsAdminUsersPage />} />
                <Route path="issues" element={<CmsAdminIssuesPage />} />
              </Route>

              {/* 404 처리 - 인증 여부와 관계없이 표시 */}
              <Route path="*" element={<NotFound />} />
          </Routes>
        </Router>
      </AppProvider>
    </ReactQueryProvider>
    </>
  );
}

export default App;
