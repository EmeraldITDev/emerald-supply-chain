import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Mail, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/services/api";

type RecipientSettings = { emails: string[] };

export function PoWorkflowNotificationRecipients() {
  const [emails, setEmails] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const response = await apiRequest<RecipientSettings>("/settings/po-workflow-notifications");
      if (cancelled) return;
      if (response.success && response.data) {
        setEmails(response.data.emails);
      } else {
        toast.error(response.error || "Could not load PO notification recipients.");
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const addEmail = () => {
    const email = draft.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (emails.includes(email)) {
      toast.error("That address is already on the list.");
      return;
    }
    if (emails.length >= 50) {
      toast.error("You can add up to 50 email addresses.");
      return;
    }
    setEmails((current) => [...current, email]);
    setDraft("");
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await apiRequest<RecipientSettings>("/settings/po-workflow-notifications", {
        method: "PUT",
        body: JSON.stringify({ emails }),
      });
      if (!response.success || !response.data) {
        toast.error(response.error || "Could not save PO notification recipients.");
        return;
      }
      setEmails(response.data.emails);
      toast.success("PO notification recipients saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Mail className="h-5 w-5" />
          <CardTitle>PO approval and rejection copies</CardTitle>
        </div>
        <CardDescription>
          These addresses receive individual copies of signed and rejected PO emails. Other recipients will not see these addresses.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading recipients…
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <Input
                type="email"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addEmail();
                  }
                }}
                placeholder="name@example.com"
                aria-label="Email address to add"
              />
              <Button type="button" variant="outline" onClick={addEmail} disabled={!draft.trim()}>
                <Plus className="mr-2 h-4 w-4" />
                Add
              </Button>
            </div>
            {emails.length ? (
              <div className="flex flex-wrap gap-2">
                {emails.map((email) => (
                  <Badge key={email} variant="secondary" className="gap-1 py-1 pl-3 pr-1">
                    {email}
                    <button
                      type="button"
                      className="ml-1 rounded-full p-1 hover:bg-muted"
                      onClick={() => setEmails((current) => current.filter((item) => item !== email))}
                      aria-label={`Remove ${email}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No additional copy recipients are configured.</p>
            )}
            <Button onClick={save} disabled={saving}>
              {saving ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving…</>
              ) : (
                "Save recipients"
              )}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
