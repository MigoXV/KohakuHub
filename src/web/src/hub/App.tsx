import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
} from "react-router-dom";
import { pages } from "./routes";
import { NavigationProvider } from "@shared/router";
import { HubLayout } from "./layout";
import { ElResult } from "@shared/ui";
import { RouteError } from "@shared/RouteError";
import "./styles/highlight-theme.css";
import "./style.css";

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<RouteError />}>
      {pages}
      <Route
        path="*"
        element={
          <NavigationProvider>
            <HubLayout>
              <ElResult
                title="Page not found"
                subTitle="The requested page does not exist."
              />
            </HubLayout>
          </NavigationProvider>
        }
      />
    </Route>,
  ),
);
export default function App() {
  return <RouterProvider router={router} />;
}
