import type { Timestamp } from 'firebase/firestore';

/** Estado posible de una alerta de urgencia. */
export type UrgentAlertStatus = 'active' | 'resolved';

/**
 * Alerta de urgencia — `urgent_alerts/{alertId}`.
 * Solo ADMIN/SUPERADMIN pueden crear y resolver (vía Cloud Functions).
 * Lectura: todos los usuarios registrados y dispositivos validados.
 *
 * El campo `resolved` es la fuente de verdad del estado:
 *   false → activa (aparece en UrgentAlertsBar)
 *   true  → resuelta (filtrada; solo visible en histórico de admin)
 */
export interface UrgentAlert {
  id?: string;
  text: string;
  articleCode: string;
  articleName?: string;
  orderId: string;
  orderNumber?: string;
  createdBy: string;         // uid del ADMIN que la creó
  createdByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  resolved: boolean;         // false = activa | true = resuelta
  resolvedAt: Timestamp | null;
  resolvedBy: string | null;
  resolvedByName: string | null;
}
