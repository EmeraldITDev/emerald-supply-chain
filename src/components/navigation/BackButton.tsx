import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBackNavigation } from "@/hooks/useBackNavigation";

interface BackButtonProps {
  fallbackTo: string;
  label?: string;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
}

export function BackButton({
  fallbackTo,
  label = "Back",
  variant = "ghost",
  size = "default",
  className,
}: BackButtonProps) {
  const { canGoBack, goBack } = useBackNavigation(fallbackTo);
  const iconOnly = size === "icon";

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={goBack}
      aria-label={canGoBack ? "Go back to the previous page" : label}
    >
      <ArrowLeft className={iconOnly ? "h-4 w-4" : "mr-2 h-4 w-4"} aria-hidden="true" />
      {!iconOnly && (canGoBack ? "Back" : label)}
    </Button>
  );
}
