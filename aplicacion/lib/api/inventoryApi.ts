import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';
import { toCallableError } from '../callableError';

type SessionPayload = {
    role?: string | null;
    deviceId?: string | null;
    operarioId?: string | null;
    operarioName?: string | null;
};

type InventoryOp = 'ubicar' | 'ubicarMulti' | 'retirar' | 'retirarDeUbicacion' | 'mover' | 'reubicar' | 'emptyShelf' | 'editarCantidad';

interface InventoryOperateParams {
    op: InventoryOp;
    payload: Record<string, unknown>;
    session?: SessionPayload;
    opId?: string;
}

const generateUUID = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
};

const INVENTORY_CALL_TIMEOUT_MS = 15_000;

const callInventoryOperate = async ({ op, payload, session, opId }: InventoryOperateParams) => {
    // 15 s y no los 70 s por defecto: con WiFi sin datos el operario no espera un minuto.
    // La operación puede haber llegado igualmente; el opId evita que al repetirla se duplique.
    const callable = httpsCallable(functions, 'shelfOperate', { timeout: INVENTORY_CALL_TIMEOUT_MS });
    try {
        const result = await callable({ op, payload, session, opId: opId || generateUUID() });
        return (result?.data || {}) as { ok?: boolean; opId?: string; positions?: string[] };
    } catch (error: unknown) {
        throw toCallableError(error);
    }
};

/** @deprecated Legacy inventory operate — usa shelfOperate en su lugar */
const callLegacyInventoryOperate = async (op: 'assign' | 'remove' | 'move' | 'emptyShelf', payload: Record<string, unknown>, opId?: string) => {
    const callable = httpsCallable(functions, 'inventoryOperate');
    const result = await callable({ op, payload, opId: opId || generateUUID() });
    return (result?.data || {}) as { ok?: boolean; opId?: string; positions?: string[] };
};

export const inventoryApi = {
    // ── v3 (shelfOperate) — usar estas ───────────────────────────────────────
    ubicar: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'ubicar', payload, session, opId }),
    ubicarMulti: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'ubicarMulti', payload, session, opId }),
    retirar: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'retirar', payload, session, opId }),
    retirarDeUbicacion: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'retirarDeUbicacion', payload, session, opId }),
    editarCantidad: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'editarCantidad', payload, session, opId }),
    mover: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'mover', payload, session, opId }),
    /** Mover entre estanterías distintas (dentro de la misma, usa mover). */
    reubicar: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'reubicar', payload, session, opId }),
    emptyShelf: (payload: Record<string, unknown>, session?: SessionPayload, opId?: string) => callInventoryOperate({ op: 'emptyShelf', payload, session, opId }),
    // ── Legacy (inventoryOperate) — deprecated, eliminar en v4 ─────────────
    /** @deprecated Usa shelfOperate. Solo para AppLegacy. */
    assign: (payload: Record<string, unknown>, opId?: string) => callLegacyInventoryOperate('assign', payload, opId),
    /** @deprecated Usa shelfOperate. Solo para AppLegacy. */
    remove: (payload: Record<string, unknown>, opId?: string) => callLegacyInventoryOperate('remove', payload, opId),
    /** @deprecated Usa shelfOperate. Solo para AppLegacy. */
    move: (payload: Record<string, unknown>, opId?: string) => callLegacyInventoryOperate('move', payload, opId),
    /** @deprecated Usa shelfOperate. Solo para AppLegacy. */
    emptyShelfLegacy: (payload: Record<string, unknown>, opId?: string) => callLegacyInventoryOperate('emptyShelf', payload, opId),
};


