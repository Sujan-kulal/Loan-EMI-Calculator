import test from "node:test";
import assert from "node:assert/strict";
import { calculateEmi, calculateYearlyInterest, validate, hasErrors } from "./emi.js";

test("EMI for 10,00,000 at 8.5% over 20 years", () => {
  const { emi, totalInterest } = calculateEmi(1000000, 8.5, 240);
  assert.ok(Math.abs(emi - 8678.23) < 0.5);
  assert.ok(Math.abs(totalInterest - (emi * 240 - 1000000)) < 1e-6);
});

test("0% interest splits principal evenly", () => {
  const { emi, totalInterest } = calculateEmi(120000, 0, 12);
  assert.equal(emi, 10000);
  assert.equal(totalInterest, 0);
});

test("flat interest uses the original principal and has a higher EMI", () => {
  const flat = calculateEmi(120000, 12, 12, "flat");
  const reducing = calculateEmi(120000, 12, 12);

  assert.equal(flat.totalInterest, 14400);
  assert.equal(flat.emi, 11200);
  assert.ok(flat.emi > reducing.emi);
});

test("yearly interest decreases and sums to total interest", () => {
  const principal = 1000000;
  const rate = 8.5;
  const months = 240;
  const yearlyInterest = calculateYearlyInterest(principal, rate, months);
  const { totalInterest } = calculateEmi(principal, rate, months);

  assert.equal(yearlyInterest.length, 20);
  assert.ok(yearlyInterest[0] > yearlyInterest[1]);
  assert.ok(Math.abs(yearlyInterest.reduce((sum, interest) => sum + interest, 0) - totalInterest) < 0.01);
});

test("flat yearly interest is constant with a prorated final year", () => {
  const yearlyInterest = calculateYearlyInterest(120000, 12, 14, "flat");

  assert.deepEqual(yearlyInterest, [14400, 2400]);
  assert.equal(
    yearlyInterest.reduce((sum, interest) => sum + interest, 0),
    calculateEmi(120000, 12, 14, "flat").totalInterest,
  );
});

test("yearly interest includes a partial final year", () => {
  const yearlyInterest = calculateYearlyInterest(120000, 12, 14);

  assert.equal(yearlyInterest.length, 2);
  assert.ok(yearlyInterest[0] > 0);
  assert.ok(yearlyInterest[1] > 0);
});

test("validation catches bad input", () => {
  const e = validate({ amount: "", rate: "101", tenureYears: "0", tenureMonths: "0" });
  assert.ok(e.amount && e.rate && e.tenure);
  assert.ok(hasErrors(e));
});

test("interest rate accepts 100% and rejects rates above it", () => {
  const validRate = validate({
    amount: "500000",
    rate: "100",
    tenureYears: "1",
    tenureMonths: "0",
  });
  const invalidRate = validate({
    amount: "500000",
    rate: "100.01",
    tenureYears: "1",
    tenureMonths: "0",
  });

  assert.equal(validRate.rate, "");
  assert.ok(invalidRate.rate.includes("100%"));
});

test("validation accepts good input and converts years", () => {
  assert.equal(
    hasErrors(validate({ amount: "500000", rate: "9", tenureYears: "5", tenureMonths: "0" })),
    false,
  );
  assert.equal(
    validate({ amount: "500000", rate: "9", tenureYears: "100", tenureMonths: "0" }).tenure,
    "",
  );
  assert.ok(validate({ amount: "500000", rate: "9", tenureYears: "100", tenureMonths: "1" }).tenure);
});

test("validation accepts decimal loan amounts and interest rates", () => {
  assert.equal(
    hasErrors(validate({ amount: "500000.75", rate: "8.625", tenureYears: "5", tenureMonths: "0" })),
    false,
  );
});

test("validation accepts tenure entered as years and months", () => {
  assert.equal(
    hasErrors(validate({ amount: "500000", rate: "9", tenureYears: "2", tenureMonths: "6" })),
    false,
  );
  assert.ok(validate({ amount: "500000", rate: "9", tenureYears: "2", tenureMonths: "12" }).tenure);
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

test("loan amount accepts the configured maximum and rejects values above it", () => {
  const maximumAmount = validate({
    amount: "1000000000000",
    rate: "0",
    tenureYears: "1",
    tenureMonths: "0",
  });
  const amountAboveMaximum = validate({
    amount: "1000000000000.01",
    rate: "0",
    tenureYears: "1",
    tenureMonths: "0",
  });

  assert.equal(maximumAmount.amount, "");
  assert.ok(amountAboveMaximum.amount);
});
