# Loan EMI calculator

A small React component that calculates the monthly EMI, total interest and total payment for a loan.

## Features
- Inputs: loan amount, annual interest rate, tenure in years and months, and interest method
- Validation with inline, accessible error messages (shown after a field is touched)
- Outputs: monthly EMI, total interest, total payment, and a principal-vs-interest bar
- Supports reducing-balance and flat-rate interest calculations
- 0% interest handled; INR formatting (`en-IN`), swappable via a prop
- Light/dark theme, keyboard focus styles, `aria-live` results

## Interest methods
Reducing-balance interest calculates interest on the remaining loan balance each month:
`EMI = P · r · (1 + r)^n / ((1 + r)^n − 1)`
where `P` = principal, `r` = annual rate / 12 / 100, `n` = tenure in months.
Total interest = `EMI · n − P`.

Flat interest calculates interest on the original principal for the full term:
`Total interest = P · annual rate / 100 · n / 12`
`EMI = (P + total interest) / n`

## Run it
```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for the calculation and validation logic
npm run build
```

## Use the component
Copy `src/EmiCalculator.jsx`, `src/emi.js` and `src/styles.css` into your app:
```jsx
import EmiCalculator from "./EmiCalculator";

<EmiCalculator defaultAmount="500000" defaultRate="9" defaultTenure="5" defaultUnit="years" />
```

## Validation limits
| Field | Range |
|---|---|
| Amount | ₹1 – ₹10,00,00,00,00,000 |
| Rate | 0% – 100% per year |
| Tenure | whole years and 0–11 months, up to 1,200 months (100 years) |
Edit `LIMITS` in `src/emi.js` to change them.

## Structure
```
src/emi.js            pure calculation + validation
src/emi.test.js       tests (node:test)
src/EmiCalculator.jsx the component
src/styles.css        styles
```
