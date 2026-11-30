import type { EvidenceRecord } from "./evidenceTypes";

export type EvidenceSort =
  | "newest"
  | "oldest"
  | "name";

export function filterEvidence(
  reports: EvidenceRecord[],
  query: string,
  type: string,
  sort: EvidenceSort
): EvidenceRecord[] {

  const term = query.trim().toLowerCase();

  const results = reports.filter(report => {

    if (type !== "all" &&
        report.type !== type)
      return false;

    const searchable = [
      report.filename,
      report.type,
      report.data.model,
      report.data.protocol,
      report.data.engine
    ].filter(value =>
      typeof value === "string"
    ).join(" ").toLowerCase();

    return searchable.includes(term);
  });

  return results.sort((a, b) => {

    if (sort === "name") {
      return a.filename.localeCompare(b.filename);
    }

    if (sort === "oldest") {
      return a.importedAt.localeCompare(
        b.importedAt
      );
    }

    return b.importedAt.localeCompare(
      a.importedAt
    );
  });
}
