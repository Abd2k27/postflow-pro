import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ComposerProvider } from "@/components/composer/ComposerContext";
import Index from "./pages/Index";
import Landing from "./pages/Landing";
import Compose from "./pages/Compose";
import Create from "./pages/Create";
import Community from "./pages/Community";
import PostHistory from "./pages/PostHistory";
import PostDetail from "./pages/PostDetail";
import ConnectedAccounts from "./pages/ConnectedAccounts";
import MediaLibrary from "./pages/MediaLibrary";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Onboarding from "./pages/Onboarding";
import Terms from "./pages/Terms";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import DataDeletion from "./pages/DataDeletion";
import NotFound from "./pages/NotFound";
import Join from "./pages/Join";
import PublicBioPage from "./pages/BioPage";
import ShortLink from "./pages/ShortLink";
import Insights from "./pages/Insights";
import Autolists from "./pages/Autolists";
import ToPublish from "./pages/ToPublish";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <WorkspaceProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ComposerProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/data-deletion" element={<DataDeletion />} />
            <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
            <Route path="/dashboard" element={<ProtectedRoute><Index /></ProtectedRoute>} />
            <Route path="/compose" element={<ProtectedRoute><Compose /></ProtectedRoute>} />
            <Route path="/create" element={<ProtectedRoute><Create /></ProtectedRoute>} />
            <Route path="/community" element={<ProtectedRoute><Community /></ProtectedRoute>} />
            <Route path="/history" element={<ProtectedRoute><PostHistory /></ProtectedRoute>} />
            <Route path="/post/:id" element={<ProtectedRoute><PostDetail /></ProtectedRoute>} />
            <Route path="/accounts" element={<ProtectedRoute><ConnectedAccounts /></ProtectedRoute>} />
            <Route path="/media" element={<ProtectedRoute><MediaLibrary /></ProtectedRoute>} />
            <Route path="/insights" element={<ProtectedRoute><Insights /></ProtectedRoute>} />
            <Route path="/autolists" element={<ProtectedRoute><Autolists /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            <Route path="/to-publish" element={<ProtectedRoute><ToPublish /></ProtectedRoute>} />
            <Route path="/publish/:id" element={<ProtectedRoute><ToPublish /></ProtectedRoute>} />
            <Route path="/join/:token" element={<Join />} />
            <Route path="/bio/:slug" element={<PublicBioPage />} />
            <Route path="/l/:code" element={<ShortLink />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </ComposerProvider>
        </BrowserRouter>
      </TooltipProvider>
      </WorkspaceProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
