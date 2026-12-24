import { createRoot } from "react-dom/client";
import Workspace from "./Workspace";
import { cloud, offline } from "../core/storage";

declare const __LOCAL__: boolean;
const store = __LOCAL__ ? offline() : cloud;
createRoot(document.getElementById("root")!).render(
  <Workspace store={store} />,
);
