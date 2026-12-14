import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, Plus, Search } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ServerPaginationBar } from "@/components/ui/ServerPaginationBar";
import { useAuth } from "@/contexts/AuthContext";
import { usePaginatedListQuery } from "@/hooks/usePaginatedListQuery";
import { queryKeys } from "@/lib/queryKeys";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import { getScmRole } from "@/utils/scmRole";
import { canAccessRfqRequests, canCreateRfq, isRfqReviewer } from "@/utils/procurementAccess";
import { RfqStateBadge } from "@/components/rfq/RfqBadges";
import { formatRfqDateTime } from "@/components/rfq/rfqFormat";
import type { RfqListTab, RfqSummary } from "@/types/rfq-request";

const TABS: { value: RfqListTab; label: string; reviewerOnly?: boolean }[] = [
  { value: "all", label: "All" },
  { value: "mine", label: "Created by me" },
  { value: "pending_review", label: "Pending review", reviewerOnly: true },
  { value: "issued", label: "Approved / sent", reviewerOnly: true },
  { value: "awarding", label: "Award approval", reviewerOnly: true },
  { value: "completed", label: "Completed", reviewerOnly: true },
];

export default function RfqRequests() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = getScmRole(user);
  const reviewer = isRfqReviewer(role, user);
  const viewAll = reviewer || role === "executive" || role === "chairman";
  const canCreate = canCreateRfq(role, user);

  const [params, setParams] = useSearchParams();
  const defaultTab: RfqListTab = reviewer ? "pending_review" : "all";
  const tab = (params.get("tab") as RfqListTab) || defaultTab;
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const h = window.setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(h);
  }, [search]);

  const listParams = useMemo(() => ({ tab, q, page }), [tab, q, page]);
  const { items, pagination, isLoading, isError, error } = usePaginatedListQuery<RfqSummary>({
    queryKey: queryKeys.rfqRequests.list(listParams),
    queryFn: () => rfqRequestApi.list({ ...listParams, perPage: 20 }),
    enabled: canAccessRfqRequests(role, user),
  });

  if (user && !canAccessRfqRequests(role, user)) {
    return <Navigate to="/dashboard" replace />;
  }

  const visibleTabs = TABS.filter((t) => (t.reviewerOnly ? viewAll : true)).filter(
    (t) => !(t.value === "mine" && !canCreate),
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
              <ClipboardList className="h-6 w-6" /> Requests for Quotation
            </h1>
            <p className="text-sm text-muted-foreground">
              Multi-line RFQs: raised by department requisition creators, reviewed by the PM / SCD, then emailed to vendors.
            </p>
          </div>
          {canCreate && (
            <Button onClick={() => navigate("/rfq-requests/new")}>
              <Plus className="mr-2 h-4 w-4" /> New RFQ
            </Button>
          )}
        </div>

        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <Tabs
                value={tab}
                onValueChange={(v) => {
                  setParams({ tab: v }, { replace: true });
                  setPage(1);
                }}
              >
                <TabsList className="flex-wrap h-auto">
                  {visibleTabs.map((t) => (
                    <TabsTrigger key={t.value} value={t.value}>
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <div className="relative w-full lg:w-72">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search title or RFQ number…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <CardTitle className="sr-only">RFQ list</CardTitle>
            <CardDescription className="sr-only">Filtered RFQs</CardDescription>
          </CardHeader>
          <CardContent>
            {isError ? (
              <p className="py-8 text-center text-sm text-destructive">{error?.message || "Failed to load RFQs"}</p>
            ) : isLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
            ) : items.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No RFQs here yet.
                {canCreate && (
                  <>
                    {" "}
                    <Link to="/rfq-requests/new" className="text-primary underline">
                      Create one
                    </Link>
                    .
                  </>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>RFQ</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead className="text-center">Lines</TableHead>
                      <TableHead>Currencies</TableHead>
                      <TableHead className="text-center">Vendors</TableHead>
                      <TableHead className="text-center">Quotes</TableHead>
                      <TableHead>Deadline</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((r) => (
                      <TableRow
                        key={r.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/rfq-requests/${encodeURIComponent(r.id)}`)}
                      >
                        <TableCell>
                          <div className="font-medium">{r.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {r.formattedId}
                            {r.version > 1 ? ` · v${r.version}` : ""}
                            {r.createdBy ? ` · ${r.createdBy.name}` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{r.department || "—"}</TableCell>
                        <TableCell className="text-center">{r.lineCount}</TableCell>
                        <TableCell className="text-sm">{r.currencies.join(", ") || "—"}</TableCell>
                        <TableCell className="text-center">{r.vendorCount || "—"}</TableCell>
                        <TableCell className="text-center">{r.quotationCount || "—"}</TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          <span className={r.deadlinePassed ? "text-destructive" : undefined}>
                            {formatRfqDateTime(r.quotationDeadline)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <RfqStateBadge state={r.state} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <ServerPaginationBar pagination={pagination} page={page} onPageChange={setPage} className="mt-4" />
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
