// src/components/colorpicker/features/hue.ts

import { createSlider } from "material/components/slider";
import { COLORPICKER_CLASSES, COLORPICKER_EVENTS } from "../constants";
import { ColorPickerConfig, ColorPickerState } from "../types";
import { hsvToHex } from "../utils";
import { createInitialState } from "../config";

/**
 * Hue feature interface
 */
export interface HueFeature {
  element: HTMLElement;
  handle: HTMLElement;
  updateHandle: () => void;
  setDisabled: (disabled: boolean) => void;
}

/**
 * Adds a hue bar with rainbow gradient driven by core Slider.
 *
 * @param config - Color picker configuration
 * @returns Component enhancer function
 */
export const withHue =
  (config: ColorPickerConfig) =>
  <
    T extends {
      element: HTMLElement;
      getClass: (name: string) => string;
      emit: (event: string, data?: unknown) => void;
      state?: ColorPickerState;
      pickerContent?: HTMLElement;
      area?: {
        element: HTMLElement;
        updateBackground: () => void;
        updateHandle: () => void;
      };
    },
  >(
    component: T,
  ): T & { hue: HueFeature; state: ColorPickerState } => {
    const { element, getClass, emit } = component;

    const state: ColorPickerState =
      component.state || createInitialState(config);
    const container = component.pickerContent || element;

    const hueBar = document.createElement("div");
    hueBar.className = getClass(COLORPICKER_CLASSES.HUE);

    const track = document.createElement("div");
    track.className = getClass(COLORPICKER_CLASSES.HUE_SLIDER);
    hueBar.appendChild(track);

    const handle = document.createElement("div");
    handle.className = getClass(COLORPICKER_CLASSES.HUE_HANDLE);
    hueBar.appendChild(handle);

    const slider = createSlider({
      min: 0,
      max: 360,
      step: 1,
      snapToSteps: true,
      value: Math.round(state.hsv.h),
      disabled: Boolean(config.disabled),
      ariaLabel: "Hue",
      controlLabelOnly: true,
      showValue: false,
      valueFormatter: (v) => `${Math.round(v)}°`,
    });
    hueBar.appendChild(slider.element);

    if (component.area?.element) {
      component.area.element.insertAdjacentElement("afterend", hueBar);
    } else {
      container.appendChild(hueBar);
    }

    const syncHandleVisual = (): void => {
      const percent = (state.hsv.h / 360) * 100;
      handle.style.left = `${percent}%`;
      handle.style.backgroundColor = hsvToHex(state.hsv.h, 100, 100);
    };

    const updateHandle = (): void => {
      syncHandleVisual();
      slider.setValue(Math.round(state.hsv.h), false);
    };

    const updateHue = (h: number, isCommit: boolean): void => {
      state.hsv.h = h;
      state.hex = hsvToHex(state.hsv.h, state.hsv.s, state.hsv.v);

      syncHandleVisual();

      if (component.area) {
        component.area.updateBackground();
        component.area.updateHandle();
      }

      state.refs.input?.update?.();
      state.refs.opacity?.updateBackground?.();
      state.refs.opacity?.updateHandle?.();

      if (isCommit) {
        emit(COLORPICKER_EVENTS.CHANGE, state.hex);
        config.onChange?.(state.hex);
      } else {
        emit(COLORPICKER_EVENTS.INPUT, state.hex);
        config.onInput?.(state.hex);
      }
    };

    slider.on("start", () => {
      state.isDragging = true;
      state.dragTarget = "hue";
      element.classList.add(getClass(COLORPICKER_CLASSES.DRAGGING));
    });

    slider.on("input", (ev) => {
      // Keyboard steps commit directly via `change`; do not add an extra `input`.
      if (ev.originalEvent?.type === "keydown") return;
      updateHue(Math.round(ev.value), false);
    });

    slider.on("change", (ev) => {
      updateHue(Math.round(ev.value), true);
    });

    slider.on("end", () => {
      state.isDragging = false;
      state.dragTarget = null;
      element.classList.remove(getClass(COLORPICKER_CLASSES.DRAGGING));
    });

    const setDisabled = (isDisabled: boolean): void => {
      if (isDisabled) slider.disable();
      else slider.enable();
    };

    updateHandle();

    const hueFeature: HueFeature = {
      element: hueBar,
      handle,
      updateHandle,
      setDisabled,
    };

    const originalDestroy = (component as any).lifecycle?.destroy;
    if (originalDestroy) {
      (component as any).lifecycle.destroy = () => {
        slider.destroy();
        hueBar.remove();
        originalDestroy();
      };
    }

    return {
      ...component,
      state,
      hue: hueFeature,
    };
  };
