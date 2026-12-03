// Pure calculation + validation logic (no React), so it is easy to test.

export const LIMITS = {
  amount: { min: 1, max: 1000000000000 },
  rate: { min: 0, max: 100 },
  months: { min: 1, max: 1200 },
};

/** Calculates monthly payments using reducing-balance or flat-rate interest. */
export function calculateEmi(principal, annualRate, months, interestType = "reducing") {
  if (interestType === "flat") {
    const totalInterest = principal * (annualRate / 100) * (months / 12);
    const totalPayment = principal + totalInterest;
    return { emi: totalPayment / months, totalPayment, totalInterest };
  }

  const r = annualRate / 12 / 100;
  const emi =
    r === 0
      ? principal / months
      : (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  const totalPayment = emi * months;
  return { emi, totalPayment, totalInterest: totalPayment - principal };
}

export function calculateYearlyInterest(principal, annualRate, months, interestType = "reducing") {
  if (interestType === "flat") {
    const annualInterest = principal * (annualRate / 100);
    return Array.from(
      { length: Math.ceil(months / 12) },
      (_, year) => annualInterest * (Math.min(12, months - year * 12) / 12),
    );
  }

  const monthlyRate = annualRate / 12 / 100;
  const { emi } = calculateEmi(principal, annualRate, months);
  const yearlyInterest = [];
  let balance = principal;

  for (let month = 1; month <= months; month += 1) {
    const interest = balance * monthlyRate;
    yearlyInterest[Math.ceil(month / 12) - 1] =
      (yearlyInterest[Math.ceil(month / 12) - 1] || 0) + interest;
    balance -= emi - interest;
  }

  return yearlyInterest;
}

/** Returns an error message per field ("" when valid). */
export function validate({ amount, rate, tenureYears, tenureMonths }) {
  const errors = { amount: "", rate: "", tenure: "" };
  const num = (v) => (v === "" || v === null ? NaN : Number(v));

  const a = num(amount);
  if (Number.isNaN(a)) errors.amount = "Enter the loan amount.";
  else if (a < LIMITS.amount.min || a > LIMITS.amount.max)
    errors.amount = `Amount must be between ${LIMITS.amount.min.toLocaleString("en-IN")} and ${LIMITS.amount.max.toLocaleString("en-IN")}.`;

  const r = num(rate);
  if (Number.isNaN(r)) errors.rate = "Enter the annual interest rate.";
  else if (r < LIMITS.rate.min || r > LIMITS.rate.max)
    errors.rate = `Rate must be between ${LIMITS.rate.min}% and ${LIMITS.rate.max}%.`;

  const yearsEmpty = tenureYears === "" || tenureYears === null || tenureYears === undefined;
  const monthsEmpty = tenureMonths === "" || tenureMonths === null || tenureMonths === undefined;
  const years = yearsEmpty ? 0 : num(tenureYears);
  const months = monthsEmpty ? 0 : num(tenureMonths);
  if (yearsEmpty && monthsEmpty) errors.tenure = "Enter the loan tenure.";
  else if (
    Number.isNaN(years) ||
    Number.isNaN(months) ||
    !Number.isInteger(years) ||
    !Number.isInteger(months) ||
    years < 0 ||
    months < 0 ||
    months > 11
  ) {
    errors.tenure = "Enter whole years and months from 0 to 11.";
  } else {
    const totalMonths = years * 12 + months;
    if (totalMonths < 1) errors.tenure = "Tenure must be at least 1 month.";
    else if (totalMonths > LIMITS.months.max)
      errors.tenure = `Tenure can be at most ${LIMITS.months.max} months (${LIMITS.months.max / 12} years).`;
  }
  return errors;
}

export const hasErrors = (errors) => Object.values(errors).some(Boolean);
