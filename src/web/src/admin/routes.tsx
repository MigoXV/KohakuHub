import { lazy } from "react";
import { Route } from "react-router-dom";
import { NavigationProvider } from "@shared/router";
import { AdminGate } from "./layout";
const Page0 = lazy(() => import("./pages/DatabaseViewer.jsx"));
const Page1 = lazy(() => import("./pages/QuotaOverview.jsx"));
const Page2 = lazy(() => import("./pages/commits.jsx"));
const Page3 = lazy(() => import("./pages/fallback-sources.jsx"));
const Page4 = lazy(() => import("./pages/index.jsx"));
const Page5 = lazy(() => import("./pages/invitations.jsx"));
import Page6 from "./pages/login.jsx";
const Page7 = lazy(() => import("./pages/quotas.jsx"));
const Page8 = lazy(() => import("./pages/repositories.jsx"));
const Page9 = lazy(() => import("./pages/storage.jsx"));
const Page10 = lazy(() => import("./pages/users.jsx"));
const Operations = lazy(() => import("./pages/operations"));
export const pages = [
  <Route
    path="/operations"
    element={
      <NavigationProvider>
        <AdminGate>
          <Operations />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/DatabaseViewer"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page0 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/QuotaOverview"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page1 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/commits"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page2 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/fallback-sources"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page3 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page4 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/invitations"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page5 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/login"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page6 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/quotas"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page7 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/repositories"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page8 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/storage"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page9 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
  <Route
    path="/users"
    element={
      <NavigationProvider>
        <AdminGate>
          <Page10 />
        </AdminGate>
      </NavigationProvider>
    }
  />,
];
