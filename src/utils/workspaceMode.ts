import { PlannerState } from '../types/planner';
import {
  BUDGET_CATEGORIES,
  DEFAULT_GUEST_RELATIONS,
  DEFAULT_TASK_CATEGORIES,
  SESERAHAN_CATEGORIES,
  TIMELINE_PHASES,
  createInitialPlannerState,
  createReferenceExampleState,
} from '../data/templateData';

export type WorkspaceMode = 'user' | 'template';

export const RESTORE_CONFIRMATION_PHRASE = 'Ya, hapus data saya. Dan mulai dari awal';

export interface WorkspaceSnapshot {
  mode: WorkspaceMode;
  userState: PlannerState;
  templateState: PlannerState;
}

export function isConfirmationTextMatched(
  input: string,
  expected: string = RESTORE_CONFIRMATION_PHRASE
): boolean {
  return input.trim() === expected;
}

function sameStringList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((val, idx) => val === b[idx]);
}

export function hasPlannerUserData(state: PlannerState): boolean {
  const { profile } = state;
  if (
    profile.groomName.trim().length > 0 ||
    profile.brideName.trim().length > 0 ||
    profile.weddingDate.trim().length > 0 ||
    profile.weddingBudget > 0 ||
    profile.seserahanBudget > 0
  ) {
    return true;
  }

  if (
    state.budgetItems.length > 0 ||
    state.seserahanItems.length > 0 ||
    state.guests.length > 0 ||
    state.vendors.length > 0 ||
    state.tasks.length > 0 ||
    state.timelineEvents.length > 0 ||
    state.maharItems.length > 0
  ) {
    return true;
  }

  if (
    !sameStringList(
      state.budgetCategories.map((c) => `${c.id}:${c.label}`),
      BUDGET_CATEGORIES.map((c) => `${c.id}:${c.label}`)
    ) ||
    !sameStringList(
      state.seserahanCategories.map((c) => `${c.id}:${c.label}`),
      SESERAHAN_CATEGORIES.map((c) => `${c.id}:${c.label}`)
    ) ||
    !sameStringList(state.timelinePhases, TIMELINE_PHASES) ||
    !sameStringList(state.taskCategories, DEFAULT_TASK_CATEGORIES) ||
    !sameStringList(state.guestRelations, DEFAULT_GUEST_RELATIONS)
  ) {
    return true;
  }

  const hasCheckedKuaRequirement = state.kuaRequirements.some((r) => r.done);
  const hasCheckedKuaStep = state.kuaWorkflowSteps.some((s) => s.done);
  return hasCheckedKuaRequirement || hasCheckedKuaStep;
}

export function getActivePlannerState(workspace: WorkspaceSnapshot): PlannerState {
  return workspace.mode === 'template' ? workspace.templateState : workspace.userState;
}

export function enterTemplateWorkspace(
  workspace: WorkspaceSnapshot,
  freshTemplate: PlannerState = createReferenceExampleState()
): WorkspaceSnapshot {
  return {
    mode: 'template',
    userState: workspace.userState,
    templateState: freshTemplate,
  };
}

export function switchToUserWorkspace(workspace: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    mode: 'user',
    userState: workspace.userState,
    templateState: workspace.templateState,
  };
}

export function applyStateUpdateToWorkspace(
  workspace: WorkspaceSnapshot,
  updater: (prev: PlannerState) => PlannerState
): WorkspaceSnapshot {
  if (workspace.mode === 'template') {
    return {
      ...workspace,
      templateState: updater(workspace.templateState),
    };
  }
  return {
    ...workspace,
    userState: updater(workspace.userState),
  };
}

export function restoreDefaultWorkspace(
  cleanUserState: PlannerState = createInitialPlannerState(),
  freshTemplate: PlannerState = createReferenceExampleState()
): WorkspaceSnapshot {
  return {
    mode: 'user',
    userState: cleanUserState,
    templateState: freshTemplate,
  };
}
