import { gearData, type GearAffixSummary } from "@/gear"
import { gameText, t } from "@/i18n"

export function GearAffixSummaryList({
  summary,
  baseline,
}: {
  summary: GearAffixSummary
  baseline?: GearAffixSummary
}) {
  const baselineCounts = baseline ? new Map(baseline.affixes.map(entry => [entry.key, entry.count])) : undefined
  const summaryKeys = new Set(summary.affixes.map(entry => entry.key))
  const removed = baseline ? baseline.affixes.filter(entry => !summaryKeys.has(entry.key)) : []

  if (!summary.affixes.length && !removed.length) {
    return <p className="build-affix-summary-empty">{t("ui.buildTab.noAffixes")}</p>
  }

  return (
    <ol className="build-affix-summary-list">
      {summary.affixes.map(({ key, count }) => {
        const delta = baselineCounts ? count - (baselineCounts.get(key) ?? 0) : 0
        return (
          <li key={key} data-affix-delta={delta > 0 ? "positive" : delta < 0 ? "negative" : undefined}>
            <span>{gameText(gearData.affixes[key]?.name ?? key)}</span>
            {baseline ? (
              <span className="build-affix-count-cell">
                <strong>×{count}</strong>
                {delta !== 0 && (
                  <em className={`build-affix-delta ${delta > 0 ? "positive" : "negative"}`}>
                    {delta > 0 ? `+${delta}` : String(delta)}
                  </em>
                )}
              </span>
            ) : (
              <strong>×{count}</strong>
            )}
          </li>
        )
      })}
      {removed.map(({ key, count }) => (
        <li key={`removed-${key}`} data-affix-delta="removed">
          <del>{gameText(gearData.affixes[key]?.name ?? key)}</del>
          <span className="build-affix-count-cell">
            <strong>×0</strong>
            <em className="build-affix-delta negative">-{count}</em>
          </span>
        </li>
      ))}
    </ol>
  )
}
