import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import EmiCalculator from "./EmiCalculator.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <EmiCalculator />
  </StrictMode>
);
