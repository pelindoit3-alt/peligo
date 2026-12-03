export function getRoomDisplaySlug(roomName: string, fallbackIndex?: number): string {
  const withoutPrefix = roomName
    .trim()
    .replace(/^(ruang\s+rapat|ruangan\s+rapat|ruang|ruangan)\s+/i, '');
  const clean = withoutPrefix.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (clean) return clean;
  return `ruang${fallbackIndex ?? 1}`;
}
