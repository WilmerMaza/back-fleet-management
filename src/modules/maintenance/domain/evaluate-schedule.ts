/**
 * Evalúa el estado de una programación según regla km/tiempo (contrato 11).
 */
export type MaintenanceRule = 'MILEAGE' | 'TIME' | 'WHICHEVER_FIRST' | 'CUSTOM';
export type MaintenanceStatus = 'SCHEDULED' | 'UPCOMING' | 'OVERDUE' | 'DONE' | 'CANCELLED';

const KM_UPCOMING = 1000;
const DAYS_UPCOMING = 15;

export interface EvaluateScheduleInput {
  ruleType: MaintenanceRule;
  status: MaintenanceStatus;
  nextDueMileage: number | null;
  nextDueDate: string | null; // YYYY-MM-DD
  vehicleMileage: number;
  today: string; // YYYY-MM-DD
}

export function evaluateScheduleStatus(input: EvaluateScheduleInput): MaintenanceStatus {
  if (input.status === 'DONE' || input.status === 'CANCELLED') {
    return input.status;
  }

  const kmDue =
    input.nextDueMileage != null && input.vehicleMileage >= input.nextDueMileage;
  const dateDue = input.nextDueDate != null && input.today >= input.nextDueDate;
  const kmUpcoming =
    input.nextDueMileage != null &&
    input.vehicleMileage >= input.nextDueMileage - KM_UPCOMING;
  const dateUpcoming =
    input.nextDueDate != null &&
    input.today >= shiftDays(input.nextDueDate, -DAYS_UPCOMING);

  if (input.ruleType === 'MILEAGE' && kmDue) {
    return 'OVERDUE';
  }
  if (input.ruleType === 'TIME' && dateDue) {
    return 'OVERDUE';
  }
  if (
    (input.ruleType === 'WHICHEVER_FIRST' || input.ruleType === 'CUSTOM') &&
    (kmDue || dateDue)
  ) {
    return 'OVERDUE';
  }
  if (kmUpcoming || dateUpcoming) {
    return 'UPCOMING';
  }
  return 'SCHEDULED';
}

function shiftDays(isoDate: string, delta: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
