import { decimalToMinorUnits, minorUnitsToDecimal } from "../finance/money.mjs";

export function balanceFromActivities(activities) {
  return minorUnitsToDecimal(
    activities.reduce(
      (total, activity) =>
        total +
        (activity.type === "CONTRIBUTION" ? 1n : -1n) *
          decimalToMinorUnits(activity.amount),
      0n,
    ),
  );
}

export function calculateGoalProgress(targetAmount, savedAmount) {
  const target = decimalToMinorUnits(targetAmount);
  const saved = decimalToMinorUnits(savedAmount);
  const remaining = target > saved ? target - saved : 0n;
  const exceeded = saved > target ? saved - target : 0n;
  return {
    remaining: minorUnitsToDecimal(remaining),
    exceeded: minorUnitsToDecimal(exceeded),
    percent: Number((saved * 10000n) / target) / 100,
    barPercent:
      Number(saved >= target ? 10000n : (saved * 10000n) / target) / 100,
    reached: saved >= target,
  };
}

export function requiredSavingsRates(targetAmount, savedAmount, daysRemaining) {
  const target = decimalToMinorUnits(targetAmount);
  const saved = decimalToMinorUnits(savedAmount);
  const remaining = target > saved ? target - saved : 0n;
  if (!remaining || daysRemaining <= 0)
    return { daily: "0.00", weekly: "0.00", monthly: "0.00" };
  const dailyCents =
    (remaining + BigInt(daysRemaining) - 1n) / BigInt(daysRemaining);
  return {
    daily: minorUnitsToDecimal(dailyCents),
    weekly: minorUnitsToDecimal(dailyCents * 7n),
    monthly: minorUnitsToDecimal((dailyCents * 3652425n + 60000n) / 120000n),
  };
}

export function milestoneProgress(percent) {
  return [25, 50, 75, 100].map((value) => ({
    value,
    reached: percent >= value,
  }));
}

export function observedDailyRate(activities) {
  if (activities.length < 3) return null;
  const dates = activities.map((item) => item.activityDate).sort();
  const first = Date.parse(`${dates[0]}T00:00:00Z`);
  const last = Date.parse(`${dates.at(-1)}T00:00:00Z`);
  const days = Math.floor((last - first) / 86400000);
  if (days < 30) return null;
  const net = activities.reduce(
    (total, item) =>
      total +
      (item.type === "CONTRIBUTION" ? 1n : -1n) *
        decimalToMinorUnits(item.amount),
    0n,
  );
  if (net <= 0n) return null;
  const centsPerDay = net / BigInt(days);
  return centsPerDay > 0n ? minorUnitsToDecimal(centsPerDay) : null;
}

export function estimatedCompletionDays(remainingAmount, dailyRate) {
  const remaining = decimalToMinorUnits(remainingAmount);
  const rate = decimalToMinorUnits(dailyRate);
  if (remaining <= 0n || rate <= 0n) return null;
  return Number((remaining + rate - 1n) / rate);
}
