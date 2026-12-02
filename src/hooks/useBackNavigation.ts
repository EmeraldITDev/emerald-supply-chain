import { useCallback } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Returns to the actual in-app origin when one exists.  A canonical fallback
 * is used for deep links (where the browser history has no router entry).
 */
export function useBackNavigation(fallback: string) {
  const navigate = useNavigate();
  const canGoBack = (() => {
    const index = (window.history.state as { idx?: number } | null)?.idx;
    return typeof index === "number" && index > 0;
  })();

  const goBack = useCallback(() => {
    if (canGoBack) {
      navigate(-1);
      return;
    }
    navigate(fallback);
  }, [canGoBack, fallback, navigate]);

  return { canGoBack, goBack };
}
