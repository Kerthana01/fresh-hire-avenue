import { useEffect, useRef, useState } from "react";
import { createClientOnlyFn } from "@tanstack/react-start";
import {
  thumbnailKey,
  type ThumbnailFacts,
  type ThumbnailFormat,
  type ThumbnailTemplate,
} from "@/lib/job-thumbnails/model";

export const loadThumbnailRenderer = createClientOnlyFn(
  () => import("@/lib/job-thumbnails/render.client"),
);

export function useJobThumbnail(
  facts: ThumbnailFacts,
  template: ThumbnailTemplate,
  format: ThumbnailFormat,
  lazy = false,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const key = thumbnailKey(facts, template, format);
  const currentKey = useRef(key);
  currentKey.current = key;
  const [state, setState] = useState({ key: "", status: "loading", abbreviated: false });
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | undefined;
    const draw = () => {
      observer?.disconnect();
      timer = setTimeout(
        async () => {
          try {
            const { renderJobThumbnail } = await loadThumbnailRenderer();
            if (cancelled) return;
            const buffer = document.createElement("canvas");
            const result = await renderJobThumbnail(buffer, facts, template, format);
            if (cancelled || currentKey.current !== key) return;
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Canvas unavailable.");
            canvas.width = buffer.width;
            canvas.height = buffer.height;
            context.drawImage(buffer, 0, 0);
            buffer.width = 0;
            buffer.height = 0;
            setState({ key, status: "ready", abbreviated: result.abbreviated });
          } catch {
            if (!cancelled && currentKey.current === key)
              setState({ key, status: "error", abbreviated: false });
          }
        },
        lazy ? 0 : 120,
      );
    };
    if (lazy && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) draw();
        },
        { rootMargin: "200px" },
      );
      observer.observe(canvas);
    } else draw();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      observer?.disconnect();
    };
    // The key includes every drawing input; avoid redraws for other form fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lazy]);
  return {
    canvasRef,
    currentKey,
    key,
    status: state.key === key ? state.status : "loading",
    abbreviated: state.key === key && state.abbreviated,
  };
}
