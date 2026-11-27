import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";

type MyLand = {
  landowner: {
    name: string;
    email: string;
    phone: string;
    address: string;
    verificationStatus: string;
  } | null;
  parcels: {
    id: string;
    parcelIdentifier: string;
    surveyNumber: string;
    village: string;
    district: string;
    landAreaAcres: number;
    acquisitionStatus: string;
    compensationStatus: string;
    project: { id: string; name: string; identifier: string } | null;
  }[];
};

export function MyLandPage() {
  const [data, setData] = useState<MyLand | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<MyLand>("/landowners/me", { signal: controller.signal })
      .then(setData)
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  if (loading)
    return (
      <div className="dashboard-page space-y-4" aria-busy="true">
        <Skeleton className="h-24" />
        <Skeleton className="h-48" />
      </div>
    );
  if (failed)
    return (
      <div className="dashboard-page">
        <ErrorState
          onRetry={() => {
            setFailed(false);
            setLoading(true);
            setRetry((value) => value + 1);
          }}
        />
      </div>
    );

  return (
    <div className="dashboard-page space-y-6">
      <header className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" />
            LANDOWNER PORTAL
          </div>
          <h1>My land</h1>
          <p>Parcel records linked to your signed-in account.</p>
        </div>
      </header>
      {data?.landowner ? (
        <Card>
          <CardHeader>
            <CardTitle>{data.landowner.name}</CardTitle>
            <CardDescription>{data.landowner.address || "Address not provided"}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>{data.landowner.email || "No email on record"}</span>
            <span>{data.landowner.phone}</span>
            <Badge>{data.landowner.verificationStatus.replaceAll("_", " ")}</Badge>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title="No land record is linked yet"
          description="Contact your acquisition office to link your approved landowner profile to this account."
        />
      )}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Linked parcels</h2>
          <p className="text-sm text-muted-foreground">
            Only parcel records associated with your landowner profile are shown.
          </p>
        </div>
        {data?.parcels.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.parcels.map((parcel) => (
              <Card key={parcel.id}>
                <CardHeader>
                  <CardDescription>{parcel.project?.name ?? "Acquisition project"}</CardDescription>
                  <CardTitle>{parcel.parcelIdentifier}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  <p>
                    Survey {parcel.surveyNumber} · {parcel.village}, {parcel.district}
                  </p>
                  <p>{parcel.landAreaAcres.toLocaleString("en-IN")} acres</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge>{parcel.acquisitionStatus.replaceAll("_", " ")}</Badge>
                    <Badge tone="neutral">
                      Compensation: {parcel.compensationStatus.replaceAll("_", " ")}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-8 text-sm text-muted-foreground">
              No parcel records are linked to this account.
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
