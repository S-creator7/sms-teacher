import { BrowserRouter as Router, Routes, Route, useLocation, Navigate,useNavigate } from "react-router-dom";
import { useState, useEffect, useContext } from "react";
import Provider, { UserContext } from "./components/Provider";
import Loader from "./components/loader";
import { Toaster } from "react-hot-toast";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import Curriculum from "./pages/Curriculum";
import CurriculumDetail from "./pages/CurriculumDetail";
import ChapterTopics from "./pages/ChapterTopics";
import SessionManage from "./pages/SessionManage";
import UserProfile from "./pages/UserProfile"
import Timetable from "./pages/Timetable";
import Attendance from "./pages/Attendance";
import Exams from "./pages/Exams";
import ExamResults from "./pages/ExamResults";
import ExamResultDetail from "./pages/ExamResultDetail";
import ExamResultEntry from "./pages/ExamResultEntry";
import Reports from "./pages/Reports";
import Leave from "./pages/Leave";
import HouseAllocation from "./pages/HouseAllocation";
import Posh from "./pages/Posh";
import Assignments from "./pages/Assignments";
import Activities from "./pages/Activities";
import Homework from "./pages/Homework";
import MyAttendance from "./pages/MyAttendance";
import OnlineMeetings from "./pages/OnlineMeetings";
import StaffMeetings from "./pages/StaffMeetings";
import Chat from "./pages/Chat";
import ChatLayout from "./pages/Chat/ChatLayout";
import TicketList from "./pages/Tickets/TicketList";
import TicketCreate from "./pages/Tickets/TicketCreate";
import TicketDetails from "./pages/Tickets/TicketDetails";
import TicketAnalytics from "./components/Tickets/TicketAnalytics";
import Events from "./pages/Events";
import Certificates from "./pages/Certificates";
import Transport from "./pages/Transport";
import HrmsDashboard from "./pages/HRMS/HrmsDashboard";
import HrmsProfile from "./pages/HRMS/HrmsProfile";
import HrmsPayroll from "./pages/HRMS/HrmsPayroll";
import HrmsCpd from "./pages/HRMS/HrmsCpd";
import HrmsAppraisal from "./pages/HRMS/HrmsAppraisal";
import HrmsAssets from "./pages/HRMS/HrmsAssets";
import HrmsAttendance from "./pages/HRMS/HrmsAttendance";
import HrmsLeaves from "./pages/HRMS/HrmsLeaves";
import HrmsHouses from "./pages/HRMS/HrmsHouses";

function AppContent() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const location = useLocation();
  const navigate = useNavigate();

useEffect(() => {
  const checkSession = () => {
    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      const payload = JSON.parse(atob(token.split(".")[1]));

      if (payload.exp && payload.exp * 1000 <= Date.now()) {
        localStorage.removeItem("token");
        localStorage.removeItem("access_token");
        navigate("/login", { replace: true });
      }
    } catch (error) {
      // Non-JWT token: expiry must be handled by the API response.
    }
  };

  checkSession();

  return () => {};

  return () => clearInterval(interval);
}, [navigate]);
  const { loading } = useContext(UserContext);

  const hideSidebar = ["/", "/login"].includes(location.pathname);
  const isChat = location.pathname === "/chat";

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 1024px)");

    const handleResize = () => {
      setIsMobile(mediaQuery.matches);
      if (!mediaQuery.matches) {
        setIsSidebarOpen(true);
      } else {
        setIsSidebarOpen(false);
      }
    };

    mediaQuery.addEventListener("change", handleResize);
    handleResize();

    return () => mediaQuery.removeEventListener("change", handleResize);
  }, []);

  // Simple route guards
  const isAuthed = Boolean(localStorage.getItem("token"));

  const ProtectedRoute = ({ children }) => {
    return isAuthed ? children : <Navigate to="/login" replace />;
  };

  const PublicRoute = ({ children }) => {
    return isAuthed ? <Navigate to="/dashboard" replace /> : children;
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-100">
      <Toaster position="top-center" />
      <ToastContainer position="top-center" autoClose={2500} hideProgressBar={false} newestOnTop closeOnClick pauseOnHover theme="colored" />
      {loading && <Loader />}

      {!hideSidebar && (
        <Header toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} />
      )}

      <div className="flex w-full relative">
        {!hideSidebar && (
          <Sidebar
            isSidebarOpen={isSidebarOpen}
            isMobile={isMobile}
            toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
            closeSidebar={() => setIsSidebarOpen(false)}
          />
        )}

        <main
          className={`grow transition-all duration-300 min-w-0 ${!hideSidebar ? 'pt-14' : ''}`}
          style={{
            marginLeft: isMobile ? 0 : (!isSidebarOpen ? 0 : 256),
            width: isMobile ? '100%' : (!isSidebarOpen ? '100%' : 'calc(100% - 256px)'),
            minHeight: 'calc(100vh - 56px)',
          }}
        >
          <div className={isChat ? "p-0 h-full" : "p-0"}>
            <Routes>
              <Route
                path="/"
                element={
                  <PublicRoute>
                    <Login />
                  </PublicRoute>
                }
              />
              <Route
                path="/login"
                element={
                  <PublicRoute>
                    <Login />
                  </PublicRoute>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/timetable"
                element={
                  <ProtectedRoute>
                    <Timetable />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/attendance"
                element={
                  <ProtectedRoute>
                    <Attendance />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-attendance"
                element={
                  <ProtectedRoute>
                    <MyAttendance />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/curriculum"
                element={
                  <ProtectedRoute>
                    <Curriculum />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/curriculum/detail/:subjectId"
                element={
                  <ProtectedRoute>
                    <CurriculumDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/curriculum/chapter/:moduleId"
                element={
                  <ProtectedRoute>
                    <ChapterTopics />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sessions"
                element={
                  <ProtectedRoute>
                    <SessionManage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/exams"
                element={
                  <ProtectedRoute>
                    <Exams />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/assignments"
                element={
                  <ProtectedRoute>
                    <Assignments />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/online-meetings"
                element={
                  <ProtectedRoute>
                    <OnlineMeetings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/staff-meetings"
                element={
                  <ProtectedRoute>
                    <StaffMeetings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/activities"
                element={
                  <ProtectedRoute>
                    <Activities />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/homework"
                element={
                  <ProtectedRoute>
                    <Homework />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/exams/:schedulerId/entry"
                element={
                  <ProtectedRoute>
                    <ExamResultEntry />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/results"
                element={
                  <ProtectedRoute>
                    <ExamResults />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/results/:schedulerId"
                element={
                  <ProtectedRoute>
                    <ExamResultDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute>
                    <Reports />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student-leaves"
                element={
                  <ProtectedRoute>
                    <Leave />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/house-allocation"
                element={
                  <ProtectedRoute>
                    <HouseAllocation />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/posh"
                element={
                  <ProtectedRoute>
                    <Posh />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/chat"
                element={
                  <ProtectedRoute>
                    <ChatLayout />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/user-profile/*"
                element={
                  <ProtectedRoute>
                    <UserProfile />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tickets"
                element={
                  <ProtectedRoute>
                    <TicketList />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/tickets/create"
                element={
                  <ProtectedRoute>
                    <TicketCreate />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/tickets/:ticketId"
                element={
                  <ProtectedRoute>
                    <TicketDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ticket-analytics"
                element={
                  <ProtectedRoute>
                    <TicketAnalytics />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/events"
                element={
                  <ProtectedRoute>
                    <Events />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/certificates"
                element={
                  <ProtectedRoute>
                    <Certificates />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/transport/*"
                element={
                  <ProtectedRoute>
                    <Transport />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/dashboard"
                element={
                  <ProtectedRoute>
                    <HrmsDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/profile"
                element={
                  <ProtectedRoute>
                    <HrmsProfile />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/attendance"
                element={
                  <ProtectedRoute>
                    <HrmsAttendance />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/leaves"
                element={
                  <ProtectedRoute>
                    <HrmsLeaves />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/payroll"
                element={
                  <ProtectedRoute>
                    <HrmsPayroll />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/cpd"
                element={
                  <ProtectedRoute>
                    <HrmsCpd />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/appraisal"
                element={
                  <ProtectedRoute>
                    <HrmsAppraisal />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/assets"
                element={
                  <ProtectedRoute>
                    <HrmsAssets />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/houses"
                element={
                  <ProtectedRoute>
                    <HrmsHouses />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hrms/houses"
                element={<Navigate to="/houses" replace />}
              />

            </Routes>
          </div>
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <Provider>
      <Router>
        <AppContent />
      </Router>
    </Provider>
  );
}

export default App;