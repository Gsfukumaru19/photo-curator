export const CATEGORIES = [
  { id: 'dish', label: '料理', color: '#d97757', emoji: '🍽' },
  { id: 'drink', label: 'ドリンク', color: '#a85d9e', emoji: '🥂' },
  { id: 'interior', label: '内観', color: '#8b6f47', emoji: '🏠' },
  { id: 'exterior', label: '外観', color: '#6b8e7f', emoji: '🌳' },
  { id: 'other', label: 'その他', color: '#7a7a7a', emoji: '📷' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export function getCategory(id: string | null | undefined) {
  return CATEGORIES.find((c) => c.id === id);
}
