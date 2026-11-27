import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog } from "@/components/ui/dialog";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import {
  VERIFICATION_STATUSES,
  type Landowner,
  type LandownerInput,
  type PageResult,
  type Parcel,
} from "./project.types";

const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const tone = (status: string) =>
  status === "verified"
    ? "success"
    : status === "rejected"
      ? "danger"
      : status === "pending_review"
        ? "warning"
        : "neutral";

type LinkableAccount = {
  id: string;
  displayName: string;
  email: string;
  status: string;
  linkedLandownerId: string | null;
};

function LandownerDialog({
  value,
  parcels,
  accounts,
  onSaved,
}: {
  value: Landowner | null;
  parcels: Parcel[];
  accounts: LinkableAccount[];
  onSaved: (owner: Landowner) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(value?.name ?? "");
  const [email, setEmail] = useState(value?.email ?? "");
  const [phone, setPhone] = useState(value?.phone ?? "");
  const [address, setAddress] = useState(value?.address ?? "");
  const [verificationStatus, setVerificationStatus] = useState<LandownerInput["verificationStatus"]>(
    value?.verificationStatus ?? "unverified",
  );
  const [relatedParcelIds, setRelatedParcelIds] = useState<string[]>(value?.relatedParcelIds ?? []);
  const [userId, setUserId] = useState(value?.userId ?? "");
  const [documentType, setDocumentType] = useState<LandownerInput["documents"][number]["documentType"]>(
    value?.documents[0]?.documentType ?? "identity_proof",
  );
  const [documentStatus, setDocumentStatus] = useState<LandownerInput["documents"][number]["status"]>(
    value?.documents[0]?.status ?? "not_received",
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const payload: LandownerInput = {
      userId: userId || null,
      name,
      email,
      phone,
      address,
      verificationStatus,
      relatedParcelIds,
      documents: [{ documentType, status: documentStatus }],
    };
    try {
      const result = value
        ? await apiRequest<{ landowner: Landowner }>(`/landowners/${value.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ landowner: Landowner }>("/landowners", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      toast.success(value ? "Landowner updated" : "Landowner added", {
        description: "Protected record saved.",
      });
      onSaved(result.landowner);
      setOpen(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save landowner record.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      trigger={
        <Button variant={value ? "secondary" : "primary"} onClick={() => setOpen(true)}>
          {value ? (
            <>
              <Pencil size={14} /> Edit
            </>
          ) : (
            <>
              <Plus size={15} /> Add landowner
            </>
          )}
        </Button>
      }
      title={value ? "Update landowner record" : "Add a landowner"}
      description="Contact details are encrypted at rest and shown only to authorized land acquisition roles."
      open={open}
      onOpenChange={setOpen}
      footer={
        <>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="landowner-form" disabled={saving}>
            {saving ? "Saving…" : "Save protected record"}
          </Button>
        </>
      }
    >
      <form id="landowner-form" className="landowner-form" onSubmit={(event) => void submit(event)}>
        <div className="project-form-grid">
          <FormField label="Landowner name" htmlFor="landowner-name">
            <Input
              id="landowner-name"
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={160}
              required
            />
          </FormField>
          <FormField label="Phone" htmlFor="landowner-phone">
            <Input
              id="landowner-phone"
              autoComplete="off"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              minLength={8}
              maxLength={24}
              required
            />
          </FormField>
          <FormField label="Email (optional)" htmlFor="landowner-email">
            <Input
              id="landowner-email"
              autoComplete="off"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={254}
            />
          </FormField>
          <FormField label="Verification" htmlFor="landowner-status">
            <Select
              id="landowner-status"
              value={verificationStatus}
              onChange={(event) =>
                setVerificationStatus(event.target.value as LandownerInput["verificationStatus"])
              }
            >
              {VERIFICATION_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {label(item)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Portal account"
            htmlFor="landowner-account"
            hint="Only an active or pending Landowner account can be linked. Pending accounts must be activated before sign-in."
          >
            <Select id="landowner-account" value={userId} onChange={(event) => setUserId(event.target.value)}>
              <option value="">No account linked</option>
              {accounts
                .filter((account) => !account.linkedLandownerId || account.linkedLandownerId === value?.id)
                .map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.displayName} · {account.email} ({account.status})
                  </option>
                ))}
            </Select>
          </FormField>
          <div className="project-form-full">
            <FormField label="Address" htmlFor="landowner-address">
              <Textarea
                id="landowner-address"
                autoComplete="off"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                maxLength={500}
                rows={2}
              />
            </FormField>
          </div>
          <div className="project-form-full">
            <span className="form-label">Related parcels</span>
            <div className="parcel-choice-list">
              {parcels.length ? (
                parcels.map((parcel) => (
                  <label key={parcel.id} className="parcel-choice">
                    <input
                      type="checkbox"
                      checked={relatedParcelIds.includes(parcel.id)}
                      onChange={(event) =>
                        setRelatedParcelIds((current) =>
                          event.target.checked
                            ? [...current, parcel.id]
                            : current.filter((id) => id !== parcel.id),
                        )
                      }
                    />
                    <span>
                      <strong>{parcel.parcelIdentifier}</strong>
                      <small>
                        {parcel.village}, {parcel.district} · {parcel.landAreaAcres} acres
                      </small>
                    </span>
                  </label>
                ))
              ) : (
                <span className="form-hint">Create parcel records before linking land.</span>
              )}
            </div>
          </div>
          <FormField label="Document type" htmlFor="landowner-doc-type">
            <Select
              id="landowner-doc-type"
              value={documentType}
              onChange={(event) =>
                setDocumentType(event.target.value as LandownerInput["documents"][number]["documentType"])
              }
            >
              <option value="identity_proof">Identity proof</option>
              <option value="title_deed">Title deed</option>
              <option value="consent">Consent</option>
              <option value="other">Other</option>
            </Select>
          </FormField>
          <FormField label="Document status" htmlFor="landowner-doc-status">
            <Select
              id="landowner-doc-status"
              value={documentStatus}
              onChange={(event) =>
                setDocumentStatus(event.target.value as LandownerInput["documents"][number]["status"])
              }
            >
              <option value="not_received">Not received</option>
              <option value="received">Received</option>
              <option value="verified">Verified</option>
            </Select>
          </FormField>
        </div>
        {error && (
          <p className="auth-inline-error" role="alert">
            {error}
          </p>
        )}
        <p className="sensitive-data-note">
          <ShieldCheck size={14} /> Demo records only. This phase stores document status metadata, not
          uploaded files.
        </p>
      </form>
    </Dialog>
  );
}

export function LandownerPage() {
  const [owners, setOwners] = useState<Landowner[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [accounts, setAccounts] = useState<LinkableAccount[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const loadRecords = useCallback(async () => {
    setFailed(false);
    try {
      const [ownerResult, parcelResult, accountResult] = await Promise.all([
        apiRequest<PageResult<Landowner>>("/landowners?page=1&pageSize=100"),
        apiRequest<PageResult<Parcel>>("/parcels?page=1&pageSize=100"),
        apiRequest<{ items: LinkableAccount[] }>("/landowners/linkable-accounts"),
      ]);
      setOwners(ownerResult.items);
      setParcels(parcelResult.items);
      setAccounts(accountResult.items);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRecords(), 0);
    return () => window.clearTimeout(timer);
  }, [loadRecords]);

  const columns: Column<Landowner>[] = [
    {
      key: "name",
      header: "Landowner",
      render: (owner) => (
        <span className="project-title-link">
          <strong>{owner.name}</strong>
          <small>
            {owner.email || "Email not provided"} · {owner.phone}
          </small>
        </span>
      ),
    },
    {
      key: "parcels",
      header: "Related parcels",
      render: (owner) => <span className="muted-cell">{owner.relatedParcelIds.length} linked</span>,
    },
    {
      key: "documents",
      header: "Documents",
      render: (owner) => (
        <span className="muted-cell">
          {owner.documents.length
            ? owner.documents.map((doc) => label(doc.status)).join(", ")
            : "None recorded"}
        </span>
      ),
    },
    {
      key: "verification",
      header: "Verification",
      render: (owner) => (
        <Badge tone={tone(owner.verificationStatus)}>{label(owner.verificationStatus)}</Badge>
      ),
    },
    {
      key: "edit",
      header: "",
      align: "right",
      render: (owner) => (
        <LandownerDialog
          key={owner.id}
          value={owner}
          parcels={parcels}
          accounts={accounts}
          onSaved={(updated) => {
            setOwners((current) => current.map((item) => (item.id === updated.id ? updated : item)));
            void loadRecords();
          }}
        />
      ),
    },
  ];
  const filtered = owners.filter((owner) =>
    [owner.name, owner.email, owner.phone].join(" ").toLowerCase().includes(filter.trim().toLowerCase()),
  );

  return (
    <div className="dashboard-page landowner-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> RESTRICTED PERSONAL DATA
          </div>
          <h1>Landowner management</h1>
          <p>Maintain protected ownership, contact, verification, and document status records.</p>
        </div>
        <LandownerDialog
          value={null}
          parcels={parcels}
          accounts={accounts}
          onSaved={(owner) => {
            setOwners((current) => [owner, ...current]);
            void loadRecords();
          }}
        />
      </div>
      <div className="demo-banner">
        <span className="demo-label">SENSITIVE · DEMO</span>
        <span>
          Landowner contact information is encrypted in MongoDB and this workspace is restricted to approved
          roles.
        </span>
      </div>
      <Card className="project-list-card">
        <CardHeader>
          <div>
            <CardTitle>Landowner register</CardTitle>
            <CardDescription>
              {owners.length} records · Contact details are visible only on this permission-checked page
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="project-filters">
            <Input
              aria-label="Search loaded landowner records"
              placeholder="Search name or contact"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
          {loading ? (
            <div className="project-skeleton">
              <Skeleton className="h-10" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : failed ? (
            <ErrorState
              onRetry={() => {
                setLoading(true);
                void loadRecords();
              }}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No landowner records"
              description="Create synthetic demonstration records to link them with parcels."
              action={
                <LandownerDialog
                  value={null}
                  parcels={parcels}
                  accounts={accounts}
                  onSaved={(owner) => {
                    setOwners((current) => [owner, ...current]);
                    void loadRecords();
                  }}
                />
              }
            />
          ) : (
            <DataTable columns={columns} rows={filtered} caption="Restricted landowner records" />
          )}
        </CardContent>
      </Card>
      <p className="dashboard-footnote">
        Document uploads are not configured in this phase. The record stores document type and verification
        status only.
      </p>
    </div>
  );
}
