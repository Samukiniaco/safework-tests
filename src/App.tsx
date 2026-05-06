import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { PostsProvider } from "@/contexts/PostsContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { FollowProvider } from "@/contexts/FollowContext";
import { AnnouncementsProvider } from "@/contexts/AnnouncementsContext";
import Index from "./pages/Index";
import Plans from "./pages/Plans";
import FollowList from "./pages/FollowList";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Feed from "./pages/Feed";
import CreatePost from "./pages/CreatePost";
import SearchPage from "./pages/SearchPage";
import Notifications from "./pages/Notifications";
import NotificationPreferences from "./pages/NotificationPreferences";
import Profile from "./pages/Profile";
import EditProfile from "./pages/EditProfile";
import SettingsPage from "./pages/SettingsPage";
import UserProfile from "./pages/UserProfile";
import PostPage from "./pages/PostPage";
import NotFound from "./pages/NotFound";
import Admin from "./pages/Admin";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <AuthProvider>
        <PostsProvider>
          <FollowProvider>
          <AnnouncementsProvider>
          <NotificationProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/feed" element={<Feed />} />
                  <Route path="/create" element={<CreatePost />} />
                  <Route path="/search" element={<SearchPage />} />
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/settings/notifications" element={<NotificationPreferences />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/edit-profile" element={<EditProfile />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/user/:userId" element={<UserProfile />} />
                  <Route path="/post/:id" element={<PostPage />} />
                  <Route path="/plans" element={<Plans />} />
                  <Route path="/follows/:userId" element={<FollowList />} />
                  <Route path="/admin" element={<Admin />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </BrowserRouter>
            </TooltipProvider>
          </NotificationProvider>
          </AnnouncementsProvider>
          </FollowProvider>
        </PostsProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
