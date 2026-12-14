// src/elements/index.ts
/**
 * The element layer: the components as custom elements.
 *
 * Importing registers nothing and touches no DOM, so this module is safe on a
 * server. In the browser, import a component's CSS
 * (`material-addons/elements/css/stepper`), then call its `define*` function.
 *
 * @module elements
 */

export { paginatorElement, definePaginator } from "./paginator";
export type { PaginatorElement, PaginatorSpec } from "./paginator";

export { breadcrumbElement, breadcrumbItemDeclaration, defineBreadcrumb } from "./breadcrumb";
export type { BreadcrumbElement, BreadcrumbItemElement, BreadcrumbSpec } from "./breadcrumb";

export { skeletonElement, defineSkeleton, skeletonElementEventNames } from "./skeleton";
export { treeElement, defineTree, treeItemDeclaration } from "./tree";
export type { TreeElement, TreeItemAttributes, TreeSpec } from "./tree";
export type { SkeletonElement, SkeletonElementEventMap, SkeletonSpec } from "./skeleton";

export { stepperElement, stepDeclaration, defineStepper, stepperElementEventNames } from "./stepper";
export type { StepperElement, StepAttributes, StepperElementEventMap } from "./stepper";
export {
  expansionPanelElement, accordionElement, expansionPanelEventNames, defineExpansionPanel,
} from "./expansion-panel";
export type {
  AccordionElement, ExpansionPanelElement, ExpansionPanelElementEventMap,
} from "./expansion-panel";

export { avatarElement, defineAvatar } from "./avatar";
export type { AvatarElement, AvatarElementEventMap } from "./avatar";

export { alertElement, defineAlert, alertElementEventNames } from "./alert";
export type { AlertElement, AlertElementEventMap, AlertSpec } from "./alert";

export { ratingElement, defineRating, ratingElementEventNames } from "./rating";
export type { RatingElement, RatingElementEventMap, RatingSpec } from "./rating";

export { barChartElement, defineBarChart, barChartElementEventNames } from "./bar-chart";
export type { BarChartElement, BarChartElementEventMap, BarChartSpec } from "./bar-chart";

export { navigationTabsElement, defineNavigationTabs } from "./navigation-tabs";
export type { NavigationTabsElement, NavigationTabsElementEventMap, NavigationTabsSpec } from "./navigation-tabs";

export { lineChartElement, defineLineChart, lineChartElementEventNames } from "./line-chart";
export type { LineChartElement, LineChartElementEventMap, LineChartSpec } from "./line-chart";

export { pieChartElement, definePieChart, pieChartElementEventNames } from "./pie-chart";
export type { PieChartElement, PieChartElementEventMap, PieChartSpec } from "./pie-chart";

export { sparklineElement, defineSparkline, sparklineElementEventNames } from "./sparkline";
export type { SparklineElement, SparklineElementEventMap, SparklineSpec } from "./sparkline";

export { gaugeElement, defineGauge, gaugeElementEventNames } from "./gauge";
export type { GaugeElement, GaugeElementEventMap, GaugeSpec } from "./gauge";

export { scatterChartElement, defineScatterChart, scatterChartElementEventNames } from "./scatter-chart";
export type { ScatterChartElement, ScatterChartElementEventMap, ScatterChartSpec } from "./scatter-chart";

export { radarChartElement, defineRadarChart, radarChartElementEventNames } from "./radar-chart";
export type { RadarChartElement, RadarChartElementEventMap, RadarChartSpec } from "./radar-chart";

// BEGIN GENERATED ELEMENT EXPORTS
export { imageListElement, defineImageList, imageListElementEventNames } from "./image-list";
export type { ImageListElement, ImageListElementEventMap, ImageListSpec } from "./image-list";

export { meterElement, defineMeter, meterElementEventNames } from "./meter";
export type { MeterElement, MeterElementEventMap, MeterSpec } from "./meter";

export { timelineElement, defineTimeline, timelineElementEventNames } from "./timeline";
export type { TimelineElement, TimelineElementEventMap, TimelineSpec } from "./timeline";
// END GENERATED ELEMENT EXPORTS
