// src/components/colorpicker/features/opacity.ts

import { createSlider } from "material/components/slider";
import { COLORPICKER_EVENTS } from "../constants";
import { ColorPickerConfig, ColorPickerState } from "../types";
import { hsvToHex } from "../utils";
import { createInitialState } from "../config";

/**
 * Opacity feature interface
 */
export interface OpacityFeature {
  element: HTMLElement;
  handle: HTMLElement;
  updateHandle: () => void;
  updateBackground: () => void;
  setDisabled: (disabled: boolean) => void;
}

/**
 * Adds an opacity/alpha bar with checkerboard background driven by core Slider.
 *
 * @param config - Color picker configuration
 * @returns Component enhancer function
 */
export const withOpacity =
  (config: ColorPickerConfig) =>
  <
    T extends {
      element: HTMLElement;
      getClass: (name: string) => string;
      emit: (event: string, data?: unknown) => void;
      state?: ColorPickerState;
      pickerContent?: HTMLElement;
      hue?: {
        element: HTMLElement;
      };
    },
  >(
    component: T,
  ): T & { opacity: OpacityFeature; state: ColorPickerState } => {
    const { element, getClass, emit } = component;

    const state: ColorPickerState =
      component.state || createInitialState(config);

    if (state.opacity === undefined) {
      state.opacity = config.opacity ?? 1;
    }

    const container = component.pickerContent || element;

    const opacityBar = document.createElement("div");
    opacityBar.className = getClass("colorpicker__opacity");

    const checkerboard = document.createElement("div");
    checkerboard.className = getClass("colorpicker__opacity-checkerboard");
    opacityBar.appendChild(checkerboard);

    const track = document.createElement("div");
    track.className = getClass("colorpicker__opacity-track");
    opacityBar.appendChild(track);

    const handle = document.createElement("div");
    handle.className = getClass("colorpicker__opacity-handle");
    opacityBar.appendChild(handle);

    const slider = createSlider({
      min: 0,
      max: 100,
      step: 1,
      snapToSteps: true,
      value: Math.round(state.opacity * 100),
      disabled: Boolean(config.disabled),
      ariaLabel: "Opacity",
      controlLabelOnly: true,
      showValue: false,
      valueFormatter: (v) => `${Math.round(v)}%`,
    });
    // The alpha gradient and handle stay physical LTR in dir="rtl" containers.
    slider.element.dir = "ltr";
    opacityBar.appendChild(slider.element);

    if (component.hue?.element) {
      component.hue.element.insertAdjacentElement("afterend", opacityBar);
    } else {
      container.appendChild(opacityBar);
    }

    const updateBackground = (): void => {
      const solidColor = hsvToHex(state.hsv.h, state.hsv.s, state.hsv.v);
      track.style.background = `linear-gradient(to right, transparent, ${solidColor})`;
    };

    const syncHandleVisual = (): void => {
      const percent = state.opacity * 100;
      handle.style.left = `${percent}%`;
      const solidColor = hsvToHex(state.hsv.h, state.hsv.s, state.hsv.v);
      handle.style.backgroundColor = solidColor;
      handle.style.opacity = String(state.opacity);
    };

    const updateHandle = (): void => {
      syncHandleVisual();
      slider.setValue(Math.round(state.opacity * 100), false);
    };

    const updateOpacity = (opacity: number, isCommit: boolean): void => {
      state.opacity = opacity;
      syncHandleVisual();
      state.refs.input?.update?.();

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
      state.dragTarget = "opacity";
      element.classList.add(getClass("colorpicker--dragging"));
    });

    slider.on("input", (ev) => {
      // Keyboard steps commit directly via `change`; do not add an extra `input`.
      if (ev.originalEvent?.type === "keydown") return;
      updateOpacity(Math.round(ev.value) / 100, false);
    });

    slider.on("change", (ev) => {
      updateOpacity(Math.round(ev.value) / 100, true);
    });

    slider.on("end", () => {
      state.isDragging = false;
      state.dragTarget = null;
      element.classList.remove(getClass("colorpicker--dragging"));
    });

    // Preserve 3.3.0 opacity keyboard parity: PageUp/PageDown are no-ops.
    const handleSliderKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "PageUp" || e.key === "PageDown") {
        e.stopImmediatePropagation();
      }
    };
    slider.element.addEventListener("keydown", handleSliderKeyDown, true);

    const setDisabled = (isDisabled: boolean): void => {
      if (isDisabled) slider.disable();
      else slider.enable();
    };

    state.refs.opacity = { updateBackground, updateHandle };

    updateBackground();
    updateHandle();

    const opacityFeature: OpacityFeature = {
      element: opacityBar,
      handle,
      updateHandle,
      updateBackground,
      setDisabled,
    };

    const originalDestroy = (component as any).lifecycle?.destroy;
    if (originalDestroy) {
      (component as any).lifecycle.destroy = () => {
        slider.element.removeEventListener("keydown", handleSliderKeyDown, true);
        slider.destroy();
        opacityBar.remove();
        originalDestroy();
      };
    }

    return {
      ...component,
      state,
      opacity: opacityFeature,
    };
  };
