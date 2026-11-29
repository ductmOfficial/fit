import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";
import { queryClient } from "./db/queries";
import { registerServiceWorker } from "./lib/pwa";
import { createAppRouter } from "./routes";

const root = document.getElementById("root");
if (!root) throw new Error("#root not found");

createRoot(root).render(
  <StrictMode>
    <App router={createAppRouter()} queryClient={queryClient} />
  </StrictMode>,
);

registerServiceWorker();
