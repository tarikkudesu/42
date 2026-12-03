import type { FortyTwoCursusSnapshot } from '../../../shared/ipc/channels';
import type {
  CalculatorRow,
  CalculatorSimulationResult,
  Contribution,
  FortyTwoLevel,
  FortyTwoProject,
  FortyTwoTitle,
  FortyTwoTitleOption,
  OptionProgressResult,
  PlanMap,
  PlannedProject,
  TitleProgressResult,
} from '../types';
import { RNCP_RULES } from './catalog';

export function buildCalculatorSimulation(
  startLevel: number,
  cursus: FortyTwoCursusSnapshot,
  planned: PlanMap,
  plannedOrder: number[],
  projects: Record<number, FortyTwoProject>,
  levels: Record<number, FortyTwoLevel>,
): CalculatorSimulationResult {
  const safeStartLevel = Math.max(0, Math.min(30, startLevel));
  const startExperience = getExperience(safeStartLevel, levels);
  let runningExperience = startExperience;

  const orderedIds: number[] = [];
  for (const id of plannedOrder) {
    if (planned[id] && !orderedIds.includes(id)) {
      orderedIds.push(id);
    }
  }
  for (const idStr of Object.keys(planned)) {
    const id = Number(idStr);
    if (!orderedIds.includes(id)) {
      orderedIds.push(id);
    }
  }

  function buildRow(
    project: FortyTwoProject,
    parentConfig?: PlannedProject,
    parentId?: number,
  ): CalculatorRow {
    const completed = cursus.projects[project.id];
    const alreadyEarned = completed?.is_validated === true;
    const childConfig = parentId !== undefined ? parentConfig?.children?.[project.id] : undefined;
    const ownConfig = parentId === undefined ? planned[project.id] : undefined;
    const resolvedConfig = childConfig ?? ownConfig ?? parentConfig;

    const mark = alreadyEarned ? (completed.mark ?? 100) : (resolvedConfig?.mark ?? 100);
    const bonus = resolvedConfig?.bonus ?? false;
    const experience = alreadyEarned ? 0 : calculateExperience(project.experience, mark, bonus);

    const children: CalculatorRow[] = [];
    if (parentId === undefined) {
      for (const child of project.children) {
        children.push(buildRow(child, resolvedConfig, project.id));
      }
    }

    runningExperience += experience;
    const level = getLevel(runningExperience, levels);

    return {
      project,
      parentId,
      mark,
      bonus,
      alreadyEarned,
      experience,
      level,
      children,
    };
  }

  const rows: CalculatorRow[] = [];
  for (const id of orderedIds) {
    const project = projects[id];
    if (!project || project.parentId) continue;
    rows.push(buildRow(project));
  }

  const endLevel = getLevel(runningExperience, levels);
  return {
    startLevel: safeStartLevel,
    endLevel,
    startExperience,
    endExperience: runningExperience,
    gainedExperience: Math.max(0, runningExperience - startExperience),
    rows,
  };
}

export function calculateExperience(
  experience: number,
  grade: number,
  bonus: boolean,
): number {
  const bonusMultiplier = bonus ? 1.042 : 1;
  const gradeMultiplier = grade / 100;
  return experience * gradeMultiplier * bonusMultiplier;
}

export function getExperience(
  level: number,
  levels: Record<number, FortyTwoLevel>,
): number {
  const integerLevel = Math.floor(level);
  const decimalLevel = level - integerLevel;
  const currentLevel = levels[integerLevel];
  const nextLevel = levels[integerLevel + 1];
  if (!currentLevel || !nextLevel) {
    return currentLevel?.experience ?? 0;
  }
  return (
    currentLevel.experience +
    (nextLevel.experience - currentLevel.experience) * decimalLevel
  );
}

export function getLevel(
  experience: number,
  levels: Record<number, FortyTwoLevel>,
): number {
  let level = 0;
  let nextLevelExperience = 0;
  for (const [key, value] of Object.entries(levels)) {
    if (experience < value.experience) {
      nextLevelExperience = value.experience;
      break;
    }
    level = Number(key);
  }
  const currentLevel = levels[level];
  if (!currentLevel) return 0;
  if (nextLevelExperience <= currentLevel.experience) return level;
  const decimalLevel =
    (experience - currentLevel.experience) /
    (nextLevelExperience - currentLevel.experience);
  return level + decimalLevel;
}

export function getBaseExperience(project: FortyTwoProject): number {
  return (
    project.experience +
    project.children.reduce((sum, child) => sum + getBaseExperience(child), 0)
  );
}

export function getProjectProgress(
  project: FortyTwoProject,
  cursus: FortyTwoCursusSnapshot,
  planned: PlanMap,
): Contribution {
  const terminalId = project.completionProjectId ?? project.id;
  const completed = cursus.projects[terminalId]?.is_validated === true;
  const inherited = planned[project.id];
  const terminalConfig =
    planned[terminalId] ?? inherited?.children?.[terminalId] ?? inherited;
  const simulated = !completed && Boolean(terminalConfig) && terminalConfig.mark > 0;

  const seen = new Set<number>();
  let experience = 0;
  let simulatedExperience = 0;

  function sum(node: FortyTwoProject, parentConfig?: PlannedProject) {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    const actual = cursus.projects[node.id];
    const config =
      planned[node.id] ?? parentConfig?.children?.[node.id] ?? parentConfig;

    if (actual?.is_validated) {
      experience += calculateExperience(node.experience, actual.mark ?? 0, false);
    } else if (config) {
      simulatedExperience += calculateExperience(
        node.experience,
        config.mark,
        config.bonus,
      );
    }

    for (const child of node.children) {
      sum(child, config);
    }
  }

  sum(project, inherited);

  return {
    projects: Number(completed),
    simulatedProjects: Number(simulated),
    experience,
    simulatedExperience,
  };
}

export function getOptionProgress(
  option: FortyTwoTitleOption,
  cursus: FortyTwoCursusSnapshot,
  planned: PlanMap,
): OptionProgressResult {
  const totals: Contribution = {
    projects: 0,
    experience: 0,
    simulatedProjects: 0,
    simulatedExperience: 0,
  };

  for (const project of Object.values(option.projects)) {
    const contribution = getProjectProgress(project, cursus, planned);
    totals.projects += contribution.projects;
    totals.experience += contribution.experience;
    totals.simulatedProjects += contribution.simulatedProjects;
    totals.simulatedExperience += contribution.simulatedExperience;
  }

  const projectsMet =
    totals.projects + totals.simulatedProjects >= option.numberOfProjects;
  const experienceMet =
    totals.experience + totals.simulatedExperience >= option.experience;
  const isComplete = projectsMet && experienceMet;
  const realMet =
    totals.projects >= option.numberOfProjects &&
    totals.experience >= option.experience;

  return {
    ...totals,
    title: option.title,
    requiredProjects: option.numberOfProjects,
    requiredExperience: option.experience,
    projectsMet,
    experienceMet,
    isComplete,
    completedViaSimulation: isComplete && !realMet,
  };
}

export function getPlannedExperience(
  cursus: FortyTwoCursusSnapshot,
  planned: PlanMap,
  projects: Record<number, FortyTwoProject>,
): number {
  let experience = 0;
  for (const idStr of Object.keys(planned)) {
    const id = Number(idStr);
    const project = projects[id];
    if (!project || (project.parentId && planned[project.parentId])) continue;
    experience += getProjectProgress(project, cursus, planned).simulatedExperience;
  }
  return experience;
}

export function getGeneralProgress(
  title: FortyTwoTitle,
  cursus: FortyTwoCursusSnapshot,
  planned: PlanMap,
) {
  const cores = RNCP_RULES.core_project_ids.flatMap((id) =>
    cursus.projects[id]?.is_validated ? [cursus.projects[id]] : [],
  );
  const coreComplete = cores.length > 0;
  const coreSimulated =
    !coreComplete &&
    RNCP_RULES.core_project_ids.some((id) => (planned[id]?.mark ?? 0) > 0);

  const completionDates = cores.flatMap((p) =>
    p.markedAt === undefined ? [] : [p.markedAt],
  );
  const completedAt = completionDates.length
    ? Math.min(...completionDates)
    : undefined;

  const groups = new Set(RNCP_RULES.group_project_ids);
  let groupProjects = 0;
  let simulatedGroupProjects = 0;

  for (const project of Object.values(cursus.projects)) {
    if (
      coreComplete &&
      project.is_validated &&
      groups.has(project.id) &&
      !RNCP_RULES.core_project_ids.includes(project.id) &&
      (completedAt === undefined ||
        project.markedAt === undefined ||
        project.markedAt > completedAt)
    ) {
      groupProjects++;
    }
  }

  if (coreComplete || coreSimulated) {
    for (const id of Object.keys(planned).map(Number)) {
      if (
        groups.has(id) &&
        !RNCP_RULES.core_project_ids.includes(id) &&
        !cursus.projects[id]?.is_validated &&
        planned[id].mark > 0
      ) {
        simulatedGroupProjects++;
      }
    }
  }

  const experiences = Object.values(title.experience).filter(
    (project) => cursus.projects[project.id]?.is_validated,
  );

  return {
    coreComplete,
    coreSimulated,
    groupProjects,
    simulatedGroupProjects,
    requiredGroupProjects: RNCP_RULES.number_of_group_projects,
    experiencesCount: experiences.length,
    requiredExperiences: title.numberOfExperiences,
  };
}

export function getTitleProgress(
  title: FortyTwoTitle,
  cursus: FortyTwoCursusSnapshot,
  levels: Record<number, FortyTwoLevel>,
  projects: Record<number, FortyTwoProject>,
  planned: PlanMap,
): TitleProgressResult {
  const general = getGeneralProgress(title, cursus, planned);
  const xp = getPlannedExperience(cursus, planned, projects);
  const projectedLevel = getLevel(getExperience(cursus.level, levels) + xp, levels);
  const simulatedLevel = Math.max(0, projectedLevel - cursus.level);

  const options: FortyTwoTitleOption[] = [
    ...title.options,
    {
      title: 'Suite',
      projects: title.suite,
      experience: 0,
      numberOfProjects: title.numberOfSuite,
    },
  ];

  const optionsProgress = options.map((opt) =>
    getOptionProgress(opt, cursus, planned),
  );
  const realCategoriesMet = optionsProgress.every(
    (v) => v.isComplete && !v.completedViaSimulation,
  );
  const sharedMet =
    cursus.events >= title.numberOfEvents &&
    general.experiencesCount >= title.numberOfExperiences;

  const isComplete =
    sharedMet &&
    (general.coreComplete || general.coreSimulated) &&
    general.groupProjects + general.simulatedGroupProjects >=
      general.requiredGroupProjects &&
    cursus.level + simulatedLevel >= title.level &&
    optionsProgress.every((v) => v.isComplete);

  const realComplete =
    sharedMet &&
    general.coreComplete &&
    general.groupProjects >= general.requiredGroupProjects &&
    cursus.level >= title.level &&
    realCategoriesMet;

  return {
    ...general,
    simulatedLevel,
    projectedLevel,
    isComplete,
    completedViaSimulation: isComplete && !realComplete,
    optionsProgress,
  };
}
