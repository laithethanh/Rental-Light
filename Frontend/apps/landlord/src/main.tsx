import { mountConsoleApp } from "@repo/ui/vite";
import App from "./App.tsx";
import "./index.css";
import { api } from "./lib/api";

mountConsoleApp({ api, app: App });
