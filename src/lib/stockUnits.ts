export function wholeUnits(unit?: string) {
  return /^(each|ea|pcs?|pieces?|units?|kits?|packs?|sets?|boxes|box|cases?)$/i.test(unit?.trim() ?? "");
}
