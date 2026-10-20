import { lazy } from "react";
import { Route } from "react-router-dom";
import { NavigationProvider } from "@shared/router";
import { HubLayout } from "./layout";
const Page0 = lazy(
  () =>
    import("./pages/[type]s/[namespace]/[name]/blob/[branch]/[...file].jsx"),
);
const Page1 = lazy(
  () => import("./pages/[type]s/[namespace]/[name]/commit/[commit_id].jsx"),
);
const Page2 = lazy(
  () => import("./pages/[type]s/[namespace]/[name]/commits/[branch]/index.jsx"),
);
const Page3 = lazy(
  () =>
    import("./pages/[type]s/[namespace]/[name]/edit/[branch]/[...file].jsx"),
);
const Page4 = lazy(
  () => import("./pages/[type]s/[namespace]/[name]/index.jsx"),
);
const Page5 = lazy(
  () => import("./pages/[type]s/[namespace]/[name]/settings.jsx"),
);
const Page6 = lazy(
  () =>
    import("./pages/[type]s/[namespace]/[name]/tree/[branch]/[...path].jsx"),
);
const Page7 = lazy(
  () => import("./pages/[type]s/[namespace]/[name]/tree/[branch]/index.jsx"),
);
const Page8 = lazy(
  () => import("./pages/[type]s/[namespace]/[name]/upload/[branch].jsx"),
);
const Page9 = lazy(() => import("./pages/[username]/[type].jsx"));
const Page10 = lazy(() => import("./pages/[username]/index.jsx"));
const Page11 = lazy(() => import("./pages/[username]/storage.jsx"));
const Page12 = lazy(() => import("./pages/about.jsx"));
const Page13 = lazy(() => import("./pages/contributing.jsx"));
const Page14 = lazy(() => import("./pages/datasets.jsx"));
const Page15 = lazy(() => import("./pages/docs/[...slug].jsx"));
const Page16 = lazy(() => import("./pages/docs/index.jsx"));
const Page17 = lazy(() => import("./pages/get-started.jsx"));
import Page18 from "./pages/index.jsx";
const Page19 = lazy(() => import("./pages/invite/[token].jsx"));
const Page20 = lazy(() => import("./pages/login.jsx"));
const Page21 = lazy(() => import("./pages/models.jsx"));
const Page22 = lazy(() => import("./pages/new.jsx"));
const Page23 = lazy(() => import("./pages/organizations/[org]/settings.jsx"));
const Page24 = lazy(() => import("./pages/organizations/[orgname]/[type].jsx"));
const Page25 = lazy(() => import("./pages/organizations/[orgname]/index.jsx"));
const Page26 = lazy(
  () => import("./pages/organizations/[orgname]/settings.jsx"),
);
const Page27 = lazy(
  () => import("./pages/organizations/[orgname]/storage.jsx"),
);
const Page28 = lazy(() => import("./pages/organizations/index.jsx"));
const Page29 = lazy(() => import("./pages/organizations/new.jsx"));
const Page30 = lazy(() => import("./pages/privacy.jsx"));
const Page31 = lazy(() => import("./pages/register.jsx"));
const Page32 = lazy(() => import("./pages/self-hosted.jsx"));
const Page33 = lazy(() => import("./pages/settings.jsx"));
const Page34 = lazy(() => import("./pages/spaces.jsx"));
const Page35 = lazy(() => import("./pages/terms.jsx"));
export const pages = [
  <Route
    path="/models/:namespace/:name/blob/:branch/*"
    element={
      <NavigationProvider repoType="model" catchall="file">
        <HubLayout>
          <Page0 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/blob/:branch/*"
    element={
      <NavigationProvider repoType="dataset" catchall="file">
        <HubLayout>
          <Page0 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/blob/:branch/*"
    element={
      <NavigationProvider repoType="space" catchall="file">
        <HubLayout>
          <Page0 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name/commit/:commit_id"
    element={
      <NavigationProvider repoType="model">
        <HubLayout>
          <Page1 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/commit/:commit_id"
    element={
      <NavigationProvider repoType="dataset">
        <HubLayout>
          <Page1 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/commit/:commit_id"
    element={
      <NavigationProvider repoType="space">
        <HubLayout>
          <Page1 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name/commits/:branch"
    element={
      <NavigationProvider repoType="model">
        <HubLayout>
          <Page2 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/commits/:branch"
    element={
      <NavigationProvider repoType="dataset">
        <HubLayout>
          <Page2 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/commits/:branch"
    element={
      <NavigationProvider repoType="space">
        <HubLayout>
          <Page2 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name/edit/:branch/*"
    element={
      <NavigationProvider repoType="model" catchall="file">
        <HubLayout>
          <Page3 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/edit/:branch/*"
    element={
      <NavigationProvider repoType="dataset" catchall="file">
        <HubLayout>
          <Page3 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/edit/:branch/*"
    element={
      <NavigationProvider repoType="space" catchall="file">
        <HubLayout>
          <Page3 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name"
    element={
      <NavigationProvider repoType="model">
        <HubLayout>
          <Page4 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name"
    element={
      <NavigationProvider repoType="dataset">
        <HubLayout>
          <Page4 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name"
    element={
      <NavigationProvider repoType="space">
        <HubLayout>
          <Page4 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name/settings"
    element={
      <NavigationProvider repoType="model">
        <HubLayout>
          <Page5 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/settings"
    element={
      <NavigationProvider repoType="dataset">
        <HubLayout>
          <Page5 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/settings"
    element={
      <NavigationProvider repoType="space">
        <HubLayout>
          <Page5 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name/tree/:branch/*"
    element={
      <NavigationProvider repoType="model" catchall="path">
        <HubLayout>
          <Page6 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/tree/:branch/*"
    element={
      <NavigationProvider repoType="dataset" catchall="path">
        <HubLayout>
          <Page6 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/tree/:branch/*"
    element={
      <NavigationProvider repoType="space" catchall="path">
        <HubLayout>
          <Page6 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name/tree/:branch"
    element={
      <NavigationProvider repoType="model">
        <HubLayout>
          <Page7 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/tree/:branch"
    element={
      <NavigationProvider repoType="dataset">
        <HubLayout>
          <Page7 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/tree/:branch"
    element={
      <NavigationProvider repoType="space">
        <HubLayout>
          <Page7 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models/:namespace/:name/upload/:branch"
    element={
      <NavigationProvider repoType="model">
        <HubLayout>
          <Page8 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets/:namespace/:name/upload/:branch"
    element={
      <NavigationProvider repoType="dataset">
        <HubLayout>
          <Page8 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces/:namespace/:name/upload/:branch"
    element={
      <NavigationProvider repoType="space">
        <HubLayout>
          <Page8 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/:username/:type"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page9 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/:username"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page10 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/:username/storage"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page11 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/about"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page12 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/contributing"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page13 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/datasets"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page14 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/docs/*"
    element={
      <NavigationProvider catchall="slug">
        <HubLayout>
          <Page15 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/docs"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page16 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/get-started"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page17 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page18 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/invite/:token"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page19 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/login"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page20 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/models"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page21 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/new"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page22 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/organizations/:org/members"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page23 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/organizations/:orgname/:type"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page24 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/organizations/:orgname"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page25 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/organizations/:orgname/settings"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page26 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/organizations/:orgname/storage"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page27 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/organizations"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page28 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/organizations/new"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page29 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/privacy"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page30 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/register"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page31 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/self-hosted"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page32 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/settings"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page33 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/spaces"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page34 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
  <Route
    path="/terms"
    element={
      <NavigationProvider>
        <HubLayout>
          <Page35 />
        </HubLayout>
      </NavigationProvider>
    }
  />,
];
