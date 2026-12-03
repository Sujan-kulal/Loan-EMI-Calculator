// Pure calculation + validation logic (no React), so it is easy to test.
import Decimal from "decimal.js";

const FinancialDecimal = Decimal.clone({
  precision: 100,
  rounding: Decimal.ROUND_HALF_UP,
});
const ZERO = new FinancialDecimal(0);
const ONE = new FinancialDecimal(1);

export const LIMITS = {
  amount: { min: "1", max: "10000000000" },
  rate: { min: 0, max: 150 },
  months: { min: 1, max: 1200 },
};

function calculateYearlyInterestFromSchedule(monthlySchedule) {
  const yearlyInterest = [];

  for (let start = 0; start < monthlySchedule.length; start += 12) {
    const yearPayments = monthlySchedule.slice(start, start + 12);
    const yearInterest = yearPayments.reduce(
      (sum, payment) => sum.plus(payment.interest),
      ZERO,
    );
    yearlyInterest.push(yearInterest);
  }

  return yearlyInterest;
}

/** Calculates monthly payments using reducing-balance or flat-rate interest. */
export function calculateEmi(principalValue, annualRateValue, months, interestType = "reducing") {
  const principal = new FinancialDecimal(principalValue);
  const annualRate = new FinancialDecimal(annualRateValue);
  const monthlyRate = annualRate.dividedBy(1200);
  const monthlySchedule = [];
  let outstanding = principal;
  let emi;

  if (interestType === "flat") {
    const flatInterest = principal.times(annualRate).times(months).dividedBy(1200);
    const monthlyInterest = flatInterest.dividedBy(months);
    const monthlyPrincipal = principal.dividedBy(months);
    emi = principal.plus(flatInterest).dividedBy(months);

    for (let month = 0; month < months; month += 1) {
      const openingBalance = outstanding;
      const principalRepayment =
        month === months - 1 ? outstanding : monthlyPrincipal;
      const payment = principalRepayment.plus(monthlyInterest);

      outstanding = openingBalance.minus(principalRepayment);
      monthlySchedule.push({
        openingBalance,
        interest: monthlyInterest,
        principal: principalRepayment,
        payment,
        outstanding,
      });
    }
  } else {
    if (monthlyRate.isZero()) {
      emi = principal.dividedBy(months);
    } else {
      const discountFactor = ONE.plus(monthlyRate).pow(-months);
      emi = principal.times(monthlyRate).dividedBy(ONE.minus(discountFactor));
    }

    for (let month = 0; month < months; month += 1) {
      const openingBalance = outstanding;
      const interest = openingBalance.times(monthlyRate);
      let principalRepayment =
        month === months - 1 ? openingBalance : emi.minus(interest);

      if (principalRepayment.isNegative()) {
        throw new RangeError("Calculated EMI does not cover monthly interest.");
      }
      if (principalRepayment.greaterThan(openingBalance)) {
        principalRepayment = openingBalance;
      }

      const payment = principalRepayment.plus(interest);
      outstanding = openingBalance.minus(principalRepayment);
      monthlySchedule.push({
        openingBalance,
        interest,
        principal: principalRepayment,
        payment,
        outstanding,
      });
    }
  }

  const totalInterest = monthlySchedule.reduce(
    (sum, payment) => sum.plus(payment.interest),
    ZERO,
  );
  const yearlyInterest = calculateYearlyInterestFromSchedule(monthlySchedule);
  const totalPayment = principal.plus(totalInterest);

  return {
    emi,
    totalPayment,
    totalInterest,
    yearlyInterest,
    monthlySchedule,
    endingBalance: outstanding,
    months,
  };
}

export function calculateYearlyInterest(principal, annualRate, months, interestType = "reducing") {
  return calculateEmi(principal, annualRate, months, interestType).yearlyInterest;
}

/** Returns an error message per field ("" when valid). */
export function validate({ amount, rate, tenureYears, tenureMonths }) {
  const errors = { amount: "", rate: "", tenure: "" };
  const num = (value) => {
    if (value === "" || value === null || value === undefined) return null;
    const input = String(value).trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input)) return null;
    const decimal = new FinancialDecimal(input);
    return decimal.isFinite() ? decimal : null;
  };

  const a = num(amount);
  if (a === null) errors.amount = "Enter the loan amount.";
  else if (a.lessThan(LIMITS.amount.min) || a.greaterThan(LIMITS.amount.max))
    errors.amount = `Amount must be between ${new Intl.NumberFormat("en-IN").format(BigInt(LIMITS.amount.min))} and ${new Intl.NumberFormat("en-IN").format(BigInt(LIMITS.amount.max))}.`;

  const r = num(rate);
  if (r === null) errors.rate = "Enter the annual interest rate.";
  else if (r.lessThan(LIMITS.rate.min) || r.greaterThan(LIMITS.rate.max))
    errors.rate = `Rate must be between ${LIMITS.rate.min}% and ${LIMITS.rate.max}%.`;

  const yearsEmpty = tenureYears === "" || tenureYears === null || tenureYears === undefined;
  const monthsEmpty = tenureMonths === "" || tenureMonths === null || tenureMonths === undefined;
  const years = yearsEmpty ? ZERO : num(tenureYears);
  const months = monthsEmpty ? ZERO : num(tenureMonths);
  if (yearsEmpty && monthsEmpty) errors.tenure = "Enter the loan tenure.";
  else if (
    years === null ||
    months === null ||
    !years.isInteger() ||
    !months.isInteger() ||
    years.lessThan(0) ||
    months.lessThan(0) ||
    months.greaterThan(11)
  ) {
    errors.tenure = "Enter whole years and months from 0 to 11.";
  } else {
    const totalMonths = years.times(12).plus(months);
    if (totalMonths.lessThan(1)) errors.tenure = "Tenure must be at least 1 month.";
    else if (totalMonths.greaterThan(LIMITS.months.max))
      errors.tenure = `Tenure can be at most ${LIMITS.months.max} months (${LIMITS.months.max / 12} years).`;
  }
  return errors;
}

export const hasErrors = (errors) => Object.values(errors).some(Boolean);
