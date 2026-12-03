import type { FortyTwoUserProjectRecord } from '../../shared/ipc/channels';

export interface FortyTwoLevel {
  level: number;
  experience: number;
}

export interface FortyTwoProject {
  id: number;
  name: string;
  experience: number;
  completions: number;
  duration: number;
  parentId?: number;
  completionProjectId?: number;
  children: FortyTwoProject[];
}

export interface FortyTwoTitleOption {
  title: string;
  experience: number;
  numberOfProjects: number;
  projects: Record<number, FortyTwoProject>;
}

export interface FortyTwoTitle {
  type: string;
  title: string;
  level: number;
  numberOfEvents: number;
  numberOfExperiences: number;
  numberOfSuite: number;
  options: FortyTwoTitleOption[];
  suite: Record<number, FortyTwoProject>;
  experience: Record<number, FortyTwoProject>;
}

export interface PlannedProject {
  mark: number;
  bonus: boolean;
  children?: Record<number, { mark: number; bonus: boolean }>;
}

export type PlanMap = Record<number, PlannedProject>;

export interface Contribution {
  projects: number;
  experience: number;
  simulatedProjects: number;
  simulatedExperience: number;
}

export interface OptionProgressResult extends Contribution {
  title: string;
  requiredProjects: number;
  requiredExperience: number;
  projectsMet: boolean;
  experienceMet: boolean;
  isComplete: boolean;
  completedViaSimulation: boolean;
}

export interface TitleProgressResult {
  coreComplete: boolean;
  coreSimulated: boolean;
  groupProjects: number;
  simulatedGroupProjects: number;
  requiredGroupProjects: number;
  experiencesCount: number;
  requiredExperiences: number;
  simulatedLevel: number;
  projectedLevel: number;
  isComplete: boolean;
  completedViaSimulation: boolean;
  optionsProgress: OptionProgressResult[];
}

export interface CalculatorRow {
  project: FortyTwoProject;
  parentId?: number;
  mark: number;
  bonus: boolean;
  alreadyEarned: boolean;
  experience: number;
  level: number;
  children: CalculatorRow[];
}

export interface CalculatorSimulationResult {
  startLevel: number;
  endLevel: number;
  startExperience: number;
  endExperience: number;
  gainedExperience: number;
  rows: CalculatorRow[];
}

export interface LocalXpWorkspaceState {
  manualLevel: number;
  manualEvents: number;
  validatedProjects: Record<number, FortyTwoUserProjectRecord>;
  planned: PlanMap;
  plannedOrder: number[];
  selectedTitleIndex: number;
}
