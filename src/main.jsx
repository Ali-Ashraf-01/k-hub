import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";

import { LanguageProvider } from "./context/LanguageContext.jsx";
import { UserProfileProvider } from "./context/UserProfileContext.jsx";
import { NotificationProvider } from "./context/NotificationContext.jsx";
import { CatalogProvider } from "./context/CatalogContext.jsx";
import { TournamentProvider } from "./context/TournamentContext.jsx";
import "./design-tokens.css";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <NotificationProvider>
            <CatalogProvider>
              <TournamentProvider>
                <UserProfileProvider>
                  <App />
                </UserProfileProvider>
              </TournamentProvider>
            </CatalogProvider>
          </NotificationProvider>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>
);
