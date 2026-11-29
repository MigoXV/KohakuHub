import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
} from "react-router-dom";
import { pages } from "./routes";
import { RouteError } from "@shared/RouteError";
import "./styles/colors.css";
import "./styles/admin-common.css";
import "./style.css";

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<RouteError />}>
      {pages}
      <Route
        path="*"
        element={<div className="page-container">Page not found</div>}
      />
    </Route>,
  ),
  { basename: "/admin" },
);
export default function App() {
  return <RouterProvider router={router} />;
}
