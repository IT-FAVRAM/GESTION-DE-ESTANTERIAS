import { admin } from './firebaseAdmin';
import { normalizeRole } from './authz';

const normalizeEmail = (value?: string | null) => String(value || '').trim().toLowerCase();

const chunk = <T>(items: T[], size: number) => {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
};

export const getUsersByEmails = async (emails: string[]) => {
  const normalizedEmails = [...new Set(emails.map(normalizeEmail).filter(Boolean))];
  if (normalizedEmails.length === 0) {
    return [] as FirebaseFirestore.QueryDocumentSnapshot[];
  }

  const batches = await Promise.all(
    chunk(normalizedEmails, 10).map((group) =>
      admin.firestore().collection('usuarios').where('email', 'in', group).get(),
    ),
  );

  return batches.flatMap((snapshot) => snapshot.docs);
};

export const getUsersByRole = async (role: string) => {
  const normalizedRole = normalizeRole(role);
  const snapshot = await admin.firestore().collection('usuarios').where('role', '==', normalizedRole).get();
  return snapshot.docs;
};

export const getUserById = async (uid: string) => {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return [] as FirebaseFirestore.QueryDocumentSnapshot[];
  const doc = await admin.firestore().collection('usuarios').doc(cleanUid).get();
  return doc.exists ? [doc as FirebaseFirestore.QueryDocumentSnapshot] : [];
};

// La configuración casi nunca cambia y cada escritura de un hueco la pedía de nuevo: se guarda
// en memoria de la instancia 60 s. Un cambio en `config/app` tarda como mucho ese minuto en notarse.
const APP_CONFIG_TTL_MS = 60_000;
let appConfigCache: { value: Record<string, any>; readAt: number } | null = null;

export const getAppConfig = async (): Promise<Record<string, any>> => {
  if (appConfigCache && Date.now() - appConfigCache.readAt < APP_CONFIG_TTL_MS) return appConfigCache.value;
  const snapshot = await admin.firestore().collection('config').doc('app').get();
  const value = (snapshot.exists ? snapshot.data() || {} : {}) as Record<string, any>;
  appConfigCache = { value, readAt: Date.now() };
  return value;
};

// Only skip cleanup on known transient errors (server-side issues that may resolve).
// All other errors (unregistered token, invalid argument, sender-id mismatch,
// permission revoked, etc.) indicate a dead token that should be cleaned up.
const TRANSIENT_FCM_ERRORS = new Set([
  'messaging/internal',
  'messaging/unavailable',
  'messaging/server-unavailable',
  'messaging/too-many-topics',
  'messaging/quota-exceeded',
]);

const saveNotificationHistory = async (
  payload: { title: string; body: string; data?: Record<string, string> },
  result: { successCount: number; failureCount: number; totalTokens: number },
  recipientUserIds: string[],
) => {
  try {
    await admin.firestore().collection('notificationHistory').add({
      title: payload.title,
      body: payload.body,
      data: payload.data || null,
      sentAt: new Date().toISOString(),
      successCount: result.successCount,
      failureCount: result.failureCount,
      totalTokens: result.totalTokens,
      recipientUserIds,
    });
  } catch (err) {
    console.error('[sendPushToUsers] Error saving notification history:', err);
  }
};

export const sendPushToUsers = async (
  userDocs: FirebaseFirestore.QueryDocumentSnapshot[],
  payload: { title: string; body: string; data?: Record<string, string> },
) => {
  const tokens: string[] = [];
  const tokenOwners = new Map<string, string>();
  const recipientUserIds: string[] = [];

  userDocs.forEach((doc) => {
    const userData = doc.data();
    const userTokens = Array.isArray(userData?.fcmTokens) ? userData.fcmTokens : [];
    if (userTokens.length > 0) {
      recipientUserIds.push(doc.id);
    }
    userTokens.forEach((token: string) => {
      if (!token) return;
      tokens.push(token);
      tokenOwners.set(token, doc.id);
    });
  });

  if (tokens.length === 0) {
    return { successCount: 0, failureCount: 0 };
  }

  const FCM_BATCH_LIMIT = 500;
  let totalSuccess = 0;
  let totalFailure = 0;
  const allCleanupTasks: Array<Promise<unknown>> = [];

  for (let i = 0; i < tokens.length; i += FCM_BATCH_LIMIT) {
    const tokenBatch = tokens.slice(i, i + FCM_BATCH_LIMIT);
    const response = await admin.messaging().sendEachForMulticast({
      tokens: tokenBatch,
      notification: { title: payload.title, body: payload.body },
      data: payload.data,
      android: { priority: 'high' },
      webpush: { headers: { Urgency: 'high' } },
    });

    totalSuccess += response.successCount;
    totalFailure += response.failureCount;

    response.responses.forEach((item, index) => {
      if (item.success || !item.error) return;
      if (TRANSIENT_FCM_ERRORS.has(item.error.code)) return;
      const token = tokenBatch[index];
      const ownerId = tokenOwners.get(token);
      if (!ownerId) return;
      allCleanupTasks.push(
        admin.firestore().collection('usuarios').doc(ownerId).update({
          fcmTokens: admin.firestore.FieldValue.arrayRemove(token),
        }),
      );
    });
  }

  await Promise.all(allCleanupTasks);

  const result = {
    successCount: totalSuccess,
    failureCount: totalFailure,
    totalTokens: tokens.length,
  };

  if (result.successCount === 0 && result.failureCount > 0) {
    console.warn(
      `[sendPushToUsers] All sends failed: ${result.failureCount}/${result.totalTokens} tokens failed.`,
      { payload: { title: payload.title, body: payload.body } },
    );
  }

  // Save to notification history asynchronously (don't block the response)
  saveNotificationHistory(payload, result, recipientUserIds).catch(console.warn);

  return { successCount: result.successCount, failureCount: result.failureCount };
};

export const notifyUsersByEmails = async (
  emails: string[],
  payload: { title: string; body: string; data?: Record<string, string> },
) => sendPushToUsers(await getUsersByEmails(emails), payload);

export const notifyUsersByRole = async (
  role: string,
  payload: { title: string; body: string; data?: Record<string, string> },
) => sendPushToUsers(await getUsersByRole(role), payload);

export const notifyUserById = async (
  uid: string,
  payload: { title: string; body: string; data?: Record<string, string> },
) => sendPushToUsers(await getUserById(uid), payload);
