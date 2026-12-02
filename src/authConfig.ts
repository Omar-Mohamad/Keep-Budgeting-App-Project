import { Configuration, LogLevel } from "@azure/msal-browser";

export const msalConfig: Configuration = {
  auth: {
    clientId: "00f58f30-d89d-425b-94f6-04b7fe5bcde1",
    authority: "https://login.microsoftonline.com/common",
    redirectUri: window.location.origin,
    postLogoutRedirectUri: window.location.origin,
  },
  cache: {
    cacheLocation: "localStorage",
  },
  system: {
    loggerOptions: {
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) return;
        switch (level) {
          case LogLevel.Error:
            console.error(message);
            return;
          case LogLevel.Warning:
            console.warn(message);
            return;
          case LogLevel.Info:
            if (import.meta.env.DEV) console.info(message);
            return;
          case LogLevel.Verbose:
            if (import.meta.env.DEV) console.debug(message);
            return;
        }
      },
    },
  },
};

export const graphScopes = {
  scopes: ["User.Read", "Files.ReadWrite.AppFolder"],
  prompt: "select_account",
};