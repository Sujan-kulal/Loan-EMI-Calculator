import test from "node:test";
import assert from "node:assert/strict";
import Decimal from "decimal.js";
import { calculateEmi, calculateYearlyInterest, validate, hasErrors } from "./emi.js";

const AuditDecimal = Decimal.clone({ precision: 100 });
const ZERO = new AuditDecimal(0);
const scenarios = [
  { principal: "1000000", rate: "10", months: 60 },
  { principal: "100000", rate: "12", months: 24 },
  { principal: "10000000000000", rate: "90", months: 90 * 12 + 11 },
];

function assertScheduleReconciles(result, principal, annualRate, months, interestType = "reducing") {
  const principalAmount = new AuditDecimal(principal);
  const monthlyRate = new AuditDecimal(annualRate).dividedBy(1200);
  const amount = result.emi.times(months);
  const tolerance = result.totalPayment.abs().times("1e-65").plus("1e-65");
  assert.ok(amount.minus(result.totalPayment).abs().lessThan(tolerance));
  const monthlyInterest = result.monthlySchedule.reduce(
    (sum, payment) => sum.plus(payment.interest),
    ZERO,
  );
  const monthlyPrincipal = result.monthlySchedule.reduce(
    (sum, payment) => sum.plus(payment.principal),
    ZERO,
  );
  const scheduledPayments = result.monthlySchedule.reduce(
    (sum, payment) => sum.plus(payment.payment),
    ZERO,
  );
  assert.ok(monthlyInterest.minus(result.totalInterest).abs().lessThan(tolerance));
  assert.ok(monthlyPrincipal.minus(principalAmount).abs().lessThan(tolerance));
  assert.ok(scheduledPayments.minus(result.totalPayment).abs().lessThan(tolerance));
  assert.ok(result.totalPayment.eq(result.totalInterest.plus(principalAmount)));
  const yearlyTotal = result.yearlyInterest.reduce((sum, interest) => sum.plus(interest), ZERO);
  assert.ok(yearlyTotal.minus(result.totalInterest).abs().lessThan(tolerance));
  assert.equal(result.monthlySchedule.length, months);
  assert.ok(result.endingBalance.isZero());
  assert.ok(result.monthlySchedule.every((payment, index) => {
    const expectedOpening = index === 0
      ? principalAmount
      : result.monthlySchedule[index - 1].outstanding;
    const interestMatchesMethod = interestType === "reducing"
      ? payment.interest.eq(payment.openingBalance.times(monthlyRate))
      : payment.interest.eq(result.monthlySchedule[0].interest);
    const principalMatchesEmi = interestType === "flat" || index === months - 1 ||
      payment.principal.eq(result.emi.minus(payment.interest));
    return payment.openingBalance.eq(expectedOpening) &&
      payment.openingBalance.minus(payment.principal).eq(payment.outstanding) &&
      payment.payment.minus(payment.interest).minus(payment.principal).abs().lessThan(tolerance) &&
      interestMatchesMethod &&
      principalMatchesEmi &&
      payment.interest.greaterThanOrEqualTo(0) &&
      payment.principal.greaterThanOrEqualTo(0) &&
      payment.outstanding.greaterThanOrEqualTo(0);
  }));

  const monthlyInterestByYear = result.monthlySchedule.reduce((years, payment, index) => {
    const year = Math.floor(index / 12);
    years[year] = years[year].plus(payment.interest);
    return years;
  }, result.yearlyInterest.map(() => ZERO));
  assert.ok(monthlyInterestByYear.every((interest, index) =>
    interest.minus(result.yearlyInterest[index]).abs().lessThan(tolerance),
  ));
}

function independentlyCalculateReducing(principal, annualRate, months) {
  const monthlyRate = annualRate / 1200;
  const growth = (1 + monthlyRate) ** months;
  const emi = principal * monthlyRate * growth / (growth - 1);
  const yearlyInterest = Array(Math.ceil(months / 12)).fill(0);
  let outstanding = principal;

  for (let month = 0; month < months; month += 1) {
    const interest = outstanding * monthlyRate;
    const principalRepayment = month === months - 1 ? outstanding : emi - interest;
    yearlyInterest[Math.floor(month / 12)] += interest;
    outstanding -= principalRepayment;
  }

  return { emi, yearlyInterest };
}

for (const scenario of scenarios) {
  test(`reducing-balance amortization reconciles for ${scenario.principal} over ${scenario.months} months`, () => {
    const result = calculateEmi(scenario.principal, scenario.rate, scenario.months);

    assertScheduleReconciles(result, scenario.principal, scenario.rate, scenario.months);
    assert.equal(result.yearlyInterest.length, Math.ceil(scenario.months / 12));
    assert.ok(result.yearlyInterest.slice(1).every(
      (interest, index) => result.yearlyInterest[index].greaterThan(interest),
    ));
  });

  test(`flat-rate amortization reconciles for ${scenario.principal} over ${scenario.months} months`, () => {
    const result = calculateEmi(scenario.principal, scenario.rate, scenario.months, "flat");

    assertScheduleReconciles(result, scenario.principal, scenario.rate, scenario.months, "flat");
    assert.equal(result.yearlyInterest.length, Math.ceil(scenario.months / 12));
  });

  test(`flat and reducing-balance results differ for ${scenario.principal}`, () => {
    const flat = calculateEmi(scenario.principal, scenario.rate, scenario.months, "flat");
    const reducing = calculateEmi(scenario.principal, scenario.rate, scenario.months);

    assert.ok(!flat.emi.eq(reducing.emi));
    assert.ok(!flat.totalInterest.eq(reducing.totalInterest));
  });
}

test("0% reducing-balance interest splits principal evenly", () => {
  const result = calculateEmi("120000", "0", 12);

  assert.ok(result.emi.eq(10000));
  assert.ok(result.totalInterest.isZero());
  assertScheduleReconciles(result, "120000", "0", 12);
});

test("independent 10,000 loan example matches the reducing-balance schedule", () => {
  const principal = 10000;
  const annualRate = 10;
  const months = 12;
  const result = calculateEmi(String(principal), String(annualRate), months);
  const independent = independentlyCalculateReducing(principal, annualRate, months);

  assertScheduleReconciles(result, String(principal), String(annualRate), months);
  assert.equal(result.emi.toFixed(2), "879.16");
  assert.ok(result.totalInterest.minus("549.90").abs().lessThan("0.01"));
  assert.equal(result.yearlyInterest.length, 1);
  assert.ok(result.yearlyInterest[0].minus(result.totalInterest).abs().lessThan("1e-80"));
  assert.equal(result.emi.toFixed(2), independent.emi.toFixed(2));
  assert.equal(result.yearlyInterest[0].toFixed(2), independent.yearlyInterest[0].toFixed(2));
  assert.ok(!result.yearlyInterest[0].eq(principal * annualRate / 100));
});

test("loan amount and annual rate strings retain their full input precision", () => {
  const principal = "10000.0000000000000001";
  const annualRate = "10.0000000000000001";
  const result = calculateEmi(principal, annualRate, 12);
  const expectedPrincipal = new AuditDecimal(principal);
  const expectedMonthlyRate = new AuditDecimal(annualRate).dividedBy(1200);

  assert.ok(result.monthlySchedule[0].openingBalance.eq(expectedPrincipal));
  assert.ok(
    result.monthlySchedule[0].interest.eq(expectedPrincipal.times(expectedMonthlyRate)),
  );
});

test("1,000,000 loan yearly interest matches an independent monthly schedule", () => {
  const principal = 1000000;
  const annualRate = 10;
  const months = 60;
  const result = calculateEmi(String(principal), String(annualRate), months);
  const independent = independentlyCalculateReducing(principal, annualRate, months);

  assertScheduleReconciles(result, String(principal), String(annualRate), months);
  assert.deepEqual(
    result.yearlyInterest.map((interest) => interest.toFixed(2)),
    ["92696.42", "75704.82", "56933.99", "36197.60", "13289.85"],
  );
  assert.deepEqual(
    result.yearlyInterest.map((interest) => interest.toFixed(2)),
    independent.yearlyInterest.map((interest) => interest.toFixed(2)),
  );
  assert.deepEqual(
    calculateYearlyInterest(String(principal), String(annualRate), months)
      .map((interest) => interest.toFixed(2)),
    result.yearlyInterest.map((interest) => interest.toFixed(2)),
  );
});

test("reducing-balance amortization reconciles from 5% through 150%", () => {
  const principal = "1000000";
  const months = 60;

  for (const rate of [5, 10, 20, 50, 90, 150]) {
    const result = calculateEmi(principal, String(rate), months);

    assertScheduleReconciles(result, principal, String(rate), months);
    assert.equal(result.yearlyInterest.length, 5);
  }
});

test("flat yearly interest is constant with a prorated final year", () => {
  const result = calculateEmi("120000", "12", 14, "flat");
  const yearlyInterest = calculateYearlyInterest("120000", "12", 14, "flat");

  assert.deepEqual(yearlyInterest.map((interest) => interest.toFixed(2)), ["14400.00", "2400.00"]);
  assert.ok(yearlyInterest.reduce((sum, interest) => sum.plus(interest)).eq(result.totalInterest));
});

test("validation catches missing and out-of-range input", () => {
  const errors = validate({ amount: "", rate: "151", tenureYears: "0", tenureMonths: "0" });

  assert.ok(errors.amount && errors.rate && errors.tenure);
  assert.ok(hasErrors(errors));
});

test("interest rate accepts 150% and rejects rates above it", () => {
  const validRate = validate({
    amount: "500000",
    rate: "150",
    tenureYears: "1",
    tenureMonths: "0",
  });
  const invalidRate = validate({
    amount: "500000",
    rate: "150.01",
    tenureYears: "1",
    tenureMonths: "0",
  });

  assert.equal(validRate.rate, "");
  assert.ok(invalidRate.rate.includes("150%"));
});

test("validation accepts good input, decimal values, and years plus months", () => {
  assert.equal(
    hasErrors(validate({ amount: "500000.75", rate: "8.625", tenureYears: "2", tenureMonths: "6" })),
    false,
  );
  assert.equal(
    validate({ amount: "500000", rate: "9", tenureYears: "100", tenureMonths: "0" }).tenure,
    "",
  );
  assert.ok(validate({ amount: "500000", rate: "9", tenureYears: "100", tenureMonths: "1" }).tenure);
  assert.ok(validate({ amount: "500000", rate: "9", tenureYears: "2", tenureMonths: "12" }).tenure);
});

test("validation accepts either tenure unit while the other is blank", () => {
  const yearsOnly = validate({
    amount: "500000",
    rate: "9",
    tenureYears: "1",
    tenureMonths: "",
  });
  const monthsOnly = validate({
    amount: "500000",
    rate: "9",
    tenureYears: "",
    tenureMonths: "1",
  });

  assert.equal(hasErrors(yearsOnly), false);
  assert.equal(hasErrors(monthsOnly), false);
});

test("loan amount accepts one rupee and rejects less than one rupee", () => {
  const validAmount = validate({
    amount: "1",
    rate: "0",
    tenureYears: "0",
    tenureMonths: "1",
  });
  const invalidAmount = validate({
    amount: "0.99",
    rate: "0",
    tenureYears: "0",
    tenureMonths: "1",
  });

  assert.equal(validAmount.amount, "");
  assert.ok(invalidAmount.amount);
});

test("loan amount accepts 1,000 crore and rejects values above it", () => {
  const maximumAmount = validate({
    amount: "10000000000",
    rate: "0",
    tenureYears: "1",
    tenureMonths: "0",
  });
  const amountAboveMaximum = validate({
    amount: "10000000000.01",
    rate: "0",
    tenureYears: "1",
    tenureMonths: "0",
  });

  assert.equal(maximumAmount.amount, "");
  assert.ok(amountAboveMaximum.amount);
});
