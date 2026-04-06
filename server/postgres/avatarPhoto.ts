export function buildAvatarPhotoUrl(name: string) {
  const normalized = name.trim() || "Pessoa Publica";
  const encodedName = encodeURIComponent(normalized);
  return `https://ui-avatars.com/api/?name=${encodedName}&background=0D8ABC&color=FFFFFF&size=256&format=png&rounded=true&bold=true`;
}
