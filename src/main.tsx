import React from "react";
import ReactDOM from "react-dom/client";
import { ErrorBoundary } from "./components/ErrorBoundary";
import {
  PublicClientApplication,
  EventType,
  type AuthenticationResult,
} from "@azure/msal-browser";
import { MsalProvider } from "@azure/msal-react";
import { msalConfig } from "./authConfig";
import { I18nProvider } from "./i18n";
import App from "./App";
import "./index.css";

const msalInstance = new PublicClientApplication(msalConfig);

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(
        () => reject(new Error(`${label} timed out after ${ms}ms`)),
        ms,
      ),
    ),
  ]);
}

async function bootstrap() {
  let redirectError: string | null = null;

  try {
    await withTimeout(msalInstance.initialize(), 4000, "MSAL initialize");

    const response = await withTimeout(
      msalInstance.handleRedirectPromise(),
      4000,
      "MSAL redirect",
    );
    if (response?.account) {
      msalInstance.setActiveAccount(response.account);
    } else {
      const accounts = msalInstance.getAllAccounts();
      if (accounts.length > 0) {
        msalInstance.setActiveAccount(accounts[0]);
      }
    }

    msalInstance.addEventCallback((event) => {
      if (event.eventType === EventType.LOGIN_SUCCESS && event.payload) {
        const payload = event.payload as AuthenticationResult;
        if (payload.account) {
          msalInstance.setActiveAccount(payload.account);
        }
      }
    });
  } catch (error: unknown) {
    console.error("MSAL bootstrap failed:", error);
    const err = error as { errorCode?: string; message?: string };
    redirectError = err.errorCode || err.message || "login_failed";
  }

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <MsalProvider instance={msalInstance}>
          <I18nProvider>
            <App initialAuthError={redirectError} />
          </I18nProvider>
        </MsalProvider>
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

bootstrap();

if ("serviceWorker" in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          reg.update();
          window.addEventListener("online", () => reg.update());
        })
        .catch((err) => {
          console.warn("Service worker registration failed:", err);
        });
    });
  } else {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      for (const reg of regs) reg.unregister();
    });
  }
}
