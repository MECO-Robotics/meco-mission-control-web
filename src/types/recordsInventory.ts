import type {
  AcquisitionMethod,
  ArtifactKind,
  ArtifactStatus,
  DomainReference,
  MaterialCategory,
  PartInstanceLocation,
  PurchaseApprovalStatus,
  PurchaseKind,
  PurchaseOrderStatus,
} from "./common";
import type { CadSourceMetadata } from "./recordsOrganization";

export interface MaterialRecord {
  id: string;
  name: string;
  category: MaterialCategory;
  unit: string;
  onHandQuantity: number | null;
  reorderPoint: number | null;
  location: string;
  preferredVendorId: string | null;
  notes: string;
  photoUrl?: string;
}

export interface MaterialTransactionRecord {
  id: string;
  operationId: string;
  materialId: string;
  movementType: "opening-balance" | "receipt" | "consumption" | "adjustment" | "physical-count";
  countedQuantity?: number;
  quantityDelta: number | null;
  reason: string;
  recordedAt: string;
  occurredAt?: string | null;
  sourceReference?: string;
  actorMemberId: string | null;
  taskId?: string;
  projectId?: string;
  purchaseItemId?: string;
  purchaseReceiptId?: string;
}

export interface ArtifactRecord {
  id: string;
  projectId: string;
  targetRefs: DomainReference[];
  kind: ArtifactKind;
  title: string;
  summary: string;
  status: ArtifactStatus;
  uri: string;
  updatedAt: string;
  photoUrl?: string;
}

export interface PartDefinitionRecord extends CadSourceMetadata {
  id: string;
  seasonId: string;
  activeSeasonIds?: string[];
  name: string;
  partNumber: string;
  vendorPartNumbers?: Record<string, string>;
  revision: string;
  iteration: number;
  isArchived?: boolean;
  isHardware?: boolean;
  type: string;
  defaultAcquisitionMethod: AcquisitionMethod;
  materialId: string | null;
  description: string;
  photoUrl?: string;
}

export interface PartInstanceRecord extends CadSourceMetadata {
  id: string;
  partDefinitionId: string;
  intendedSubsystemId: string | null;
  intendedMechanismId: string | null;
  location: PartInstanceLocation;
  readinessStatus?: "not-ready" | "blocked" | "qa" | "ready";
  photoUrl?: string;
}

export interface PurchaseQuoteRecord {
  id: string;
  vendorId: string;
  reference: string | null;
  amount: { amount: number; currency: string | null } | null;
  url?: string;
  expiresAt?: string | null;
  quotedAt: string | null;
}

export interface PurchaseReceiptRecord {
  id: string;
  /** Client operation key; absent on receipts created before idempotent receiving. */
  operationId?: string;
  quantity: number;
  location: string;
  receivedAt: string | null;
  partInstanceIds: string[];
}

export interface PurchaseItemRecord {
  id: string;
  taskId: string | null;
  seasonId?: string;
  projectId?: string | null;
  sourceStatus?: string | null;
  sourceReference?: string;
  kind: PurchaseKind;
  partDefinitionId: string | null;
  materialId: string | null;
  title: string;
  quantity: number | null;
  quotes: PurchaseQuoteRecord[];
  selectedQuoteId: string | null;
  approvalStatus: PurchaseApprovalStatus;
  approvedById: string | null;
  approvedAt: string | null;
  purchaseOrderNumber: string | null;
  orderStatus: PurchaseOrderStatus;
  finalCost: { amount: number; currency: string | null } | null;
  expectedDeliveryDate: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  orderedAt: string | null;
  deliveredAt: string | null;
  receipts?: PurchaseReceiptRecord[];
}

export interface VendorRecord {
  id: string;
  name: string;
  website: string | null;
  isArchived: boolean;
}
