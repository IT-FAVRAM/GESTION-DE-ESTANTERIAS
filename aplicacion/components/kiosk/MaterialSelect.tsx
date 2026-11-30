import React from 'react';
import { getShelfDisplayName } from '../../lib/shelfDisplayNames';

interface MaterialSelectProps {
  shelves: string[];
  currentShelf: string;
  onSelectShelf: (code: string) => void;
}

const MaterialSelect: React.FC<MaterialSelectProps> = ({ shelves, currentShelf, onSelectShelf }) => (
  <select
    value={currentShelf}
    onChange={(e) => onSelectShelf(e.target.value)}
    aria-label="Estantería de materiales"
    className="min-h-11 shrink-0 rounded-lg border-2 border-violet-600 bg-white px-3 text-base font-black text-violet-700 touch-manipulation"
  >
    {shelves.map((code) => (
      <option key={code} value={code}>{getShelfDisplayName(code)}</option>
    ))}
  </select>
);

export default MaterialSelect;
