/**
 * Components Module Exports
 *
 * Central export point for all components.
 *
 * NOTE: Constants are NOT exported here to enable tree-shaking.
 * Import constants directly from the component's constants file:
 *   import { COLORPICKER_EVENTS } from 'material-addons/components/colorpicker/constants'
 *   import { FORM_EVENTS } from 'material-addons/components/form/constants'
 */

// Form component (functional form builder)
export { createForm } from "./form";
export type {
  FormConfig,
  FormComponent,
  FormField,
  FormData,
  DataState,
  FormState,
  FormValidationRule,
  FormValidationResult,
  FormSubmitOptions,
  FormEventHandlers,
  FieldValue,
  SubmitHandler,
  CancelHandler,
} from "./form/types";

// Tree component (the folder-style expanding list)
export { createTree } from "./tree";
export type {
  TreeActivateEvent, TreeBeforeChangeEvent, TreeBeforeExpandEvent, TreeChangeEvent,
  TreeComponent, TreeConfig, TreeErrorEvent, TreeExpandEvent, TreeLoadEvent,
  TreeNode, TreePlacement, TreeSelection,
} from "./tree/types";

// Skeleton component (the loading placeholder primitive)
export { createSkeleton, registerSkeleton, skeletonFor } from "./skeleton";
export type {
  SkeletonComponent,
  SkeletonConfig,
  SkeletonMotion,
  SkeletonSize,
  SkeletonVariant,
} from "./skeleton/types";

// Stepper component
export { createStepper } from "./stepper";
export type {
  StepConfig,
  StepState,
  StepValidator,
  StepValidationContext,
  StepValidationResult,
  StepperBeforeChangeEvent,
  StepperChangeEvent,
  StepperCompleteEvent,
  StepperComponent,
  StepperConfig,
  StepperErrorEvent,
  StepperEventName,
  StepperEvents,
  StepperHeaderPlacement,
  StepperLabelPlacement,
  StepperOrientation,
  StepperOrientationChangeEvent,
  StepperResetEvent,
  StepperResolvedOrientation,
} from "./stepper/types";

// Expansion panel and accordion
export { createAccordion, createExpansionPanel } from "./expansion-panel";
export type {
  AccordionChangeEvent,
  AccordionComponent,
  AccordionConfig,
  AccordionEvents,
  ExpansionPanelActions,
  ExpansionPanelBeforeEvent,
  ExpansionPanelComponent,
  ExpansionPanelConfig,
  ExpansionPanelContent,
  ExpansionPanelEvent,
  ExpansionPanelEvents,
  ExpansionPanelParts,
  HeadingLevel,
} from "./expansion-panel/types";

// ColorPicker component
export { createColorPicker } from "./colorpicker";
export type {
  ColorPickerConfig,
  ColorPickerComponent,
  HSVColor,
  RGBColor,
  ColorSwatch,
} from "./colorpicker/types";

// ColorPicker utilities (pure functions, tree-shakeable)
export {
  hsvToRgb,
  rgbToHsv,
  hsvToHex,
  hexToHsv,
  rgbToHex,
  hexToRgb,
  isValidHex,
  normalizeHex,
  getContrastColor,
} from "./colorpicker/utils";

export * from "./avatar";

// Paginator
export { createPaginator } from "./paginator";
export type {
  PaginatorBeforeChangeEvent,
  PaginatorChangeEvent,
  PaginatorComponent,
  PaginatorConfig,
  PaginatorEvents,
  PaginatorRange,
} from "./paginator/types";

// Breadcrumb
export { createBreadcrumb } from "./breadcrumb";
export type {
  BreadcrumbBeforeChangeEvent,
  BreadcrumbChangeEvent,
  BreadcrumbComponent,
  BreadcrumbConfig,
  BreadcrumbEvents,
  BreadcrumbItemConfig,
  BreadcrumbItemState,
} from "./breadcrumb/types";

export { createAlert } from "./alert";
export type {
  AlertActionEvent,
  AlertBeforeDismissEvent,
  AlertComponent,
  AlertConfig,
  AlertDismissEvent,
  AlertDismissReason,
  AlertEvents,
  AlertSeverity,
  AlertVariant,
} from "./alert/types";

export { createDataGrid } from "./data-grid";
export type {
  DataGridAlign,
  DataGridChange,
  DataGridColumn,
  DataGridComponent,
  DataGridConfig,
  DataGridDensity,
  DataGridFill,
  DataGridItem,
  DataGridMotion,
  DataGridSelection,
  DataGridSort,
  DataGridSortDirection,
  DataGridSortState,
} from "./data-grid";

export * from "./rating";

export * from "./bar-chart";

export * from "./navigation-tabs";

export { createContextMenu } from "./context-menu";
export type { ContextMenuComponent, ContextMenuConfig, ContextMenuItem } from "./context-menu";

export { createNumberField } from "./number-field";
export type { NumberFieldComponent, NumberFieldConfig, NumberFieldEvent, NumberFieldValue } from "./number-field";

export { createCheckboxGroup } from "./checkbox-group";
export type { CheckboxGroupComponent, CheckboxGroupConfig, CheckboxGroupOption } from "./checkbox-group";

export { createLineChart } from "./line-chart";
export type {
  LineChartComponent,
  LineChartConfig,
  LineChartData,
  LineChartOptions,
  LineChartPoint,
  LineChartSeries,
} from "./line-chart";

export { createPieChart } from "./pie-chart";
export type {
  PieChartComponent,
  PieChartConfig,
  PieChartData,
  PieChartOptions,
  PieChartPointDetail,
  PieChartSlice,
} from "./pie-chart";

export { createPopover } from "./popover";
export type { PopoverComponent, PopoverConfig, PopoverPlacement } from "./popover";

export { createTable } from "./table";
export type { TableCellValue, TableColumn, TableConfig } from "./table";

export { createSparkline } from "./sparkline";
export type {
  SparklineComponent,
  SparklineConfig,
  SparklineData,
  SparklineOptions,
  SparklinePoint,
  SparklinePointDetail,
} from "./sparkline";

export { createFieldWrapper } from "./field-wrapper";
export type { FieldWrapperComponent, FieldWrapperConfig, FieldWrapperControl } from "./field-wrapper";

export { createGauge } from "./gauge";
export type { GaugeComponent, GaugeConfig, GaugeData, GaugeOptions } from "./gauge";

export { createOtpField } from "./otp-field";
export type { OtpFieldComponent, OtpFieldConfig } from "./otp-field";

export { createFieldset } from "./fieldset";
export type { FieldsetComponent, FieldsetConfig } from "./fieldset";

export { createScatterChart } from "./scatter-chart";
export type {
  ScatterChartComponent,
  ScatterChartConfig,
  ScatterChartOptions,
  ScatterData,
  ScatterPoint,
  ScatterPointDetail,
  ScatterSeries,
} from "./scatter-chart";

export { createRadarChart } from "./radar-chart";
export type {
  RadarChartComponent,
  RadarChartConfig,
  RadarChartOptions,
  RadarData,
  RadarPointDetail,
  RadarSeries,
} from "./radar-chart";
