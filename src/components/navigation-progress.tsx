"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type ProjectHandoff = {
  overlay: HTMLElement;
  projectId: string;
  sourcePath: string;
  targetPath: string;
};

function isInternalNavigation(anchor: HTMLAnchorElement) {
  const rawHref = anchor.getAttribute("href");
  if (!rawHref) return false;
  if (rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;

  const currentUrl = new URL(window.location.href);
  const nextUrl = new URL(anchor.href, currentUrl);

  if (nextUrl.origin !== currentUrl.origin) return false;
  if (nextUrl.pathname === currentUrl.pathname && nextUrl.search === currentUrl.search) return false;

  return true;
}

function supportsMotion() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isProjectWorkbenchPath(pathname: string) {
  return /^\/projects\/[^/]+$/.test(pathname) && pathname !== "/projects/new";
}

function createProjectOverlay(card: HTMLElement) {
  const overlay = card.cloneNode(true) as HTMLElement;
  const rect = card.getBoundingClientRect();

  overlay.setAttribute("aria-hidden", "true");
  overlay.classList.add("route-handoff-card");
  overlay.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));

  Object.assign(overlay.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });

  return overlay;
}

async function animateProjectHandoff(handoff: ProjectHandoff) {
  const overlay = handoff.overlay;

  const target = await new Promise<HTMLElement | null>((resolve) => {
    let frame = 0;

    const findTarget = () => {
      const nextTarget = document.querySelector<HTMLElement>(
        `[data-project-handoff-target="${handoff.projectId}"]`,
      );

      if (nextTarget) {
        resolve(nextTarget);
        return;
      }

      frame += 1;
      if (frame >= 30) {
        resolve(null);
        return;
      }

      window.requestAnimationFrame(findTarget);
    };

    window.requestAnimationFrame(findTarget);
  });

  if (!target || !overlay.isConnected) {
    overlay.remove();
    return;
  }

  const startRect = overlay.getBoundingClientRect();
  const endRect = target.getBoundingClientRect();
  const translateX = endRect.left - startRect.left;
  const translateY = endRect.top - startRect.top;
  const scaleX = endRect.width / Math.max(startRect.width, 1);
  const scaleY = endRect.height / Math.max(startRect.height, 1);
  const targetRadius = window.getComputedStyle(target).borderRadius;

  target.dataset.handoffState = "arriving";

  const overlayAnimation = overlay.animate(
    [
      {
        opacity: 1,
        transform: "translate3d(0, 0, 0) scale(1)",
        borderRadius: overlay.style.borderRadius || targetRadius,
      },
      {
        opacity: 0.18,
        transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`,
        borderRadius: targetRadius,
      },
    ],
    {
      duration: 320,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards",
    },
  );

  const targetAnimation = target.animate(
    [
      {
        opacity: 0.56,
        transform: "translate3d(0, 10px, 0) scale(0.994)",
      },
      {
        opacity: 1,
        transform: "translate3d(0, 0, 0) scale(1)",
      },
    ],
    {
      duration: 260,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "both",
    },
  );

  await Promise.allSettled([overlayAnimation.finished, targetAnimation.finished]);

  overlay.remove();
  target.dataset.handoffState = "arrived";
  window.setTimeout(() => {
    if (target.dataset.handoffState === "arrived") {
      delete target.dataset.handoffState;
    }
  }, 520);
}

export function NavigationProgress() {
  const pathname = usePathname();
  const firstPaintRef = useRef(true);
  const timeoutRef = useRef<number | null>(null);
  const projectHandoffRef = useRef<ProjectHandoff | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || !isInternalNavigation(anchor)) {
        return;
      }

      setActive(true);

      const currentUrl = new URL(window.location.href);
      const nextUrl = new URL(anchor.href, currentUrl);

      projectHandoffRef.current?.overlay.remove();
      projectHandoffRef.current = null;

      if (
        !supportsMotion() ||
        currentUrl.pathname !== "/projects" ||
        !isProjectWorkbenchPath(nextUrl.pathname)
      ) {
        return;
      }

      const card = anchor.closest<HTMLElement>("[data-project-handoff-card='true']");
      const projectId = card?.dataset.projectHandoffId;
      if (!card || !projectId) {
        return;
      }

      const overlay = createProjectOverlay(card);
      document.body.appendChild(overlay);

      projectHandoffRef.current = {
        overlay,
        projectId,
        sourcePath: currentUrl.pathname,
        targetPath: nextUrl.pathname,
      };
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, []);

  useEffect(() => {
    if (firstPaintRef.current) {
      firstPaintRef.current = false;
      return;
    }

    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      setActive(false);
    }, 220);

    const pendingHandoff = projectHandoffRef.current;
    if (pendingHandoff) {
      if (pendingHandoff.targetPath === pathname && supportsMotion()) {
        void animateProjectHandoff(pendingHandoff);
      } else {
        pendingHandoff.overlay.remove();
      }

      projectHandoffRef.current = null;
    }

    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, [pathname]);

  useEffect(() => {
    if (!active) return;

    const hardStop = window.setTimeout(() => {
      setActive(false);
    }, 6000);

    return () => {
      window.clearTimeout(hardStop);
    };
  }, [active]);

  useEffect(() => {
    return () => {
      projectHandoffRef.current?.overlay.remove();
      projectHandoffRef.current = null;
    };
  }, []);

  return <div aria-hidden="true" className={`route-progress ${active ? "active" : ""}`} />;
}
