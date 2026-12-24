import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "maplibre-gl/dist/maplibre-gl.css";
import "./index.css";
import "./styles/v12-tokens.css";
import "./styles/v12-unified.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element tidak ditemukan.");

ReactDOM.createRoot(rootElement).render(<React.StrictMode><ErrorBoundary resetKey="root"><App /></ErrorBoundary></React.StrictMode>);
