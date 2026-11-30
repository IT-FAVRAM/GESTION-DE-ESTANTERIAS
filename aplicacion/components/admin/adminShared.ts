export type AdminTab = 'shelves' | 'special' | 'chiefs' | 'reports' | 'messages';

export const ALL_TABS: Array<{ key: AdminTab; label: string; superadminOnly?: boolean }> = [
  { key: 'shelves', label: 'Estanterías', superadminOnly: true },
  { key: 'special', label: 'Ubicaciones Esp.', superadminOnly: true },
  { key: 'chiefs', label: 'Jefes por sección', superadminOnly: true },
  { key: 'reports', label: 'Informes' },
  { key: 'messages', label: 'Mensajes' },
];

export const linesToArray = (value: string) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);


