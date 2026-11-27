import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

function scrollToPosition({ x, y }) {
  const root = document.documentElement;
  const previousBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  window.scrollTo(x, y);
  root.style.scrollBehavior = previousBehavior;
}

export default function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map());
  const initialLocationKey = useRef(location.key);
  const hasNavigated = useRef(false);

  useLayoutEffect(() => {
    window.history.scrollRestoration = "manual";

    if (location.key !== initialLocationKey.current) {
      hasNavigated.current = true;
    }

    if (!hasNavigated.current) {
      if (location.hash) {
        const target = document.getElementById(location.hash.slice(1));
        if (target) target.scrollIntoView();
      }
    } else if (navigationType === "POP") {
      scrollToPosition(positions.current.get(location.key) ?? { x: 0, y: 0 });
    } else if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        const root = document.documentElement;
        const previousBehavior = root.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        target.scrollIntoView();
        root.style.scrollBehavior = previousBehavior;
      } else {
        scrollToPosition({ x: 0, y: 0 });
      }
    } else {
      scrollToPosition({ x: 0, y: 0 });
    }

    const savePosition = () => {
      positions.current.set(location.key, {
        x: window.scrollX,
        y: window.scrollY,
      });
    };

    window.addEventListener("scroll", savePosition, { passive: true });
    return () => {
      savePosition();
      window.removeEventListener("scroll", savePosition);
    };
  }, [location.hash, location.key, navigationType]);

  return null;
}
