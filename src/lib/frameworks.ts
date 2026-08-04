/**
 * Framework registry
 * Single source of truth for prompt frameworks and their section/component types.
 * Adding a new framework = add an entry to FRAMEWORKS (plus any new SECTION_TYPES entries).
 *
 * The data lives in `frameworkTypes.ts`, which is free of React/MUI imports so
 * server code can share it. This module adds the icons and re-exports the rest,
 * so client code can keep importing everything from here.
 */

import type { SvgIconComponent } from "@mui/icons-material";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import PersonIcon from "@mui/icons-material/Person";
import LibraryBooksIcon from "@mui/icons-material/LibraryBooks";
import AbcIcon from "@mui/icons-material/Abc";
import BrushIcon from "@mui/icons-material/Brush";
import TaskAltIcon from "@mui/icons-material/TaskAlt";
import RuleIcon from "@mui/icons-material/Rule";
import OutputIcon from "@mui/icons-material/Output";
import FlagIcon from "@mui/icons-material/Flag";
import SourceIcon from "@mui/icons-material/Source";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import InputIcon from "@mui/icons-material/Input";
import FormatListNumberedIcon from "@mui/icons-material/FormatListNumbered";
import ListAltIcon from "@mui/icons-material/ListAlt";
import SportsScoreIcon from "@mui/icons-material/SportsScore";
import FilterAltIcon from "@mui/icons-material/FilterAlt";

import {
  SECTION_TYPE_META,
  ALL_TYPE_VALUES,
  DEFAULT_TYPE,
  isValidSectionType,
  type SectionTypeValue,
} from "./frameworkTypes";

export {
  FRAMEWORKS,
  DEFAULT_FRAMEWORK_ID,
  DEFAULT_TYPE,
  ALL_TYPE_VALUES,
  isValidSectionType,
  getFramework,
  getFrameworkForType,
  suggestSectionType,
  normalizeHeader,
  resolveSectionType,
  // Label/colour lookups are defined in the pure module so server code and the
  // prompt compiler can use them; re-exported here so client imports are unchanged
  getTypeLabel,
  getTypeColor,
  TYPE_LOOKUP,
} from "./frameworkTypes";
export type { Framework, FrameworkId, SectionTypeValue } from "./frameworkTypes";

const TYPE_ICONS: Record<SectionTypeValue, SvgIconComponent> = {
  instruction: FormatListBulletedIcon,
  role: PersonIcon,
  context: LibraryBooksIcon,
  format: AbcIcon,
  style: BrushIcon,
  task: TaskAltIcon,
  constraints: RuleIcon,
  output: OutputIcon,
  goal: FlagIcon,
  source: SourceIcon,
  expectations: FactCheckIcon,
  input: InputIcon,
  steps: FormatListNumberedIcon,
  expectation: FactCheckIcon,
  instructions: ListAltIcon,
  "end-goal": SportsScoreIcon,
  narrowing: FilterAltIcon,
};

export interface SectionTypeMeta {
  label: string;
  color: string;
  icon: SvgIconComponent;
}

export const SECTION_TYPES = Object.fromEntries(
  ALL_TYPE_VALUES.map((value) => [
    value,
    { ...SECTION_TYPE_META[value], icon: TYPE_ICONS[value] },
  ])
) as Record<SectionTypeValue, SectionTypeMeta>;

/** Type metadata including the MUI icon; label/colour alone come from `frameworkTypes` */
export const getTypeMeta = (value: string | undefined): SectionTypeMeta =>
  SECTION_TYPES[value && isValidSectionType(value) ? value : DEFAULT_TYPE];
