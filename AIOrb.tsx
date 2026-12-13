'use client';

// React / Next.js wrapper for <ai-orb>. Works with React 18 and 19.
// Copy ai-orb.js, ai-orb.d.ts and this file into the same folder.

import {
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type {
  AIOrbAwakeState,
  AIOrbChangeDetail,
  AIOrbElement,
  AIOrbQuality,
  AIOrbState,
  AIOrbTheme,
} from './ai-orb';

export type { AIOrbAwakeState, AIOrbChangeDetail, AIOrbElement, AIOrbQuality, AIOrbState, AIOrbTheme };

export interface AIOrbProps {
  /** Controlled state. Moving away from 'sleeping' plays the wake animation. Leave undefined to drive it with the ref instead. */
  state?: AIOrbState;
  theme?: AIOrbTheme;
  /** 1–4 hex colours, e.g. ['#25e2f4', '#3d7ff8', '#8a4df6', '#e341d6']. */
  colors?: string | string[];
  /** Orb radius in CSS px (default: responsive). */
  orbSize?: number;
  /** Vertical position of the orb's centre, 0–1 of the element's height (default 0.42). */
  orbY?: number;
  quality?: AIOrbQuality;
  /** Mirror image on the "floor" (default true). */
  reflection?: boolean;
  /** Paint the built-in light/dark gradient behind the orb (default true). */
  background?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Overlay content (captions, buttons). It can use --ai-orb-cx / --ai-orb-cy / --ai-orb-r to line up with the orb. */
  children?: ReactNode;
  onStateChange?: (detail: AIOrbChangeDetail) => void;
}

export interface AIOrbHandle {
  wake(next?: AIOrbAwakeState): Promise<void>;
  sleep(): Promise<void>;
  setLevel(level: number | null): void;
  readonly element: AIOrbElement | null;
}

let loader: Promise<unknown> | null = null;
const loadElement = () => (loader ??= import('./ai-orb.js'));

async function defined(el: AIOrbElement | null): Promise<AIOrbElement | null> {
  await loadElement();
  await customElements.whenDefined('ai-orb');
  return el;
}

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export const AIOrb = forwardRef<AIOrbHandle, AIOrbProps>(function AIOrb(
  {
    state,
    theme = 'auto',
    colors,
    orbSize,
    orbY,
    quality,
    reflection = true,
    background = true,
    className,
    style,
    children,
    onStateChange,
  },
  ref,
) {
  const el = useRef<AIOrbElement | null>(null);
  const onChange = useRef(onStateChange);
  onChange.current = onStateChange;

  // the element touches window/WebGL, so it is only loaded in the browser
  useEffect(() => {
    void loadElement();
  }, []);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const handler = (e: Event) => onChange.current?.((e as CustomEvent<AIOrbChangeDetail>).detail);
    node.addEventListener('statechange', handler);
    return () => node.removeEventListener('statechange', handler);
  }, []);

  // React 18 doesn't map className onto custom elements
  useIsomorphicLayoutEffect(() => {
    if (el.current) el.current.className = className ?? '';
  }, [className]);

  useImperativeHandle(
    ref,
    () => ({
      wake: async (next) => {
        await (await defined(el.current))?.wake(next);
      },
      sleep: async () => {
        await (await defined(el.current))?.sleep();
      },
      setLevel: (level) => {
        el.current?.setLevel?.(level);
      },
      get element() {
        return el.current;
      },
    }),
    [],
  );

  return createElement(
    'ai-orb',
    {
      ref: el,
      state,
      theme,
      colors: Array.isArray(colors) ? colors.join(' ') : colors,
      'orb-size': orbSize,
      'orb-y': orbY,
      quality,
      reflection: reflection ? undefined : 'off',
      background: background ? undefined : 'none',
      style,
      suppressHydrationWarning: true,
    },
    children,
  );
});
