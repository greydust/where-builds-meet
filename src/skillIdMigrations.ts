const renamedSkillIds: Record<string, string> = {
  colorfulphoenix3: "ColorfulPhoenix",
  Rustling: "VerdantGust",
  CraneCry: "CranesCry",
  FiendishSquall: "EndOfGale",
  HarmoniousDrum: "RhythmOfAccord",
  PerfectDodgeCancel: "PerfectDodge",
  InnerBalanceStrike1: "InnerBalanceStrikeIII1",
  InnerBalanceStrikeBoth: "InnerBalanceStrikeIII2",
  InnerBalanceStrike1ThreeHits: "InnerBalanceStrikeIII1ThreeHits",
  InnerBalanceStrike2: "CrisscrossInnerBalanceStrikeIIICancel",
  InnerBalanceStrike2Cancel: "CrisscrossInnerBalanceStrikeIIICancel",
  SecondTrackSlashFollowup: "CrisscrossSecondTrackSlash1",
  SecondTrackSlashFollowup2Hits: "CrisscrossSecondTrackSlash2",
}

export function migrateSkillId(id: string): string {
  return renamedSkillIds[id] ?? id
}
