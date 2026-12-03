import experienceData from '../data/experience_21.json';
import projectsData from '../data/projects_21.json';
import rncpData from '../data/rncp_21.json';
import rulesData from '../data/rncp_rules_21.json';
import type {
  FortyTwoLevel,
  FortyTwoProject,
  FortyTwoTitle,
  FortyTwoTitleOption,
} from '../types';

type RawProject = {
  id: number;
  name: string;
  difficulty: number;
  completions: number;
  duration: number;
  exam: boolean;
  parent?: { id: number } | null;
  children?: { id: number }[];
};

function buildLevels(): Record<number, FortyTwoLevel> {
  const levels: Record<number, FortyTwoLevel> = {};
  for (const item of experienceData.levels) {
    levels[item.level] = {
      level: item.level,
      experience: item.experience,
    };
  }
  return levels;
}

function buildProjects(): Record<number, FortyTwoProject> {
  const projects: Record<number, FortyTwoProject> = {};
  const rawList = projectsData.projects as RawProject[];

  for (const item of rawList) {
    if (item.exam) continue;
    projects[item.id] = {
      id: item.id,
      name: item.name,
      experience: item.difficulty,
      completions: item.completions,
      duration: item.duration,
      parentId: item.parent?.id,
      children: [],
    };
  }

  const piscineGroups = new Map(rulesData.piscines.map((rule) => [rule.id, rule]));
  for (const item of rawList) {
    const project = projects[item.id];
    if (!project) continue;
    const group = piscineGroups.get(item.id);
    const childIds = group?.project_ids ?? item.children?.map((c) => c.id) ?? [];
    project.children = childIds.flatMap((id) => {
      const child = projects[id];
      if (!child) return [];
      child.parentId = item.id;
      return [child];
    });
    project.completionProjectId = group?.final_project_id;
  }

  return projects;
}

function pickProjects(
  ids: number[],
  index: Record<number, FortyTwoProject>,
): Record<number, FortyTwoProject> {
  const out: Record<number, FortyTwoProject> = {};
  for (const id of ids) {
    const p = index[id];
    if (p) out[id] = p;
  }
  return out;
}

function buildTitles(projectIndex: Record<number, FortyTwoProject>): FortyTwoTitle[] {
  const suite = pickProjects(rncpData.suite.projects, projectIndex);
  const experience = pickProjects(rncpData.experience.projects, projectIndex);

  return rncpData.rncp.map((raw) => {
    const options: FortyTwoTitleOption[] = raw.options.map((opt) => ({
      title: opt.title,
      experience: opt.experience,
      numberOfProjects: opt.number_of_projects,
      projects: pickProjects(opt.projects, projectIndex),
    }));

    return {
      type: raw.type,
      title: raw.title,
      level: raw.level,
      numberOfEvents: raw.number_of_events,
      numberOfExperiences: raw.number_of_experiences,
      numberOfSuite: raw.number_of_suite,
      options,
      suite,
      experience,
    };
  });
}

export const LEVELS = buildLevels();
export const PROJECTS = buildProjects();
export const PROJECT_LIST = Object.values(PROJECTS).sort((a, b) =>
  a.name.localeCompare(b.name),
);
export const RNCP_TITLES = buildTitles(PROJECTS);
export const RNCP_RULES = rulesData;
