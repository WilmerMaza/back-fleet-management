/**
 * Reglas puras de progreso de ciclo de fidelización (sin Prisma/Nest).
 *
 * Calcula el efecto de registrar o anular visitas sobre el contador del ciclo
 * y la emisión de recompensas, para que use cases y tests compartan la misma lógica.
 */

export type VisitProgressState = {
  currentCycle: number;
  visitsInCycle: number;
  totalVisits: number;
  visitsRequired: number;
  repeatable: boolean;
};

export type RecordVisitProgressResult = {
  cycle: number;
  visitNumber: number;
  nextState: VisitProgressState;
  /** Si el ciclo se completó con esta visita, emite recompensa para ese ciclo. */
  issuedRewardCycle: number | null;
};

/**
 * Aplica una visita ACTIVE sobre el estado actual de la tarjeta.
 */
export function applyRecordedVisit(state: VisitProgressState): RecordVisitProgressResult {
  if (state.visitsRequired < 1) {
    throw new Error('visitsRequired must be >= 1');
  }
  const cycle = state.currentCycle;
  const visitNumber = state.visitsInCycle + 1;
  const totalVisits = state.totalVisits + 1;

  if (visitNumber < state.visitsRequired) {
    return {
      cycle,
      visitNumber,
      issuedRewardCycle: null,
      nextState: {
        ...state,
        visitsInCycle: visitNumber,
        totalVisits,
      },
    };
  }

  // Ciclo completado.
  if (state.repeatable) {
    return {
      cycle,
      visitNumber,
      issuedRewardCycle: cycle,
      nextState: {
        ...state,
        currentCycle: cycle + 1,
        visitsInCycle: 0,
        totalVisits,
      },
    };
  }

  return {
    cycle,
    visitNumber,
    issuedRewardCycle: cycle,
    nextState: {
      ...state,
      visitsInCycle: visitNumber,
      totalVisits,
    },
  };
}

export type RecalculatedCardProgress = {
  currentCycle: number;
  visitsInCycle: number;
  totalVisits: number;
};

/**
 * Recalcula progreso desde visitas ACTIVE (ordenadas por occurredAt/creación).
 * Usado tras anular una visita.
 */
export function recalculateProgressFromActiveVisits(input: {
  visitsRequired: number;
  repeatable: boolean;
  activeVisitCount: number;
}): RecalculatedCardProgress {
  const { visitsRequired, repeatable, activeVisitCount } = input;
  if (activeVisitCount < 0) {
    throw new Error('activeVisitCount must be >= 0');
  }
  if (!repeatable) {
    return {
      currentCycle: 1,
      visitsInCycle: Math.min(activeVisitCount, visitsRequired),
      totalVisits: activeVisitCount,
    };
  }
  const completedCycles = Math.floor(activeVisitCount / visitsRequired);
  const visitsInCycle = activeVisitCount % visitsRequired;
  return {
    currentCycle: completedCycles + 1,
    visitsInCycle,
    totalVisits: activeVisitCount,
  };
}

const HEX_COLOR = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR.test(value.trim());
}
