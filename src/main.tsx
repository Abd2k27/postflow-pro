import "./i18n";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { registerServiceWorker } from "./lib/push";

createRoot(document.getElementById("root")!).render(<App />);

// Publish reminders arrive through the service worker (web push)
if (import.meta.env.PROD) void registerServiceWorker();
