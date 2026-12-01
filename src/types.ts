export type UserRole = 'A' | 'B';

export interface PublicUser {
  id: string;
  email: string;
  displayName?: string;
  role: UserRole;
  familyCode: string | null;
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  email: string;
  displayName?: string;
  role: UserRole;
  joinedAt: string;
}

export interface FamilyGroup {
  code: string;
  createdByUserId: string;
  createdAt: string;
  members: FamilyMember[];
}

export interface Medicine {
  id: string;
  name: string;
  brand: string;
  origin: string;
  ingredients: string;
  price: number;
  image: string;
  uses: string;
  usage: string;
  warning: string;
  pharmacyName: string;
  pharmacyUrl: string;
}

export interface OrderItem {
  medicineId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  pharmacyName?: string;
  pharmacyUrl?: string;
}

export type OrderStatus = 'pending' | 'approved' | 'rejected';

export interface Order {
  id: string;
  familyCode: string;
  memberId: string;
  memberEmail: string;
  memberName?: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  createdAt: string;
  decidedAt?: string;
  decidedByEmail?: string;
  decidedByName?: string;
  decisionReason?: string;
}

export interface FamilyMessage {
  id: string;
  familyCode: string;
  senderId: string;
  senderEmail: string;
  senderName?: string;
  senderRole: UserRole;
  kind: 'user' | 'order_notification';
  text: string;
  createdAt: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  matchedProduct?: Medicine | null;
}

export type WsServerEvent =
  | { type: 'auth:ok'; familyCode: string | null }
  | { type: 'auth:error'; error: string }
  | { type: 'order:created'; order: Order }
  | { type: 'order:updated'; order: Order }
  | { type: 'chat:message'; message: FamilyMessage }
  | { type: 'family:updated'; family: FamilyGroup };
