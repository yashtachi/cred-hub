export interface Me {
  uid: string;
  email: string;
  role: string;
  organization: string;
  organizationId: string;
  displayName: string;
  initials: string;
  canPublish: boolean;
}

export interface Payer {
  id: string;
  code: string;
  name: string;
  description: string;
  openUpdates: number;
  ackRate: number;
}

export interface Attachment {
  id: string;
  fileUrl: string;
  filename: string;
  contentType: string;
  isImage: boolean;
  uploadedByName: string;
  uploadedAt: string;
}

export interface UpdateItem {
  id: string;
  payerId: string;
  payerName: string;
  payerCode: string;
  title: string;
  body: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  status: 'draft' | 'published';
  affectedTeams: string;
  actionRequired: string;
  ackRequired: boolean;
  effectiveDate: string | null;
  expiryDate: string | null;
  createdAt: string;
  seenCount: number;
  isAcknowledged: boolean;
  attachmentCount: number;
}

export interface Comment {
  id: string;
  body: string;
  createdAt: string;
  authorName: string;
  authorRole: string;
  authorInitials: string;
}

export interface UpdateDetail extends UpdateItem {
  comments: Comment[];
  attachments: Attachment[];
  totalMembers: number;
  readBy: { name: string; role: string }[];
  notReadBy: { name: string; role: string }[];
  supersedesTitle: string | null;
  createdByName: string;
}

export interface ProcessStep {
  id: string;
  code: string;
  title: string;
  description: string;
  order: number;
}

export interface QualityRule {
  id: string;
  code: string;
  title: string;
  description: string;
  isCommonError: boolean;
  order: number;
}

export interface FAQ {
  id: string;
  question: string;
  answer: string;
  topic: 'general' | 'quality';
  order: number;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  createdAt: string;
  authorName: string;
}

export interface Document {
  id: string;
  payerId: string;
  title: string;
  version: string;
  description: string;
  isCurrent: boolean;
  uploadedByName: string;
  uploadedAt: string;
}

export interface KnownIssue {
  id: string;
  payerId: string;
  title: string;
  description: string;
  status: 'open' | 'monitoring' | 'resolved';
  reportedByName: string;
  createdAt: string;
}

export type RepositoryCategory = 'process' | 'payer_forms' | 'reference' | 'templates' | 'quality_sample';

export interface RepositoryDocument {
  id: string;
  title: string;
  category: RepositoryCategory;
  categoryLabel: string;
  description: string;
  fileUrl: string | null;
  isSample: boolean;
  uploadedByName: string;
  uploadedAt: string;
}

export interface ReviewChecklistItem {
  id: string;
  text: string;
  order: number;
}

export interface BestPractice {
  id: string;
  title: string;
  description: string;
  order: number;
}

export interface TrainingMaterial {
  id: string;
  title: string;
  description: string;
  url: string;
  order: number;
}

export interface NewUpdatePayload {
  payerId: string;
  title: string;
  body: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  status: 'draft' | 'published';
  affectedTeams: string;
  actionRequired: string;
  ackRequired: boolean;
  effectiveDate: string | null;
}

export interface Dashboard {
  newUpdates: number;
  announcements: number;
  pendingAck: number;
  teamAckRate: number;
  needsAttention: UpdateItem[];
  recentActivity: UpdateItem[];
}
