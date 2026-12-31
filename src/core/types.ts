/** Shapes returned by the public MailPines HTTP API. */
export type Contact = { email: string; name?: string };

export type Attachment = {
  blobId: string;
  cid?: string;
  name?: string;
  size: number;
  type?: string;
  disposition?: string;
};

export type Message = {
  id: string;
  threadId?: string;
  subject: string;
  preview: string;
  receivedAt: string;
  from: Contact[];
  to: Contact[];
  replyTo?: Contact[];
  keywords: Record<string, boolean>;
  mailboxIds?: Record<string, boolean>;
  hasAttachment?: boolean;
  /** Only present once the message has been opened. */
  text?: string;
  html?: string;
  htmlClipped?: boolean;
  attachments?: Attachment[];
};

export type FolderRole = "inbox" | "starred" | "sent" | "drafts" | "archive" | "junk" | "trash";
/** "all" is only used for search. */
export type ListScope = FolderRole | "all";

export type Folder = {
  id: string;
  name: string;
  role: string | null;
  totalEmails: number;
  unreadEmails: number;
};

export type MailPage = { folders: Folder[]; messages: Message[]; total: number };

export type Address = {
  address: string;
  /** Set when this address is an alias that delivers into another mailbox. */
  target?: string | null;
  mb: number;
  used?: number;
  displayName?: string;
  ready?: boolean;
};

export type Domain = { name: string; active: boolean; checked?: string | null };

export type Plan = {
  id: string;
  name: string;
  status: string;
  renewsAt?: string | null;
  limits: {
    maxDomains: number;
    maxMailboxes: number;
    maxAliases: number;
    maxStorageMb: number;
    dailySends: number;
    monthlySends: number;
  };
  usage: { sentToday: number; sentMonth: number };
};

export type Activity = { action: string; subject: string; created: string };

export type Workspace = {
  user: { name: string; email: string; totpEnabled?: boolean; googleEmail?: string | null };
  addresses: Address[];
  domains: Domain[];
  events: Activity[];
  online: boolean;
  publicMail?: boolean;
  plan?: Plan;
};

export type DeviceSession = {
  id: string;
  created: string;
  expires: string;
  userAgent: string;
  current: boolean;
};

export type OutgoingFile = { name: string; size: number; mime?: string; base64: string; uri?: string };

export type Draft = {
  from: string;
  to: string;
  subject: string;
  body: string;
  /** Message id being answered, so the thread stays together. */
  reply?: string;
  file?: OutgoingFile;
};

export type Credentials = { token: string; mailbox: string; password: string };
