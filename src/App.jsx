import { Navigate, Route, Routes } from "react-router-dom";

import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import ScrollManager from "./components/ScrollManager.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AdminRoute from "./components/AdminRoute.jsx";
import CoachRoute from "./components/CoachRoute.jsx";

// import HomePage from "./pages/HomePage.jsx";
import HomePage from "./pages/HomePageNew.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import CourtsPage from "./pages/CourtsPage.jsx";
import CourtDetailsPage from "./pages/CourtDetailsPage.jsx";
import RankingsPage from "./pages/RankingsPage.jsx";
import PlayerProfilePage from "./pages/PlayerProfilePage.jsx";
import TournamentsPage from "./pages/TournamentsPage.jsx";
import TournamentDetailsPage from "./pages/TournamentDetailsPage.jsx";
import TournamentRegisterPage from "./pages/TournamentRegisterPage.jsx";
import TournamentTeamRegisterPage from "./pages/TournamentTeamRegisterPage.jsx";
import MyTournamentRegistrationsPage from "./pages/MyTournamentRegistrationsPage.jsx";

import AboutPage from "./pages/AboutPage.jsx";
import ContactPage from "./pages/ContactPage.jsx";
import AdminDashboardPage from "./pages/AdminDashboardPage.jsx";
import AdminDeniedPage from "./pages/AdminDeniedPage.jsx";
import AdminCoachesPage from "./pages/AdminCoachesPage.jsx";
import AdminCourtsPage from "./pages/AdminCourtsPage.jsx";
import AdminTrainingRegistrationsPage from "./pages/AdminTrainingRegistrationsPage.jsx";
import AdminTournamentsPage from "./pages/AdminTournamentsPage.jsx";
import AdminTournamentDetailPage from "./pages/AdminTournamentDetailPage.jsx";
import CoachDashboardPage from "./pages/CoachDashboardPage.jsx";
import CoachAttendancePage from "./pages/CoachAttendancePage.jsx";
import TrainingSportDetailsPage from "./pages/TrainingSportDetailsPage.jsx";
import CoachProfilePage from "./pages/CoachProfilePage.jsx";
import TrainingRegistrationPage from "./pages/TrainingRegistrationPage.jsx";
import UserProfilePage from "./pages/UserProfilePage.jsx";
import AdminUsersPage from "./pages/AdminUsersPage.jsx";
import NotificationsPage from "./pages/NotificationsPage.jsx";
import VenuesListPage from "./pages/VenuesListPage.jsx";
import VenueDetailsPage from "./pages/VenueDetailsPage.jsx";

export default function App() {
  return (
    <>
      <ScrollManager />
      <Navbar />

      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/courts" element={<CourtsPage />} />
          <Route path="/courts/:courtId" element={<CourtDetailsPage />} />

          {/* Venues: static types are matched before the dynamic :type/:id. */}
          <Route path="/venues" element={<Navigate to="/" replace />} />
          <Route path="/venues/cafes" element={<VenuesListPage type="cafes" />} />
          <Route
            path="/venues/restaurants"
            element={<VenuesListPage type="restaurants" />}
          />
          <Route
            path="/venues/sportswear"
            element={<VenuesListPage type="sportswear" />}
          />
          <Route path="/venues/:type" element={<VenuesListPage />} />
          <Route path="/venues/:type/:id" element={<VenueDetailsPage />} />

          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route
            path="/tournaments/my-registrations"
            element={
              <ProtectedRoute>
                <MyTournamentRegistrationsPage />
              </ProtectedRoute>
            }
          />

          <Route path="/rankings" element={<RankingsPage />} />

          <Route
            path="/players/:id"
            element={<PlayerProfilePage />}
          />
          <Route path="/tournaments/:slug" element={<TournamentDetailsPage />} />
          <Route
            path="/tournaments/:slug/register"
            element={
              <ProtectedRoute>
                <TournamentRegisterPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tournaments/:slug/register-team"
            element={
              <ProtectedRoute>
                <TournamentTeamRegisterPage />
              </ProtectedRoute>
            }
          />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/admin-denied" element={<AdminDeniedPage />} />

          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <UserProfilePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/coach"
            element={
              <CoachRoute>
                <CoachDashboardPage />
              </CoachRoute>
            }
          />

          <Route
            path="/coach/attendance"
            element={
              <CoachRoute>
                <CoachAttendancePage />
              </CoachRoute>
            }
          />

          {/* يبدأ مسار التدريب من صفحة الملاعب. */}
          <Route path="/training" element={<Navigate to="/courts" replace />} />
          <Route path="/training/coaches/:coachId" element={<CoachProfilePage />} />
          <Route path="/training/:sportId" element={<TrainingSportDetailsPage />} />

          <Route
            path="/training/register/:sportId"
            element={
              <ProtectedRoute>
                <TrainingRegistrationPage />
              </ProtectedRoute>
            }
          />

          <Route path="/training-registration" element={<Navigate to="/courts" replace />} />

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminDashboardPage />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/users"
            element={
              <AdminRoute>
                <AdminUsersPage />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/courts"
            element={
              <AdminRoute>
                <AdminCourtsPage />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/coaches"
            element={
              <AdminRoute>
                <AdminCoachesPage />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/training-registrations"
            element={
              <AdminRoute>
                <AdminTrainingRegistrationsPage />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/tournaments"
            element={
              <AdminRoute>
                <AdminTournamentsPage />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/tournaments/:id"
            element={
              <AdminRoute>
                <AdminTournamentDetailPage />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/users/:userId"
            element={
              <AdminRoute>
                <UserProfilePage />
              </AdminRoute>
            }
          />

         
          

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <Footer />
    </>
  );
}
