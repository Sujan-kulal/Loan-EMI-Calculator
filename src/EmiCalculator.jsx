import { useMemo, useState } from "react";
import Decimal from "decimal.js";
import { calculateEmi, validate, hasErrors } from "./emi.js";
import "./styles.css";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

function formatCurrency(value, formatter, fractionDigits = 3) {
  const [integer, fraction] = new Decimal(value.toString())
    .toFixed(fractionDigits)
    .split(".");
  const parts = formatter.formatToParts(BigInt(integer));
  const fractionIndex = parts.findIndex((part) => part.type === "fraction");

  if (fractionIndex >= 0) {
    parts[fractionIndex] = { ...parts[fractionIndex], value: fraction };
  } else {
    let insertIndex = parts.length;
    while (
      insertIndex > 0 &&
      (parts[insertIndex - 1].type === "currency" || parts[insertIndex - 1].type === "literal")
    ) {
      insertIndex -= 1;
    }
    const decimalSeparator =
      formatter.formatToParts(1.1).find((part) => part.type === "decimal")?.value || ".";
    parts.splice(
      insertIndex,
      0,
      { type: "decimal", value: decimalSeparator },
      { type: "fraction", value: fraction },
    );
  }

  return parts.map((part) => part.value).join("");
}

/**
 * <EmiCalculator />
 * Props (all optional): defaultAmount, defaultRate, defaultTenure, defaultUnit, currencyFormatter
 */
export default function EmiCalculator({
  defaultAmount = "",
  defaultRate = "",
  defaultTenure = "",
  defaultUnit = "years",
  currencyFormatter = inr,
}) {
  const defaultMonths = defaultTenure === "" ? null : Number(defaultTenure);
  const [values, setValues] = useState({
    amount: defaultAmount,
    rate: defaultRate,
    tenureYears:
      defaultUnit === "years"
        ? defaultTenure
        : defaultMonths === null
          ? ""
          : Math.floor(defaultMonths / 12),
    tenureMonths:
      defaultUnit === "months" && defaultMonths !== null ? defaultMonths % 12 : "",
  });
  const [interestType, setInterestType] = useState("reducing");
  const [touched, setTouched] = useState({});

  const errors = useMemo(() => validate(values), [values]);
  const valid = !hasErrors(errors);

  const result = useMemo(() => {
    if (!valid) return null;
    const months = (+values.tenureYears || 0) * 12 + (+values.tenureMonths || 0);
    return calculateEmi(values.amount, values.rate, months, interestType);
  }, [values, valid, interestType]);

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));
  const blur = (name) => () => setTouched((t) => ({ ...t, [name]: true }));
  const showError = (name) => touched[name] && errors[name];

  const field = (name, label, props) => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        inputMode="decimal"
        type="number"
        value={values[name]}
        onChange={set(name)}
        onBlur={blur(name)}
        aria-invalid={Boolean(showError(name))}
        aria-describedby={`${name}-err`}
        {...props}
      />
      <p id={`${name}-err`} className="error" role="alert">
        {showError(name) || ""}
      </p>
    </div>
  );

  const principal = values.amount;
  const interestShare = result
    ? result.totalInterest.dividedBy(result.totalPayment).times(100).toNumber()
    : 0;
  const formattedEmi = result ? formatCurrency(result.emi, currencyFormatter) : "";

  return (
    <section className="emi" aria-label="Loan EMI calculator">
      <header className="calculator-header">
        <p className="eyebrow">PERSONAL FINANCE PLANNER</p>
        <h1>Loan <span>EMI</span> calculator</h1>
        <p className="intro">Compare repayment methods and understand the cost of your loan.</p>
      </header>

      <div className="form">
        <fieldset className="rate-method">
          <legend>Interest method</legend>
          <label className={`rate-option reducing${interestType === "reducing" ? " selected" : ""}`}>
            <input
              type="radio"
              name="interestType"
              value="reducing"
              checked={interestType === "reducing"}
              onChange={() => setInterestType("reducing")}
            />
            <span>Reducing Balance Interest</span>
          </label>
          <label className={`rate-option flat${interestType === "flat" ? " selected" : ""}`}>
            <input
              type="radio"
              name="interestType"
              value="flat"
              checked={interestType === "flat"}
              onChange={() => setInterestType("flat")}
            />
            <span>Flat Interest Rate</span>
          </label>
        </fieldset>
        {field("amount", "Loan amount (₹)", { min: 1, step: "any" })}
        {field("rate", "Interest rate (% per year)", { min: 0, max: 150, step: "any" })}
        <div className="field tenure-field">
          <span className="field-title">Loan tenure</span>
          <div className="tenure">
            <div className={`duration-input${showError("tenure") ? " invalid" : ""}`}>
              <input
                id="tenureYears"
                aria-label="Years"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                step={1}
                value={values.tenureYears}
                onChange={set("tenureYears")}
                onBlur={blur("tenure")}
                aria-invalid={Boolean(showError("tenure"))}
                aria-describedby="tenure-err"
              />
              <span aria-hidden="true">Years</span>
            </div>
            <div className={`duration-input${showError("tenure") ? " invalid" : ""}`}>
              <input
                id="tenureMonths"
                aria-label="Months"
                type="number"
                inputMode="numeric"
                min={0}
                max={11}
                step={1}
                value={values.tenureMonths}
                onChange={set("tenureMonths")}
                onBlur={blur("tenure")}
                aria-invalid={Boolean(showError("tenure"))}
                aria-describedby="tenure-err"
              />
              <span aria-hidden="true">Months</span>
            </div>
          </div>
          <p id="tenure-err" className="error" role="alert">
            {showError("tenure") || ""}
          </p>
        </div>
      </div>

      <div className="result" aria-live="polite">
        {result ? (
          <div className="result-content" key={`${values.amount}-${values.rate}-${values.tenureYears}-${values.tenureMonths}-${interestType}`}>
            <div className={`result-layout${result.months > 360 ? " long-term" : ""}`}>
              <div className="result-summary">
                <p className={`method-name ${interestType}`}>
                  {interestType === "flat" ? "Flat Interest Rate" : "Reducing Balance Interest"}
                </p>
                <div className="emi-highlight">
                  <p className="label">Monthly EMI</p>
                  <p className={`emi-value${formattedEmi.length > 12 ? " compact" : ""}`}>
                    {formattedEmi}
                  </p>
                </div>

                <div className="bar" role="img" aria-label={`Interest is ${interestShare.toFixed(0)}% of total payment`}>
                  <span style={{ width: `${100 - interestShare}%` }} />
                </div>
                <dl>
                  <div>
                    <dt>Principal</dt>
                    <dd>{formatCurrency(principal, currencyFormatter)}</dd>
                  </div>
                  <div>
                    <dt>Total interest</dt>
                    <dd className="interest-value">{formatCurrency(result.totalInterest, currencyFormatter)}</dd>
                  </div>
                  <div>
                    <dt>Total payment</dt>
                    <dd>{formatCurrency(result.totalPayment, currencyFormatter)}</dd>
                  </div>
                </dl>
              </div>
              <section className="yearly-interest" aria-label="Yearly interest breakdown">
                <h2>Interest by year</h2>
                <div className="yearly-grid">
                  {result.yearlyInterest.map((interest, index) => (
                    <div className="year-interest" key={index}>
                      <span>Year {index + 1}</span>
                      <strong>{formatCurrency(interest, currencyFormatter, 2)}</strong>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : (
          <p className="empty">Fill the highlighted fields to see your EMI.</p>
        )}
      </div>
    </section>
  );
}
